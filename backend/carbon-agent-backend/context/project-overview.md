# Carbo Guard

Carbo Guard is an AI-powered carbon management platform. The current
implementation provides Supabase-backed company accounts, role-based access,
company-scoped ingestion, and a deterministic document preprocessing and
retrieval foundation.

## Current Flow

1. A user signs in or registers through Supabase Auth.
2. An admin registers a company or an employee completes registration with a
   company invitation code.
3. FastAPI verifies the Supabase access token and resolves the user's stored
   company and role.
4. The ingestion pipeline validates, hashes, deduplicates, and privately stores
   the upload within the user's company scope.
5. Tabular and JSON sources are extracted into structured records with source
   locations. Every extracted record is stored; the current rejected-record
   count is zero.
6. The standardized ingestion result is persisted in SQLite and as a private
   JSON file, then displayed in the Next.js interface. Tokenization is outside
   the ingestion flow.

The pipeline also exposes an in-memory inverted index, query processor,
rankers, and retrieval evaluation metrics for downstream RAG and reporting
services.
