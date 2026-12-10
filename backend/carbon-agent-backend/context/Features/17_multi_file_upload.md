# Task: Production-Ready Multi-File Upload & Processing

## 1. Initial Instructions
**Read `AGENTS.md` before starting.**

Understand the existing architecture, folder structure, coding standards, backend/frontend implementation, and testing conventions before making any changes.

## 2. Role
Act as a **Senior Backend Developer and Software Architect** with advanced knowledge of Python, FastAPI, asynchronous programming, concurrency, API design, databases, security, scalability, and software testing.

## 3. Main Requirements

### A. Multi-File Upload & Processing
- Allow users to upload multiple files simultaneously, including mixed file formats.
- Support independent upload and processing for each file.
- Implement individual upload progress bars and processing-status indicators.
- Track statuses such as pending, uploading, processing, completed, and failed.
- Ensure one file's failure does not interrupt the remaining files.
- Implement proper validation, duplicate detection, error handling, and secure storage.
- Support concurrent/background processing without blocking the application.

### B. Backend (FastAPI)
- Extend the existing ingestion system without duplicating functionality.
- Implement the required upload, batch-status, file-status, and retry endpoints.
- Maintain existing authentication, authorization, and company-level data isolation.
- Use appropriate asynchronous/background processing.
- Handle partial failures, retries, and resource cleanup.
- Follow existing API conventions and response schemas.

### C. Frontend
- Create a simple frontend connected to the actual FastAPI backend.
- Support multiple file selection and drag-and-drop uploads.
- Display individual upload progress and processing status.
- Show success/failure messages and batch summaries.
- Support retrying failed files where applicable.
- Handle loading states, network errors, and API responses.
- Keep API calls in a separate service layer. Do not use mocked responses.

### D. Documentation
Update `endpoints.md` with every new or modified endpoint, including HTTP methods, URLs, request/response schemas, authentication, error codes, and the frontend component/service connected to each endpoint. Document the complete upload and processing workflow.

### E. Logging & Tracing
Implement structured logging and distributed tracing across the entire workflow, from frontend requests to file processing and database operations. Include request IDs, batch IDs, file IDs, execution times, and relevant error details. Never log sensitive information.

### F. Dependencies
Create or update `requirements.txt` with all required Python dependencies, using compatible versions and avoiding unnecessary packages. Preserve existing dependencies and synchronize other dependency files if required.

### G. Testing
Update the existing `tests/` folder with automated tests covering:
- Single and multiple file uploads.
- Mixed formats and file validation.
- Concurrent and independent processing.
- Progress and status tracking.
- Successful and failed processing.
- Partial failures and retries.
- Authentication and company isolation.
- API responses and error handling.
- Frontend upload and status functionality.

Ensure existing tests continue to pass.

## 4. Engineering Rules
- Do not bypass or unnecessarily change the existing architecture.
- Do not rewrite working modules without a clear technical reason.
- Follow separation of concerns and existing coding conventions.
- Prioritize security, scalability, maintainability, and resource efficiency.
- Avoid duplicated logic, unnecessary dependencies, and placeholder implementations.
- Explain and justify any necessary architectural changes.

## 5. Final Verification
Before finishing:
- Verify that all backend and frontend modules work correctly.
- Run all relevant existing and new tests.
- Fix discovered errors and regressions.
- Verify actual frontend/backend integration.
- Ensure documentation and dependencies are updated.

## 6. Final Report
Provide a concise report containing:
1. Implemented features.
2. Created and modified files.
3. New and modified API endpoints.
4. Architecture changes and their justification.
5. New dependencies.
6. Tests executed and their actual results.
7. Remaining issues, if any.
8. Instructions to run the application.

**Important:** Do not consider the task complete just because the code is written. Test and verify the complete implementation before declaring it production-ready.