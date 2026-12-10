- Read 'AGANTS.md' before stating

### task and role 
you are a senior backend developer that knows all the fundematals of programming and all the advace things 


- adjust the output of the ingestion to be like the example below 
- make the system accept all the images formats like png gif jpg jpeg webp heic heif and store them a folder 

{
  "file_id": "file_123",
  "company_id": "company_456",
  "filename": "electricity_records.xlsx",
  "file_type": "xlsx",
  "status": "completed_with_warnings",

  "processing_summary": {
    "records_extracted": 250,
    "records_stored": 247,
    "records_rejected": 3
  },

  "outputs": {
    "structured_data_id": "dataset_789",
    "extracted_text_id": null,
    "original_file_stored": true
  },

  "validation": {
    "is_valid": false,
    "errors_count": 3,
    "warnings_count": 5,
    "issues": [
      {
        "location": "Sheet1, row 12",
        "field": "consumption",
        "issue": "Missing value",
        "severity": "warning"
      }
    ]
  },

  "created_at": "2026-10-17T20:00:00Z"
}



- create structurd logs and tracing
- take in considration ignore files example: gitignore and envignore and update them contstatly
- make a requirements.txt file for the requirements you will add
- Do not bypass architecture without clear technical reason.
- Make test folder that has test functions for everynew feature

### check when done 
- All the modules work proprly
- no errorss