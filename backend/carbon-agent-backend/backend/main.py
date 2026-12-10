import json
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Body, Depends, FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import HTMLResponse

from authentication import (
    AdminRegistration,
    AuthIdentity,
    CompanyUpdate,
    CurrentUser,
    EmployeeRegistration,
    EmployeeStatusUpdate,
    InvitationCreate,
    create_invitation,
    current_user_profile,
    get_auth_identity,
    get_company,
    get_current_user,
    list_company_users,
    list_invitations,
    migrate as migrate_authentication,
    register_admin,
    register_employee,
    require_admin,
    revoke_invitation,
    set_employee_active,
    update_company,
)
from contract import (
    approve_document,
    artifact_response,
    get_document,
    get_job,
    get_result,
    list_documents,
    register_document,
    reprocess_document,
)
from observability import RequestObservabilityMiddleware, configure_logging
from pipeline import get_ingestion_result, get_report, ingest_file, migrate
from multi_upload import get_batch, get_file, list_uploads, queue_files, retry_file

configure_logging()

@asynccontextmanager
async def lifespan(_app: FastAPI):
    migrate()
    migrate_authentication()
    yield


app = FastAPI(title="Carbo Guard API", version="1.0.0", lifespan=lifespan)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["*"])
app.add_middleware(RequestObservabilityMiddleware)

@app.get("/api/v1/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/v1/auth/register/admin", status_code=201)
def admin_registration(
    body: AdminRegistration,
    identity: AuthIdentity = Depends(get_auth_identity),
) -> dict:
    return register_admin(identity, body)


@app.post("/api/v1/auth/register/employee", status_code=201)
def employee_registration(
    body: EmployeeRegistration,
    identity: AuthIdentity = Depends(get_auth_identity),
) -> dict:
    return register_employee(identity, body)


@app.get("/api/v1/auth/me")
def current_profile(
    identity: AuthIdentity = Depends(get_auth_identity),
) -> dict:
    return current_user_profile(identity.user_id)


@app.get("/api/v1/auth/company")
def company_details(user: CurrentUser = Depends(get_current_user)) -> dict:
    return get_company(user.company_id)


@app.put("/api/v1/auth/company")
def company_update(
    body: CompanyUpdate,
    user: CurrentUser = Depends(require_admin),
) -> dict:
    return update_company(user.company_id, user.user_id, body)


@app.get("/api/v1/auth/employees")
def employees(user: CurrentUser = Depends(require_admin)) -> dict:
    return {"items": list_company_users(user.company_id)}


@app.patch("/api/v1/auth/employees/{user_id}")
def employee_status(
    user_id: str,
    body: EmployeeStatusUpdate,
    user: CurrentUser = Depends(require_admin),
) -> dict:
    result = set_employee_active(user.company_id, user.user_id, user_id, body.active)
    if result is None:
        raise HTTPException(status_code=404, detail="Employee not found.")
    return result


@app.post("/api/v1/auth/invitations", status_code=201)
def invitation_create(
    body: InvitationCreate,
    user: CurrentUser = Depends(require_admin),
) -> dict:
    return create_invitation(user.company_id, user.user_id, body)


@app.get("/api/v1/auth/invitations")
def invitations(user: CurrentUser = Depends(require_admin)) -> dict:
    return {"items": list_invitations(user.company_id)}


@app.delete("/api/v1/auth/invitations/{invitation_id}", status_code=204)
def invitation_revoke(
    invitation_id: str,
    user: CurrentUser = Depends(require_admin),
) -> None:
    if not revoke_invitation(user.company_id, user.user_id, invitation_id):
        raise HTTPException(status_code=404, detail="Invitation not found.")


@app.post("/v1/uploads", status_code=202)
async def upload_files(
    files: list[UploadFile] = File(...),
    x_upload_batch_id: str | None = Header(default=None),
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, object]:
    return await queue_files(files, user.company_id, x_upload_batch_id)


@app.get("/v1/uploads/batches/{batch_id}")
def upload_batch_status(batch_id: str, user: CurrentUser = Depends(get_current_user)) -> dict[str, object]:
    result = get_batch(batch_id, user.company_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Upload batch not found.")
    return result


@app.get("/v1/uploads/{file_id}")
def upload_file_status(file_id: str, user: CurrentUser = Depends(get_current_user)) -> dict[str, object]:
    result = get_file(file_id, user.company_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Upload file not found.")
    return result


@app.post("/v1/uploads/{file_id}/retry", status_code=202)
def retry_upload_file(file_id: str, user: CurrentUser = Depends(get_current_user)) -> dict[str, object]:
    result = retry_file(file_id, user.company_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Upload file not found.")
    return result


@app.get("/v1/uploads")
def uploads(
    limit: int = Query(default=50, ge=1, le=100),
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, object]:
    return {"items": list_uploads(user.company_id, limit)}


@app.post("/api/v1/ingestion/file", status_code=201)
async def upload_file(
    file: UploadFile = File(...),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    return await ingest_file(file, user.company_id)


@app.get("/api/v1/reports/{upload_id}")
def report(upload_id: str, user: CurrentUser = Depends(get_current_user)) -> dict:
    result = get_report(user.company_id, upload_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    return result["report"]


@app.get("/api/v1/ingestion/result/{upload_id}")
def ingestion_result(upload_id: str, user: CurrentUser = Depends(get_current_user)) -> dict:
    result = get_ingestion_result(user.company_id, upload_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Ingestion result not found.")
    return result


@app.post("/v1/documents", status_code=201)
async def create_document(
    file: UploadFile = File(...),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    return await register_document(file, user.company_id, idempotency_key)


@app.get("/v1/jobs/{job_id}")
def job(job_id: str, user: CurrentUser = Depends(get_current_user)) -> dict:
    result = get_job(user.company_id, job_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Job not found.")
    return result


@app.get("/v1/documents/{document_id}")
def document(document_id: str, user: CurrentUser = Depends(get_current_user)) -> dict:
    result = get_document(user.company_id, document_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    return result


@app.get("/v1/documents/{document_id}/ingestion-result")
def document_result(document_id: str, user: CurrentUser = Depends(get_current_user)) -> dict:
    result = get_result(user.company_id, document_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    return result


@app.get("/v1/documents")
def documents(
    rag_eligible: bool = Query(default=False),
    cursor: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    return list_documents(user.company_id, rag_eligible, cursor, limit)


@app.post("/v1/documents/{document_id}/approve")
def approve(
    document_id: str,
    body: dict = Body(...),
    user: CurrentUser = Depends(require_admin),
) -> dict:
    run_id = body.get("extraction_run_id")
    reason = body.get("reason")
    if not isinstance(run_id, str) or not isinstance(reason, str) or not reason.strip():
        raise HTTPException(status_code=422, detail="extraction_run_id and reason are required.")
    result = approve_document(user.company_id, document_id, run_id, user.user_id, reason)
    if result is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    return result


@app.post("/v1/documents/{document_id}/reprocess")
def reprocess(document_id: str, user: CurrentUser = Depends(require_admin)) -> dict:
    result = reprocess_document(user.company_id, document_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    return result


@app.get("/v1/documents/{document_id}/artifacts/{artifact_type}")
def artifact(
    document_id: str,
    artifact_type: str,
    user: CurrentUser = Depends(get_current_user),
):
    result = artifact_response(user.company_id, document_id, artifact_type)
    if result is None:
        raise HTTPException(status_code=404, detail="Artifact not found.")
    return result


LOG_VIEWER_PATH = Path(__file__).resolve().parent / "templates" / "log_viewer.html"


@app.get("/logs", response_class=HTMLResponse)
def logs_ui(_user: CurrentUser = Depends(require_admin)):
    return LOG_VIEWER_PATH.read_text(encoding="utf-8")


@app.get("/api/v1/logs")
def get_logs(
    limit: int = Query(default=200, ge=1, le=1000),
    user: CurrentUser = Depends(require_admin),
) -> dict:
    # shortcut: reads whole file into memory; fine for admin tool with 10 MB rotated files,
    # upgrade to streaming tail if log viewer is used by many admins or files exceed 100 MB.
    log_file = os.getenv("LOG_FILE")
    if not log_file or not Path(log_file).is_file():
        return {"logs": [], "message": "No log file configured. Set LOG_FILE environment variable (e.g., LOG_FILE=logs/app.log)."}
    try:
        lines = Path(log_file).read_text(encoding="utf-8", errors="replace").splitlines()
        entries = []
        for line in lines[-limit:]:
            if line.strip():
                try:
                    entries.append(json.loads(line))
                except json.JSONDecodeError:
                    entries.append({"raw": line})
        entries = [
            entry for entry in entries
            if isinstance(entry, dict) and entry.get("company_id") == user.company_id
        ]
        return {"logs": entries, "count": len(entries)}
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Could not read log file: {error}")
