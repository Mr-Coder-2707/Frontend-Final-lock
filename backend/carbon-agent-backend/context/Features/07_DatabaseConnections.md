Read 'AGANTS.md' before stating



Build the **Database Integration** module for my Carbo Guard backend.

### Requirements
- Support secure connections to **PostgreSQL, MySQL, and Microsoft SQL Server**.
- Allow companies to **add, test, update, and remove** database connections.
- Test the connection **before saving** the configuration.
- Allow users to select specific **tables/data sources** to access.
- Use **read-only credentials/access** whenever possible.
- Support **manual and scheduled synchronization**.
- Track synchronization **status, timestamps, and errors**.
- Enforce authentication, authorization, and strict **company-level data isolation**.
- Never expose or return database passwords/secrets in API responses or logs.
- Store credentials securely using encryption/secrets management.
- Add validation, structured logging, and tests.

### API Endpoints
- `POST /api/database-connections` — add connection
- `POST /api/database-connections/test` — test connection
- `GET /api/database-connections` — list connections
- `GET /api/database-connections/{id}` — view connection
- `PATCH /api/database-connections/{id}` — update connection
- `DELETE /api/database-connections/{id}` — remove connection
- `GET /api/database-connections/{id}/sources` — list available tables/sources
- `POST /api/database-connections/{id}/sync` — manual sync
- `GET /api/database-connections/{id}/sync-status` — sync status

Keep the module modular and ready for future **data processing, AI/RAG, and carbon calculation pipelines**.


Users must only access records they are authorized to access.


- create structurd logs and tracing
- make a requirements.txt file for the requirements you will add
- Do not bypass architecture without clear technical reason.
- Update the test folder with test functions for every new feature

Define the request and response schemas for the **Database Integration API**.

### POST `/api/database-connections`
**Request:**
```json
{
  "name": "Production DB",
  "type": "postgresql",
  "host": "db.example.com",
  "port": 5432,
  "database": "company_db",
  "username": "readonly_user",
  "password": "********",
  "ssl": true
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "Production DB",
    "type": "postgresql",
    "host": "db.example.com",
    "database": "company_db",
    "status": "CONNECTED",
    "created_at": "datetime"
  }
}
```

Never return the password.

### POST `/api/database-connections/test`
**Request:** Same connection configuration.

**Response:**
```json
{
  "success": true,
  "data": {
    "connected": true,
    "message": "Connection successful"
  }
}
```

### GET `/api/database-connections`
**Response:**
```json
{
  "success": true,
  "data": {
    "connections": [
      {
        "id": "uuid",
        "name": "Production DB",
        "type": "postgresql",
        "status": "CONNECTED",
        "created_at": "datetime"
      }
    ]
  }
}
```

### GET `/api/database-connections/{id}`
Return the connection details without credentials.

### PATCH `/api/database-connections/{id}`
**Request:**
```json
{
  "name": "Updated DB",
  "host": "new-host",
  "port": 5432,
  "username": "readonly_user",
  "password": "********",
  "ssl": true
}
```

**Response:** Return the updated connection without the password.

### DELETE `/api/database-connections/{id}`
**Response:**
```json
{
  "success": true,
  "message": "Database connection deleted successfully"
}
```

### GET `/api/database-connections/{id}/sources`
**Response:**
```json
{
  "success": true,
  "data": {
    "sources": [
      {
        "schema": "public",
        "table": "electricity_usage",
        "columns": ["date", "consumption", "unit"]
      }
    ]
  }
}
```

### POST `/api/database-connections/{id}/sync`
**Request:**
```json
{
  "sources": ["electricity_usage", "fuel_records"],
  "mode": "incremental"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "sync_id": "uuid",
    "status": "QUEUED"
  }
}
```

### GET `/api/database-connections/{id}/sync-status`
**Response:**
```json
{
  "success": true,
  "data": {
    "sync_id": "uuid",
    "status": "COMPLETED",
    "started_at": "datetime",
    "completed_at": "datetime",
    "records_processed": 1250,
    "error": null
  }
}
```

**Security:** Enforce company-level authorization, encrypt credentials, use read-only access where possible, and never expose credentials in responses or logs.


### check when done 
- All the modules work proprly
- no errors