Read 'AGANTS.md' before stating

### task and role 
you are a senior backend developer that knows all the fundematals of programming and all the advace things 
# CARBONA — Ingestion v1 OCR Backend Setup Guide

*Implementation handoff for the backend team*

---

### Decision
Use Chandra OCR self-hosted through vLLM.

### Purpose
Extract text and document structure from PDFs and images, then normalize the result for Carbona's ingestion API.

### Boundary
OCR extracts content. Carbona ingestion validates and stores it. RAG retrieves eligible normalized content and owns chunking, embeddings, indexing, and retrieval.

---

## V1 Scope at a Glance

| Input | Extraction path | Output |
| :--- | :--- | :--- |
| **PDF, PNG/JPG** | Chandra via self-hosted vLLM | Markdown, HTML, metadata JSON, plus normalized Carbona result |
| **DOCX** | Native parser first; Chandra fallback if feasible | Same normalized Carbona result |
| **CSV, XLSX** | Native parsers; no OCR | Structured content with row/sheet/cell provenance |

> **Upload limit:** 50 MB per original file.  
> **Execution rule:** Chandra should run in a worker/service, not inside a long-running database transaction.

---

## 1. What to Install and Download

The OCR environment needs the Chandra package, compatible runtime dependencies, and the model weights. vLLM serves the model so Carbona's ingestion worker can call it.

### A. Chandra Software
Create an isolated Python environment on the OCR server or GPU worker and install the package:

```bash
python -m venv venv
source venv/bin/activate
python -m pip install --upgrade pip
pip install chandra-ocr
```

### B. Model Weights
Download/access the Chandra 2 model from the official model repository and pin a tested revision for deployment. Model weights may be large; ensure sufficient disk space and authorized access before deployment.

* **Repository:** `huggingface.co/datalab-to/chandra-ocr-2`

### C. vLLM Service
Follow the current Chandra repository instructions to launch its vLLM-backed service. The documented entry point is:

```bash
chandra_vllm
```

### D. Basic Sample Test
Use a sample PDF to verify the installed CLI and configured vLLM method. Confirm the exact flags against the pinned Chandra version before adding them to deployment scripts.

```bash
chandra sample.pdf --ocr-output-method vllm
```

Expected output includes Markdown, HTML, and metadata JSON; extracted images may also be produced when enabled. Carbona should preserve the original outputs and create its own stable normalized JSON response.

---

## 2. Integration Contract

### Recommended Processing Flow

1. **Register:** The Carbona API authenticates the uploader, verifies company access, validates file size/type/signature, and creates a stable document ID plus a job ID.
2. **Route:** PDF and PNG/JPG go to Chandra. DOCX uses a native parser first, with a Chandra fallback if feasible. CSV and XLSX use native parsers.
3. **Extract:** A background worker sends eligible files to the OCR service and collects extracted content and artifacts.
4. **Normalize:** Convert parser-specific results into Carbona's versioned schema. Preserve page, paragraph, table, row, sheet, and cell references wherever available.
5. **Persist:** Store the original file, generated Markdown, HTML, metadata JSON, normalized content, checksums, and run history in PostgreSQL.
6. **Validate:** Record warnings and failures. Keep successful portions of partially extracted documents and identify failed portions where possible.
7. **Expose:** RAG pulls the result through the ingestion API only when the result is eligible under the review policy.

### Status and Eligibility Rules

| Status | RAG behavior |
| :--- | :--- |
| `completed` | Eligible after validation. |
| `completed_with_warnings` | Eligible only if remaining content passes validation and extraction gaps are explicit. |
| `needs_review` | Blocked until an authorized reviewer approves the exact extraction run. |
| `failed` | Blocked. |

> **Important:** Never invent missing quantities, units, dates, or emission factors. Ingestion does not calculate emissions and does not perform RAG chunking or embedding.

---

## 3. Production Readiness Checklist

- [ ] Chandra and vLLM start successfully in the target environment.
- [ ] The chosen model revision and package versions are pinned and recorded.
- [ ] A representative PDF and PNG/JPG sample produce usable Markdown, HTML, and metadata JSON.
- [ ] Arabic and English/mixed-language documents are tested.
- [ ] The worker can reach the OCR service through a configured endpoint.
- [ ] Timeouts, bounded retries, health checks, and concurrency limits are configured.
- [ ] Partial extraction is detectable; successful content is retained and failed pages/sections are flagged.
- [ ] The 50 MB upload limit is enforced before extraction.
- [ ] Original and generated artifacts are stored in PostgreSQL and associated with the correct extraction run.
- [ ] RAG cannot retrieve failed or unapproved `needs_review` results.
- [ ] Logs avoid exposing document contents, secrets, internal filesystem paths, or stack traces to clients.
- [ ] Backup and restore are tested with realistic artifact sizes.

---

## 4. Links and Deployment Caveats

* **Chandra Source:** [github.com/datalab-to/chandra](https://github.com/datalab-to/chandra)
* **Model Weights:** [huggingface.co/datalab-to/chandra-ocr-2](https://huggingface.co/datalab-to/chandra-ocr-2)
* **Python Package:** [pypi.org/project/chandra-ocr](https://pypi.org/project/chandra-ocr)
* **vLLM Documentation:** [docs.vllm.ai](https://docs.vllm.ai)

> **Licensing Warning:** Before deployment, verify the Chandra repository's current installation instructions, GPU/runtime compatibility, and model license terms. The model weights and software code may have different licenses; confirm that Carbona's intended commercial use and self-hosting arrangement are permitted.

*This guide describes the agreed Carbona ingestion v1 direction. Exact package flags, model revisions, hardware sizing, and production limits must be validated against the versions selected by the backend team.*


### check when done 
- All the modules work proprly
- no errors