# Carbon Footprint AI — Agent Architecture

> **Status: proposed architecture.** This document describes the intended design for the Carbon Footprint AI graduation project. It does not claim that the system is implemented. Skill and tool names are proposed interfaces.

## Table of contents

1. [Architecture overview](#1-architecture-overview)
2. [Architecture diagram](#2-architecture-diagram)
3. [Component responsibilities](#3-component-responsibilities)
4. [Key design principle](#4-key-design-principle)
5. [Skills and tools breakdown](#5-skills-and-tools-breakdown)
6. [Context management](#6-context-management)
7. [Reasoning and decision-making](#7-reasoning-and-decision-making)
8. [Memory architecture](#8-memory-architecture)
9. [How the skills work together](#9-how-the-skills-work-together)
10. [Implementation principles](#10-implementation-principles)
11. [Glossary](#11-glossary)

---

## 1. Architecture overview

Carbon Footprint AI uses a **LangGraph-orchestrated AI agent** to coordinate the workflows that turn company data into carbon insights: processing company data, calculating carbon emissions, retrieving knowledge, analyzing results, and generating recommendations and reports.

The agent is a **single orchestrator**. The four components beneath it (Data Pipeline, Carbon Engine, Knowledge Services, Analysis and Reporting) are **services and workflows that the orchestrator invokes**. They are not independent autonomous agents.

LangChain and the Groq API provide the prompt, model, tool-calling and retrieval interfaces the orchestrator relies on. Python services execute all deterministic operations.

---

## 2. Architecture diagram

```mermaid
flowchart TB
    subgraph LAYER["Orchestration layer"]
        direction TB
        LG["<b>AI Orchestration — LangGraph</b><br/>Routing · Workflow state · Retries · Human approval"]
        LC["<b>LangChain + Groq API</b><br/>Prompts · Model integration · Tool calling · Retrievers"]
        LG --> LC
    end

    DP["<b>Data Pipeline</b><br/>Parsing · OCR · Pandas cleaning · Validation"]
    CE["<b>Carbon Engine</b><br/>Emission factors · Deterministic calculations"]
    KS["<b>Knowledge Services</b><br/>Company-document RAG · Regulatory RAG · SQL queries"]
    AR["<b>Analysis and Reporting</b><br/>Trends · Recommendations · PDF generation"]

    LAYER --> DP
    LAYER --> CE
    LAYER --> KS
    LAYER --> AR
```

The arrows show the LangGraph orchestrator invoking each component and receiving its results. The four components are services and workflows, not autonomous agents.

**Responsibilities at a glance**

| Layer | Owns |
|---|---|
| LangGraph | Workflow routing, state, conditional branches, retries, approval checkpoints |
| LangChain | LLM integration and tool interfaces |
| Groq API | Model inference |
| Python services | Deterministic operations: calculations, data cleaning, validation |

---

## 3. Component responsibilities

| Component | Responsibility |
|---|---|
| **AI Orchestration (LangGraph)** | Determines which workflow to execute for a request, maintains workflow state across steps, handles failures and retries, and pauses for human approval when required. It coordinates the components below and does not perform calculations itself. |
| **LangChain + Groq API** | Provides LLM integration, prompts, tool calling and retrieval interfaces. LangGraph decides what runs and when; LangChain and the Groq API supply the model and tool interfaces used within each step. |
| **Data Pipeline** | Extracts and cleans uploaded operational data (parsing, OCR, Pandas cleaning), normalizes it, and validates it before it is used by any other component. |
| **Carbon Engine** | Calculates emissions using appropriate emission factors and deterministic Python functions, so the same inputs always produce the same results. |
| **Knowledge Services** | Retrieves information from company documents and regulatory sources through RAG, and uses SQL queries for structured numerical data. |
| **Analysis and Reporting** | Identifies trends, supports evidence-based recommendations, and generates PDF reports from validated results. |

---

## 4. Key design principle

> **The LLM coordinates tasks and interprets results. It must not invent emission factors or perform authoritative carbon calculations itself.**

- **Deterministic services own the numbers.** Numerical calculations, data cleaning and validation are handled by deterministic Python services, not by the model.
- **Emission factors are looked up, not generated.** The Carbon Engine applies emission factors; the LLM only requests and interprets the results.
- **Uncertainty is disclosed.** Recommendations state which data is missing and how that limits confidence in the result.
- **Humans approve consequential actions.** LangGraph pauses the workflow for human approval before any consequential action is taken.

---

## 5. Skills and tools breakdown

The single LangGraph orchestrator coordinates **six reusable skills**. A skill is a defined workflow with its own tools, validation rules and dependencies. A skill is **not** an independent autonomous agent.

**Tools** are the named functions a skill may call: deterministic Python services, retrieval interfaces and review steps. The one-line tool descriptions below state the intended responsibility of each proposed tool.

| # | Skill | Main purpose |
|---|---|---|
| 1 | Data Ingestion and Cleaning | Validated activity records from uploaded files |
| 2 | Carbon Accounting | Emission calculations and inventory runs |
| 3 | Company and Regulatory Knowledge Retrieval | Cited answers and exact company figures |
| 4 | Emissions Analysis | Breakdowns, trends, comparisons, anomalies |
| 5 | Recommendations and Prioritization | Ranked, evidence-based recommendations |
| 6 | Reporting | PDF reports from validated results |

### Skill 1 — Data Ingestion and Cleaning

**Purpose.** Turns uploaded operational files into validated activity records that other skills can rely on.

**Invoked when.** A file is uploaded, or required activity data is missing or has not been validated.

**Workflow.**

```mermaid
flowchart LR
    A[Inspect] --> B[Extract] --> C[Profile] --> D[Map] --> E[Clean] --> F[Validate] --> G[Resolve ambiguities] --> H[Save]
```

| Tool | Intended responsibility |
|---|---|
| `inspect_file` | Identify the file type and structure before extraction |
| `extract_file_data` | Extract tabular and text content (parsing, OCR where needed) |
| `profile_dataset` | Summarize columns, types, ranges, gaps and duplicates |
| `map_columns` | Map source columns to the activity-data schema |
| `clean_tabular_data` | Normalize and clean data with deterministic Pandas processing |
| `validate_activity_data` | Apply validation rules to fields, units and values |
| `request_data_clarification` | Ask the user to resolve missing or ambiguous items |
| `save_validated_records` | Persist only records that passed validation |

| Aspect | Detail |
|---|---|
| **Inputs** | Uploaded operational files; company, facility and reporting-period context |
| **Outputs** | Validated activity records with source-file references, validation warnings, open clarification requests |
| **Validation rules** | Deterministic Python and Pandas rules check required fields, units and values. Missing quantities and ambiguous units are **never guessed**; they go to `request_data_clarification` and are not saved until resolved. |
| **Dependencies** | No upstream skill. Supplies validated records to Carbon Accounting. |

### Skill 2 — Carbon Accounting

**Purpose.** Calculates emissions from validated activity data and applicable emission factors, and explains the stored results.

**Invoked when.** A calculation, inventory run, emission breakdown or run comparison is requested, or new validated data needs calculating.

| Tool | Intended responsibility |
|---|---|
| `classify_emission_source` | Assign activity records to emission source categories |
| `search_emission_factors` | Find candidate emission factors for a source |
| `validate_emission_factor` | Check a factor's source, units and applicability |
| `calculate_emissions` | Compute emissions for records using validated factors (Python) |
| `run_carbon_inventory` | Run a full inventory for a period and boundary |
| `compare_inventory_runs` | Compare stored inventory runs |
| `get_emission_breakdown` | Break results down by source, facility or period |
| `explain_emission_result` | Explain a stored result and the factors behind it |

| Aspect | Detail |
|---|---|
| **Inputs** | Validated activity records; reporting period and organizational boundary; candidate emission factors |
| **Outputs** | Emissions by record and source category, inventory runs with the factors used, breakdowns, run-to-run comparisons |
| **Validation rules** | Every factor needs a **traceable source**, units compatible with the activity data, and geographic and temporal applicability to the reporting period. Python performs all calculations. The LLM must not invent factors or numerical results, and `explain_emission_result` only explains stored results. |
| **Dependencies** | Data Ingestion and Cleaning for validated records; Knowledge Retrieval for factor source metadata when needed |

### Skill 3 — Company and Regulatory Knowledge Retrieval

**Purpose.** Answers questions from company documents, regulations and GHG standards with citations, and retrieves exact figures from company records.

**Invoked when.** A question concerns company policy, documents, regulations or standards, or another skill needs evidence.

| Tool | Intended responsibility |
|---|---|
| `search_company_documents` | Retrieve passages from company documents (document RAG) |
| `query_company_records` | Run SQL queries for exact structured numerical data |
| `search_regulations` | Retrieve passages from regulatory sources |
| `search_ghg_standards` | Retrieve passages from GHG standards and technical guidance |
| `get_source_metadata` | Return provenance for a source (title, origin, date, version) |
| `verify_regulatory_applicability` | Check whether a requirement applies to the company and context |
| `answer_with_citations` | Compose an answer that cites its sources |

| Aspect | Detail |
|---|---|
| **Inputs** | The question; company, facility and jurisdiction scope; reporting period where relevant |
| **Outputs** | Cited answers, source metadata, exact structured values, an applicability assessment for regulatory claims |
| **Validation rules** | See below. |
| **Dependencies** | Company records and indexed documents. Independent of other skills; supports Analysis, Recommendations and Reporting. |

**Document RAG versus SQL.**

| Need | Mechanism | Why |
|---|---|---|
| Unstructured knowledge (policies, procedures, regulations, guidance) | Document RAG | Semantic retrieval over text |
| Exact structured numerical data (quantities, totals, dates) | SQL queries | Numbers are read from records, not from retrieved text |

**Source classification.** Applicable **Egyptian legal requirements** are kept distinct from **voluntary standards** and **technical guidance**. `verify_regulatory_applicability` runs before a requirement is stated as binding. Claims without a source are reported as unsupported.

### Skill 4 — Emissions Analysis

**Purpose.** Interprets stored inventory results: breakdowns, trends, comparisons, intensity and anomaly investigation.

**Invoked when.** A user asks what drove emissions, how they changed, or how facilities compare; also before recommendations and reports.

| Tool | Intended responsibility |
|---|---|
| `get_emission_summary` | Summarize inventory results for a scope and period |
| `analyze_emission_trends` | Analyze change over time |
| `calculate_emission_intensity` | Relate emissions to a production or activity denominator |
| `detect_anomalies` | Flag unusual values or changes for investigation |
| `compare_facilities` | Compare facilities on a like-for-like basis |
| `investigate_variance` | Decompose a change into contributing sources |
| `estimate_reduction_scenarios` | Estimate effects of reduction options, with stated assumptions |
| `prepare_chart_data` | Prepare validated data for charts in reports |

| Aspect | Detail |
|---|---|
| **Inputs** | Inventory results from Carbon Accounting; production or activity data for intensity metrics; supporting company evidence |
| **Outputs** | Summaries, trend and facility comparisons, intensity metrics, flagged anomalies with evidence, scenario estimates, chart data |
| **Validation rules** | Comparisons use like-for-like reporting periods and boundaries. An anomaly is a **signal to investigate, not proof of its cause**. Reduction scenarios are labelled estimates with stated assumptions, and are not produced when inputs are missing. |
| **Dependencies** | Carbon Accounting; Knowledge Retrieval when investigation needs company documents or records |

### Skill 5 — Recommendations and Prioritization

**Purpose.** Produces evidence-based reduction and compliance recommendations and ranks them for management review.

**Invoked when.** A user asks how to reduce emissions or what to do first, and as part of report preparation.

| Tool | Intended responsibility |
|---|---|
| `generate_recommendation_candidates` | Propose candidate actions from analysis and evidence |
| `estimate_recommendation_impact` | Estimate carbon and financial impact where evidence allows |
| `validate_recommendation` | Check a candidate for evidence, feasibility and consistency |
| `rank_recommendations` | Rank validated candidates with configurable weights |
| `submit_recommendation_for_review` | Send recommendations to management for review |
| `record_recommendation_decision` | Record the reviewer's decision |
| `track_implemented_recommendation` | Track recommendations that were implemented |

| Aspect | Detail |
|---|---|
| **Inputs** | Analysis results and inventory; retrieved company and regulatory evidence; previous recommendation decisions |
| **Outputs** | Validated candidates, a ranked list with rationale, review submissions, recorded decisions, implementation tracking |
| **Dependencies** | Emissions Analysis and Knowledge Retrieval; built on Carbon Accounting results |

**Ranking criteria.**

| Criterion | Meaning |
|---|---|
| Carbon reduction | Expected emissions reduction |
| Financial return | Expected financial benefit relative to cost |
| Feasibility | Practicality of implementation |
| Evidence confidence | Strength of the supporting evidence |

**Validation rules.**

- The ranking weights are **configurable and provisional**.
- **Mandatory compliance actions** are listed separately from **optional improvements**.
- Savings or reduction figures are **never invented**. Where evidence is insufficient, the estimate is reported as unknown.
- Management reviews recommendations before consequential actions.

### Skill 6 — Reporting

**Purpose.** Assembles validated results into a PDF report.

**Invoked when.** A report is requested.

| Tool | Intended responsibility |
|---|---|
| `prepare_report_data` | Gather validated calculations, analysis, recommendations, citations, assumptions and chart data |
| `generate_pdf_report` | Produce the PDF report |
| `get_report_status` | Report generation status |

| Aspect | Detail |
|---|---|
| **Inputs** | Validated calculations, analysis results, recommendations, citations, assumptions and chart data |
| **Outputs** | A PDF report and its generation status |
| **Validation rules** | Reports use only validated calculations and stored results. Assumptions, missing data and uncertainty are stated, and recommendations still awaiting review are marked as such. |
| **Dependencies** | Carbon Accounting, Emissions Analysis and Recommendations; citations from Knowledge Retrieval |

---

## 6. Context management

Reliable decisions depend on the right context at each step. The agent assembles a **task-specific context** from stored records and retrieval instead of passing every company document and the entire conversation to the LLM.

| Context | Role in decisions |
|---|---|
| Current request and conversation context | Defines the intent and scope, and resolves references to earlier answers |
| Company and facility information | Scopes which entities, sites and permissions apply to the request |
| Reporting period and organizational boundaries | Keeps calculations and comparisons consistent in period and scope |
| Validated operational and environmental data | Input to calculations; the source of truth for activity data |
| Relevant emission factors and their sources | Supports correct factor selection and traceable calculations |
| Retrieved company documents and regulatory evidence | Provides citable evidence for answers, applicability checks and recommendations |
| Previous analysis results and recommendation decisions | Preserves continuity and avoids contradicting or repeating earlier work |
| Missing information, validation warnings and uncertainty | Carried forward so answers disclose data gaps and limits on confidence |

**Retrieve only what the task needs.** The orchestrator selects the context relevant to the current task, such as one facility and period, or the few passages that match a question. Unrelated documents and the full conversation are not sent to the LLM.

**Records are the source of truth.** Company data and validated calculation results remain authoritative. The LLM reads them as context; it does not replace or overwrite them.

---

## 7. Reasoning and decision-making

The agent follows a **bounded workflow**. It selects among the six skills and their tools, and every step is controlled by the LangGraph graph. It is **not** an unrestricted autonomous agent, and no additional multi-agent or reasoning framework is used.

### Decision workflow

```mermaid
flowchart TB
    S1["1. Understand the user's request"] --> S2["2. Identify the required skill or skills"]
    S2 --> S3["3. Check that required company data and context are available"]
    S3 --> S4["4. Call the appropriate tools in the correct order"]
    S4 --> S5["5. Validate tool outputs and identify missing or conflicting evidence"]
    S5 -->|"gaps or conflicts"| S6["6. Run more tools or ask the user for clarification"]
    S6 -->|"bounded retries"| S4
    S5 -->|"sufficient evidence"| S7["7. Produce an answer grounded in validated results and cited evidence"]
    S7 --> S8["8. Request human approval when required"]
```

| Step | What happens |
|---|---|
| 1. Understand the request | Interpret intent, scope, facility and reporting period |
| 2. Identify the skill(s) | Select one skill or a combination |
| 3. Check data and context | Confirm that required company data and context are available |
| 4. Call tools in order | Invoke tools in the correct sequence for the selected skills |
| 5. Validate outputs | Check results; identify missing or conflicting evidence |
| 6. Iterate or clarify | Run additional tools or ask the user for clarification, within bounded retries |
| 7. Answer | Ground the answer in validated results and cited evidence |
| 8. Approval | Pause for human approval when required |

### Example: "Why did emissions increase last quarter?"

```mermaid
sequenceDiagram
    actor User
    participant O as LangGraph orchestrator
    participant CA as Carbon Accounting
    participant EA as Emissions Analysis
    participant KR as Knowledge Retrieval

    User->>O: Why did emissions increase last quarter?
    O->>CA: Retrieve comparable inventory results
    CA-->>O: Inventory results for both periods
    O->>EA: Check reporting periods and production levels
    EA-->>O: Comparable basis confirmed, intensity metrics
    O->>EA: Identify sources contributing to the increase
    EA-->>O: Contributing sources and variance
    O->>KR: Look for evidence of possible explanations
    KR-->>O: Relevant documents and records, with citations
    O-->>User: Findings, cited evidence and remaining uncertainties
```

| Step | What the agent does | Tools |
|---|---|---|
| 1 | Retrieves comparable inventory results for last quarter and the comparison period | `get_emission_summary`, `compare_inventory_runs` |
| 2 | Checks that reporting periods and boundaries match, and compares production levels | `calculate_emission_intensity` |
| 3 | Identifies the emission sources contributing most to the increase | `get_emission_breakdown`, `investigate_variance` |
| 4 | Investigates possible explanations using the evidence available in company documents and records | `search_company_documents`, `query_company_records` |
| 5 | Responds with the findings and the remaining uncertainties, with citations for evidence used | `answer_with_citations` |

**Response rule.** The agent reports what the data shows and what it cannot establish. It **does not claim a cause** that the data cannot support.

### Who does what

| Layer | Role during reasoning |
|---|---|
| **LangGraph** | Controls workflow routing, state, conditional branches, retries and approval checkpoints |
| **LangChain** | Handles LLM integration and tool interfaces |
| **Groq API** | Provides model inference |
| **Python services** | Execute deterministic operations: calculations, data cleaning and validation |

---

## 8. Memory architecture

Four kinds of memory are kept separate because each serves a different purpose.

| Memory | What it holds | Why it is needed |
|---|---|---|
| **A. Conversation memory** | Conversation history and relevant summaries | Lets the agent understand follow-up questions and refer to earlier discussion. Relevant past context is retrieved; the entire conversation is not loaded each time. |
| **B. Company knowledge and operational records** | Validated company data, uploaded documents, carbon inventory results and their source information | The **source of truth** for company facts and calculations. It is not conversational memory. |
| **C. Workflow state** | Current task, selected workflow, tool results, validation issues, retries and approval status | Lets LangGraph route steps, enforce retry limits and track approvals. LangGraph checkpointing can resume interrupted workflows. |
| **D. Long-term project context** | Relevant company settings, approved assumptions, reporting preferences and confirmed decisions | Preserves confirmed context across sessions, where appropriate, so it need not be re-established. |

### Boundaries between the memory types

- Conversation memory, company records and LangGraph workflow checkpoints serve **different purposes** and are not interchangeable.
- The company database is **not duplicated** inside the agent's memory; the agent retrieves or references it.
- Memory respects **company-level access permissions**.
- An earlier AI-generated statement is **never treated as verified fact**. Facts come from company records and validated results.

---

## 9. How the skills work together

The orchestrator routes each request only to the skills it needs and combines their results into one evidence-based response.

```mermaid
flowchart LR
    U([User request]) --> O["<b>LangGraph orchestrator</b><br/>routes · keeps state · combines results"]
    O --> S1["1 · Data Ingestion and Cleaning"]
    O --> S2["2 · Carbon Accounting"]
    O --> S3["3 · Company and Regulatory Knowledge Retrieval"]
    O --> S4["4 · Emissions Analysis"]
    O --> S5["5 · Recommendations and Prioritization"]
    O --> S6["6 · Reporting"]
    S1 --> R(["Evidence-based response"])
    S2 --> R
    S3 --> R
    S4 --> R
    S5 --> R
    S6 --> R
```

Skills that a request does not need are not invoked.

### Workflow A — Calculate and explain emissions

```mermaid
flowchart LR
    A([User request]) --> B{"Required data available and validated?"}
    B -- No --> C["Data ingestion and validation"]
    C --> D["Carbon accounting"]
    B -- Yes --> D
    D --> E["Emissions analysis"]
    E --> F(["Evidence-based response"])
```

### Workflow B — Recommend reductions and generate a report

```mermaid
flowchart LR
    A(["Validated inventory"]) --> B["Emissions analysis"]
    B --> C["Knowledge retrieval"]
    C --> D["Recommendation generation and validation"]
    D --> E["Prioritization"]
    E --> F{"Human review required?"}
    F -- Yes --> G["Human review"]
    G --> H(["PDF reporting"])
    F -- No --> H
```

### Not every request requires all six skills

| Request | Skills involved |
|---|---|
| Regulatory question | Knowledge Retrieval only |
| Calculate emissions from a newly uploaded file | Data Ingestion and Cleaning, then Carbon Accounting |
| Explain a change in emissions | Carbon Accounting and Emissions Analysis, with Knowledge Retrieval when evidence is needed |
| Recommend reductions or request a report | Several skills, depending on which results already exist (see Workflow B) |

### Skill dependencies

| Skill | Depends on |
|---|---|
| 1. Data Ingestion and Cleaning | None upstream |
| 2. Carbon Accounting | 1 (validated records); 3 (factor source metadata, when needed) |
| 3. Knowledge Retrieval | Company records and indexed documents |
| 4. Emissions Analysis | 2; 3 when investigation needs evidence |
| 5. Recommendations and Prioritization | 4 and 3; built on 2 |
| 6. Reporting | 2, 4 and 5; citations from 3 |

---

## 10. Implementation principles

1. **One orchestrating agent, six reusable skills.**
2. **Deterministic tools** for numerical calculations and data validation.
3. **Evidence and provenance** for emission factors and regulatory claims.
4. **Explicit handling of missing data and uncertainty.**
5. **Relevant context retrieval** rather than unlimited context loading.
6. **Separate** conversation memory, company records and workflow state.
7. **Bounded retries** and clear error handling.
8. **Human approval** for consequential decisions.

---

## 11. Glossary

| Term | Meaning in this document |
|---|---|
| **Orchestrator** | The single LangGraph-controlled agent that routes requests, keeps state and combines results |
| **Skill** | A reusable workflow with its own tools, validation rules and dependencies |
| **Tool** | A named function a skill may call (deterministic Python service, retrieval interface or review step) |
| **RAG** | Retrieval-augmented generation: retrieving relevant passages to ground an answer |
| **Activity data** | Operational quantities (for example, energy or fuel use) that emissions are calculated from |
| **Emission factor** | A coefficient converting activity data into emissions, with a traceable source |
| **Inventory run** | A stored carbon inventory calculation for a period and organizational boundary |
| **Checkpoint** | A saved LangGraph workflow state that allows an interrupted workflow to resume |
| **Provenance** | The traceable source and metadata for a factor, figure or regulatory claim |

---

*Proposed architecture for the Carbon Footprint AI graduation project. Not implemented.*
