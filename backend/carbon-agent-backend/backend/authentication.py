import hashlib
import logging
import secrets
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

import httpx
from fastapi import Depends, HTTPException, Request
from opentelemetry import trace
from pydantic import BaseModel, ConfigDict, Field

from pipeline import DATABASE_PATH
from settings import SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL

logger = logging.getLogger("carbo_guard.auth")
MIGRATION_PATH = Path(__file__).resolve().parent / "migrations" / "versions" / "0002_authentication.sql"


@dataclass(frozen=True)
class AuthIdentity:
    user_id: str
    email: str
    full_name: str


@dataclass(frozen=True)
class CurrentUser:
    user_id: str
    email: str
    full_name: str
    company_id: str
    role: str


class InputModel(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class AdminRegistration(InputModel):
    company_name: str = Field(min_length=2, max_length=200)
    sector: str = Field(min_length=1, max_length=120)
    tax_registration_number: str = Field(min_length=1, max_length=100)
    employee_count: int = Field(gt=0, le=10_000_000)
    facility_numbers: list[str] = Field(min_length=1, max_length=500)
    full_name: str = Field(min_length=2, max_length=200)


class EmployeeRegistration(InputModel):
    full_name: str = Field(min_length=2, max_length=200)
    invitation_code: str = Field(min_length=1, max_length=200)


class CompanyUpdate(InputModel):
    company_name: str = Field(min_length=2, max_length=200)
    sector: str = Field(min_length=1, max_length=120)
    tax_registration_number: str = Field(min_length=1, max_length=100)
    employee_count: int = Field(gt=0, le=10_000_000)
    facility_numbers: list[str] = Field(min_length=1, max_length=500)


class InvitationCreate(InputModel):
    expires_in_days: int = Field(default=7, ge=1, le=365)
    max_uses: int = Field(default=1, ge=1, le=10_000)


class EmployeeStatusUpdate(InputModel):
    active: bool


def migrate() -> None:
    with sqlite3.connect(DATABASE_PATH) as connection:
        connection.executescript(MIGRATION_PATH.read_text(encoding="utf-8"))


def _connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


async def get_auth_identity(request: Request) -> AuthIdentity:
    authorization = request.headers.get("authorization", "")
    scheme, _, access_token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not access_token:
        raise HTTPException(status_code=401, detail="A valid Supabase access token is required.")
    if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
        logger.error("Supabase authentication is not configured.")
        raise HTTPException(status_code=503, detail="Authentication service is not configured.")

    try:
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.get(
                f"{SUPABASE_URL.rstrip('/')}/auth/v1/user",
                headers={
                    "apikey": SUPABASE_PUBLISHABLE_KEY,
                    "Authorization": f"Bearer {access_token}",
                },
            )
    except httpx.RequestError as error:
        logger.warning("Supabase identity verification request failed: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail="Authentication service is unavailable.") from error

    if response.status_code in {401, 403}:
        raise HTTPException(status_code=401, detail="Supabase access token is invalid or expired.")
    if response.status_code != 200:
        logger.error("Supabase identity verification returned status %s.", response.status_code)
        raise HTTPException(status_code=503, detail="Authentication service is unavailable.")

    try:
        user = response.json()
        user_id = user["id"]
        email = user["email"]
        metadata = user.get("user_metadata") or {}
        full_name = metadata.get("full_name") or metadata.get("name") or ""
    except (AttributeError, KeyError, TypeError, ValueError) as error:
        logger.error("Supabase identity response was missing required identity fields.")
        raise HTTPException(status_code=401, detail="Supabase identity response is invalid.") from error
    if not isinstance(user_id, str) or not isinstance(email, str):
        raise HTTPException(status_code=401, detail="Supabase identity response is invalid.")
    trace.get_current_span().set_attribute("auth.user_id", user_id)
    return AuthIdentity(user_id=user_id, email=email, full_name=full_name if isinstance(full_name, str) else "")


def _profile(user_id: str) -> CurrentUser | None:
    with _connect() as connection:
        row = connection.execute(
            """SELECT u.user_id, u.email, u.full_name, u.company_id, u.role, u.is_active
               FROM company_users AS u WHERE u.user_id = ?""",
            (user_id,),
        ).fetchone()
    if row is None:
        return None
    if not row["is_active"]:
        raise HTTPException(status_code=403, detail="This account has been deactivated.")
    return CurrentUser(
        user_id=row["user_id"],
        email=row["email"],
        full_name=row["full_name"],
        company_id=row["company_id"],
        role=row["role"],
    )


async def get_current_user(
    identity: AuthIdentity = Depends(get_auth_identity),
) -> CurrentUser:
    user = _profile(identity.user_id)
    if user is None:
        raise HTTPException(status_code=403, detail="Complete company registration to access this resource.")
    span = trace.get_current_span()
    span.set_attribute("auth.user_id", user.user_id)
    span.set_attribute("auth.company_id", user.company_id)
    span.set_attribute("auth.role", user.role)
    return user


async def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin role is required.")
    return user


def register_admin(identity: AuthIdentity, body: AdminRegistration) -> dict:
    company_id = str(uuid4())
    now = datetime.now(timezone.utc).isoformat()
    facilities = _clean_facility_numbers(body.facility_numbers)
    try:
        with _connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            if connection.execute(
                "SELECT 1 FROM company_users WHERE user_id = ?", (identity.user_id,)
            ).fetchone():
                raise HTTPException(status_code=409, detail="This account is already registered.")
            connection.execute(
                """INSERT INTO companies
                   (company_id, name, sector, tax_registration_number, employee_count, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (
                    company_id,
                    body.company_name.strip(),
                    body.sector.strip(),
                    body.tax_registration_number.upper(),
                    body.employee_count,
                    now,
                    now,
                ),
            )
            connection.execute(
                """INSERT INTO company_users
                   (user_id, company_id, full_name, email, role, created_at)
                   VALUES (?, ?, ?, ?, 'admin', ?)""",
                (identity.user_id, company_id, body.full_name.strip(), identity.email, now),
            )
            _insert_facilities(connection, company_id, facilities)
    except sqlite3.IntegrityError as error:
        message = str(error).lower()
        if "tax_registration_number" in message:
            raise HTTPException(status_code=409, detail="Tax registration number is already registered.") from error
        if "company_users.user_id" in message:
            raise HTTPException(status_code=409, detail="This account is already registered.") from error
        raise
    logger.info(
        "company administrator registered",
        extra={"user_id": identity.user_id, "company_id": company_id},
    )
    return current_user_profile(identity.user_id)


def register_employee(identity: AuthIdentity, body: EmployeeRegistration) -> dict:
    now = datetime.now(timezone.utc)
    code_hash = _hash_invitation(body.invitation_code)
    try:
        with _connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            if connection.execute(
                "SELECT 1 FROM company_users WHERE user_id = ?", (identity.user_id,)
            ).fetchone():
                raise HTTPException(status_code=409, detail="This account is already registered.")
            invitation = connection.execute(
                """SELECT invitation_id, company_id, expires_at, max_uses, uses, revoked_at
                   FROM company_invitations WHERE code_hash = ?""",
                (code_hash,),
            ).fetchone()
            if invitation is None or invitation["revoked_at"] is not None:
                raise HTTPException(status_code=400, detail="Invitation code is invalid or revoked.")
            if datetime.fromisoformat(invitation["expires_at"]) <= now:
                raise HTTPException(status_code=400, detail="Invitation code has expired.")
            if invitation["uses"] >= invitation["max_uses"]:
                raise HTTPException(status_code=400, detail="Invitation code has reached its usage limit.")
            connection.execute(
                """INSERT INTO company_users
                   (user_id, company_id, full_name, email, role, created_at)
                   VALUES (?, ?, ?, ?, 'employee', ?)""",
                (
                    identity.user_id,
                    invitation["company_id"],
                    body.full_name.strip(),
                    identity.email,
                    now.isoformat(),
                ),
            )
            connection.execute(
                "UPDATE company_invitations SET uses = uses + 1 WHERE invitation_id = ?",
                (invitation["invitation_id"],),
            )
    except sqlite3.IntegrityError as error:
        raise HTTPException(status_code=409, detail="This account is already registered.") from error
    logger.info(
        "employee registered",
        extra={"user_id": identity.user_id, "company_id": invitation["company_id"]},
    )
    return current_user_profile(identity.user_id)


def current_user_profile(user_id: str) -> dict:
    user = _profile(user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User profile not found.")
    company = get_company(user.company_id)
    return {
        "user_id": user.user_id,
        "email": user.email,
        "full_name": user.full_name,
        "company_id": user.company_id,
        "role": user.role,
        "company": company,
    }


def get_company(company_id: str) -> dict:
    with _connect() as connection:
        company = connection.execute(
            """SELECT company_id, name, sector, tax_registration_number, employee_count,
                      created_at, updated_at
               FROM companies WHERE company_id = ?""",
            (company_id,),
        ).fetchone()
        if company is None:
            raise HTTPException(status_code=404, detail="Company not found.")
        facilities = connection.execute(
            "SELECT facility_number FROM company_facilities WHERE company_id = ? ORDER BY facility_number",
            (company_id,),
        ).fetchall()
    return {
        **dict(company),
        "facility_numbers": [row["facility_number"] for row in facilities],
    }


def update_company(company_id: str, user_id: str, body: CompanyUpdate) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    facilities = _clean_facility_numbers(body.facility_numbers)
    try:
        with _connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            connection.execute(
                """UPDATE companies
                   SET name = ?, sector = ?, tax_registration_number = ?, employee_count = ?, updated_at = ?
                   WHERE company_id = ?""",
                (
                    body.company_name.strip(),
                    body.sector.strip(),
                    body.tax_registration_number.upper(),
                    body.employee_count,
                    now,
                    company_id,
                ),
            )
            connection.execute("DELETE FROM company_facilities WHERE company_id = ?", (company_id,))
            _insert_facilities(connection, company_id, facilities)
    except sqlite3.IntegrityError as error:
        raise HTTPException(status_code=409, detail="Tax registration number is already registered.") from error
    logger.info(
        "company details updated",
        extra={"user_id": user_id, "company_id": company_id},
    )
    return get_company(company_id)


def list_company_users(company_id: str) -> list[dict]:
    with _connect() as connection:
        rows = connection.execute(
            """SELECT user_id, full_name, email, role, is_active, created_at
               FROM company_users WHERE company_id = ? ORDER BY created_at""",
            (company_id,),
        ).fetchall()
    return [dict(row) for row in rows]


def set_employee_active(
    company_id: str,
    actor_id: str,
    user_id: str,
    active: bool,
) -> dict | None:
    with _connect() as connection:
        cursor = connection.execute(
            """UPDATE company_users SET is_active = ?
               WHERE company_id = ? AND user_id = ? AND role = 'employee'""",
            (int(active), company_id, user_id),
        )
        if cursor.rowcount == 0:
            return None
        row = connection.execute(
            """SELECT user_id, full_name, email, role, is_active, created_at
               FROM company_users WHERE company_id = ? AND user_id = ?""",
            (company_id, user_id),
        ).fetchone()
    logger.info(
        "employee access updated",
        extra={"user_id": actor_id, "company_id": company_id, "target_user_id": user_id},
    )
    return dict(row)


def create_invitation(company_id: str, user_id: str, body: InvitationCreate) -> dict:
    code = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    invitation_id = str(uuid4())
    expires_at = (now + timedelta(days=body.expires_in_days)).isoformat()
    with _connect() as connection:
        connection.execute(
            """INSERT INTO company_invitations
               (invitation_id, company_id, code_hash, expires_at, max_uses, created_by, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (invitation_id, company_id, _hash_invitation(code), expires_at, body.max_uses, user_id, now.isoformat()),
        )
    logger.info("employee invitation created", extra={"company_id": company_id, "user_id": user_id})
    return {
        "invitation_id": invitation_id,
        "code": code,
        "expires_at": expires_at,
        "max_uses": body.max_uses,
        "uses": 0,
    }


def list_invitations(company_id: str) -> list[dict]:
    with _connect() as connection:
        rows = connection.execute(
            """SELECT invitation_id, expires_at, max_uses, uses, revoked_at, created_at
               FROM company_invitations WHERE company_id = ? ORDER BY created_at DESC""",
            (company_id,),
        ).fetchall()
    return [dict(row) for row in rows]


def revoke_invitation(company_id: str, user_id: str, invitation_id: str) -> bool:
    now = datetime.now(timezone.utc).isoformat()
    with _connect() as connection:
        cursor = connection.execute(
            """UPDATE company_invitations SET revoked_at = ?
               WHERE company_id = ? AND invitation_id = ? AND revoked_at IS NULL""",
            (now, company_id, invitation_id),
        )
    if cursor.rowcount > 0:
        logger.info(
            "employee invitation revoked",
            extra={"user_id": user_id, "company_id": company_id},
        )
    return cursor.rowcount > 0


def _hash_invitation(code: str) -> str:
    return hashlib.sha256(code.strip().encode("utf-8")).hexdigest()


def _clean_facility_numbers(values: list[str]) -> list[str]:
    cleaned = [value.strip() for value in values if value.strip()]
    if not cleaned or len(cleaned) != len(set(cleaned)):
        raise HTTPException(
            status_code=422,
            detail="Provide at least one facility number and do not repeat facility numbers.",
        )
    return cleaned


def _insert_facilities(connection: sqlite3.Connection, company_id: str, facilities: list[str]) -> None:
    connection.executemany(
        "INSERT INTO company_facilities (facility_id, company_id, facility_number) VALUES (?, ?, ?)",
        [(str(uuid4()), company_id, facility_number) for facility_number in facilities],
    )
