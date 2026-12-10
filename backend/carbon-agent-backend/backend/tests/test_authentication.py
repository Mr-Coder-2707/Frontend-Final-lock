import asyncio
import sqlite3

from fastapi import Request
from fastapi.testclient import TestClient
import httpx
from starlette.requests import Request as StarletteRequest

import authentication
import main
from authentication import AuthIdentity


def _identity_for_header(request: Request) -> AuthIdentity:
    user_id = request.headers.get("x-test-user", "admin-1")
    return AuthIdentity(
        user_id=user_id,
        email=f"{user_id}@example.com",
        full_name=user_id,
    )


def test_admin_employee_registration_and_invitation_limits(monkeypatch, tmp_path):
    database_path = tmp_path / "authentication.sqlite"
    monkeypatch.setattr(authentication, "DATABASE_PATH", database_path)
    authentication.migrate()
    main.app.dependency_overrides[main.get_auth_identity] = _identity_for_header
    try:
        with TestClient(main.app) as client:
            admin_response = client.post(
                "/api/v1/auth/register/admin",
                json={
                    "company_name": "Northwind",
                    "sector": "Manufacturing",
                    "tax_registration_number": "TAX-001",
                    "employee_count": 25,
                    "facility_numbers": ["F-1", "F-2"],
                    "full_name": "Company Admin",
                },
            )
            assert admin_response.status_code == 201
            admin = admin_response.json()
            assert admin["role"] == "admin"
            assert admin["company"]["facility_numbers"] == ["F-1", "F-2"]

            invitation_response = client.post(
                "/api/v1/auth/invitations",
                headers={"x-test-user": "admin-1"},
                json={"expires_in_days": 7, "max_uses": 1},
            )
            assert invitation_response.status_code == 201
            invitation = invitation_response.json()

            revoked_response = client.post(
                "/api/v1/auth/invitations",
                headers={"x-test-user": "admin-1"},
                json={"max_uses": 1},
            )
            revoked_invitation = revoked_response.json()
            revoke_result = client.delete(
                f"/api/v1/auth/invitations/{revoked_invitation['invitation_id']}",
                headers={"x-test-user": "admin-1"},
            )
            revoked_signup = client.post(
                "/api/v1/auth/register/employee",
                headers={"x-test-user": "employee-revoked"},
                json={"full_name": "Revoked", "invitation_code": revoked_invitation["code"]},
            )
            assert revoke_result.status_code == 204
            assert revoked_signup.status_code == 400

            expired_response = client.post(
                "/api/v1/auth/invitations",
                headers={"x-test-user": "admin-1"},
                json={"max_uses": 1},
            )
            expired_invitation = expired_response.json()
            with sqlite3.connect(database_path) as connection:
                connection.execute(
                    "UPDATE company_invitations SET expires_at = ? WHERE invitation_id = ?",
                    ("2000-01-01T00:00:00+00:00", expired_invitation["invitation_id"]),
                )
            expired_signup = client.post(
                "/api/v1/auth/register/employee",
                headers={"x-test-user": "employee-expired"},
                json={"full_name": "Expired", "invitation_code": expired_invitation["code"]},
            )
            assert expired_signup.status_code == 400
            assert "expired" in expired_signup.json()["detail"]

            employee_response = client.post(
                "/api/v1/auth/register/employee",
                headers={"x-test-user": "employee-1"},
                json={"full_name": "Company Employee", "invitation_code": invitation["code"]},
            )
            assert employee_response.status_code == 201
            employee = employee_response.json()
            assert employee["company_id"] == admin["company_id"]
            assert employee["role"] == "employee"

            company_response = client.get(
                "/api/v1/auth/company?company_id=another-company",
                headers={"x-test-user": "employee-1"},
            )
            assert company_response.json()["company_id"] == admin["company_id"]

            exhausted_response = client.post(
                "/api/v1/auth/register/employee",
                headers={"x-test-user": "employee-2"},
                json={"full_name": "Second Employee", "invitation_code": invitation["code"]},
            )
            assert exhausted_response.status_code == 400
            assert "usage limit" in exhausted_response.json()["detail"]

            forged_role = client.post(
                "/api/v1/auth/register/employee",
                headers={"x-test-user": "employee-3"},
                json={
                    "full_name": "Forged",
                    "invitation_code": invitation["code"],
                    "role": "admin",
                },
            )
            assert forged_role.status_code == 422

            admin_only_response = client.get(
                "/api/v1/auth/employees",
                headers={"x-test-user": "employee-1"},
            )
            assert admin_only_response.status_code == 403
    finally:
        main.app.dependency_overrides.clear()


def test_company_tax_registration_is_unique(monkeypatch, tmp_path):
    monkeypatch.setattr(authentication, "DATABASE_PATH", tmp_path / "authentication.sqlite")
    authentication.migrate()
    main.app.dependency_overrides[main.get_auth_identity] = _identity_for_header
    payload = {
        "company_name": "Company",
        "sector": "Services",
        "tax_registration_number": "TAX-UNIQUE",
        "employee_count": 1,
        "facility_numbers": ["F-1"],
        "full_name": "Admin",
    }
    try:
        with TestClient(main.app) as client:
            first = client.post("/api/v1/auth/register/admin", json=payload)
            second = client.post(
                "/api/v1/auth/register/admin",
                headers={"x-test-user": "admin-2"},
                json={**payload, "tax_registration_number": "tax-unique"},
            )
        assert first.status_code == 201
        assert second.status_code == 409
        assert "Tax registration number" in second.json()["detail"]
    finally:
        main.app.dependency_overrides.clear()


def test_admin_deactivation_blocks_employee_access(monkeypatch, tmp_path):
    monkeypatch.setattr(authentication, "DATABASE_PATH", tmp_path / "authentication.sqlite")
    authentication.migrate()
    main.app.dependency_overrides[main.get_auth_identity] = _identity_for_header
    try:
        with TestClient(main.app) as client:
            company = client.post(
                "/api/v1/auth/register/admin",
                json={
                    "company_name": "Acme",
                    "sector": "Energy",
                    "tax_registration_number": "TAX-ACTIVE",
                    "employee_count": 2,
                    "facility_numbers": ["F-1"],
                    "full_name": "Admin",
                },
            ).json()
            invitation = client.post(
                "/api/v1/auth/invitations",
                headers={"x-test-user": "admin-1"},
                json={"max_uses": 1},
            ).json()
            client.post(
                "/api/v1/auth/register/employee",
                headers={"x-test-user": "employee-1"},
                json={"full_name": "Employee", "invitation_code": invitation["code"]},
            )
            deactivated = client.patch(
                "/api/v1/auth/employees/employee-1",
                headers={"x-test-user": "admin-1"},
                json={"active": False},
            )
            blocked = client.get(
                "/api/v1/auth/company",
                headers={"x-test-user": "employee-1"},
            )
        assert company["role"] == "admin"
        assert deactivated.status_code == 200
        assert deactivated.json()["is_active"] == 0
        assert blocked.status_code == 403
    finally:
        main.app.dependency_overrides.clear()


def test_application_api_rejects_missing_bearer_token():
    with TestClient(main.app) as client:
        response = client.get("/api/v1/auth/me")
    assert response.status_code == 401


def test_supabase_access_token_is_verified_and_identity_is_resolved(monkeypatch):
    monkeypatch.setattr(authentication, "SUPABASE_URL", "https://supabase.example")
    monkeypatch.setattr(authentication, "SUPABASE_PUBLISHABLE_KEY", "publishable-key")

    class MockAsyncClient:
        def __init__(self, timeout):
            assert timeout == 8

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, traceback):
            return False

        async def get(self, url, headers):
            assert url == "https://supabase.example/auth/v1/user"
            assert headers["apikey"] == "publishable-key"
            assert headers["Authorization"] == "Bearer test-access-token"
            return httpx.Response(
                200,
                json={
                    "id": "supabase-user-id",
                    "email": "verified@example.com",
                    "user_metadata": {"full_name": "Verified User"},
                },
            )

    monkeypatch.setattr(authentication.httpx, "AsyncClient", MockAsyncClient)
    request = StarletteRequest({
        "type": "http",
        "headers": [(b"authorization", b"Bearer test-access-token")],
    })
    identity = asyncio.run(authentication.get_auth_identity(request))

    assert identity == AuthIdentity(
        user_id="supabase-user-id",
        email="verified@example.com",
        full_name="Verified User",
    )
