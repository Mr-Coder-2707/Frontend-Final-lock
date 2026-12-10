Read 'AGANTS.md' before stating

### task and role 
you are a senior backend developer that knows all the fundematals of programming and all the advace things 


## 1. Supported Sources

The backend should allow companies to provide records through:

- **Files:** PDF, DOCX, XLSX, CSV, and images.
- **Databases:** PostgreSQL, MySQL, Microsoft SQL Server, and other agreed sources.

## 2. File Upload

The backend must:
- Accept single and multiple file uploads.
- Validate file types and sizes.
- Store original files securely.
- Associate each file with the correct company.
- Detect duplicate uploads where possible.

## 3. Company Records Management

Each record should include:
- Unique record ID.
- Company ID and optional facility ID.
- File name or data source name.
- Record category, such as electricity, fuel, production, or waste.
- Reporting period, if available.
- Upload date and processing status.

Users should be able to view, list, update metadata, download, and delete records according to their permissions.

## 4. Database Connections

The backend must:
- Allow companies to connect their databases securely.
- Test connections before saving them.
- Allow users to select which tables or data sources to access.
- Use read-only access where possible.
- Support manual or scheduled data synchronization.
- Track synchronization status and errors.
- Prevent unauthorized access to company data.

## 5. Integration With RAG

The backend should send uploaded files and retrieved database records to the RAG/data-processing module.

It must track processing status and handle failures or retries.

**The backend handles uploading, storage, database connections, and record management. The RAG module handles extraction, cleaning, chunking, embeddings, indexing, and retrieval.**

## 6. Expected Deliverable

A backend system that allows companies to upload files, connect databases, manage their records, and make their data available to the RAG module securely.

- make DB migrations 
- create structurd logs and tracing
- take in considration ignore files example: gitignore and envignore and update them contstatly
- make a requirements.txt file for the requirements you will add
- Do not bypass architecture without clear technical reason.
- Make test folder that has test functions for everynew feature

### check when done 
- All the modules work proprly
- no errors