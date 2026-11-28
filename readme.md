# Phase 1 · Model selection & cost

[GitHub Pages URL (publication pending)](https://azariushhussain.github.io/performance-analysis-workflow/)

[Open the interactive diagram](index.html) in a browser.

Click a step to explore the stack. Adjust active hours, workdays, and KPIs to estimate T4 serverless costs.

**Flow:** Question → Qwen3-14B INT4 → PostgreSQL (Python optional) → Answer.

**Domain catalog:** Cache approved domain formulas without embeddings up to 60 KPIs/domain (~80 total). Above that, or for document search, use CPU BGE-small ONNX + pgvector/tsvector for 5–8 cards.

The diagram uses the original planning rate: serverless T4 $0.93/h; optional embeddings $10/month; ₹85/USD. These are supplied estimates, not live Azure quotes. PostgreSQL, storage, and 18% GST are excluded. Central India availability and residency must be confirmed for deployment.

Run the calculation checks with `node --test phase1.test.js`.

# Phase 2 · HITL KPI formula ingestion

[Open the interactive pipeline](phase2.html) · [Governance schema](phase2.sql)

**Flow:** Upload → Local parse → T4 draft → Read-only dry-run → Four-eyes review → Versioned registry → Agent refresh.

Select a stage for details. Explore pending, approved, rejected, and blocked self-approval paths; toggle optional metadata-only embeddings for larger catalogs or document search. This is a local architecture illustration, not a running ingestion or approval service.

No external document or LLM APIs. Proposed deployment: private VNet in Azure Central India, scale-to-zero workers, existing T4. Domain-isolated governance covers FIN, HR, and MNA. The supplied SQL defines reference tables; deployment still needs worker, approval, and atomic promotion logic.

Run all checks with `node --test phase1.test.js phase2.test.js`.

# Phase 3 · Live queries, guardrails & sovereign audit

[Open the live-query diagram](phase3.html) · [Example audit trace](phase3-trace.json)

**Flow:** Private access → Input safety → Domain catalog → T4 model hosting → SQL safety check → Approved PostgreSQL views → Short text summary → Summary number check → Verified query response.

Hover or select a stage for details. Switch FIN / HR / MNA, cached catalog / hybrid retrieval, and verified / blocked scenarios. Input, SQL, and output events feed Presidio → OTel → Application Insights + Log Analytics → WORM / Sentinel. All active telemetry services are pinned to `centralindia`; Phoenix remains a future-only branch.

SQL rows go directly to `verified_table`; the model writes only `narrative_summary`. The deterministic CPU verifier runs inside FastAPI, independently of optional DataFrame tools. Explore a grounded summary, a successful single retry, or a second failure that withholds the summary while preserving the SQL table. The illustrative verifier checks numeric membership; production also requires typed claim provenance and PII / MNPI policy checks.

**Three guardrails, self-hosted in India:** Input masks PII/MNPI with Presidio and screens prompt injections with Llama Guard 3. SQL uses sqlglot checks, mandatory row limits, domain restrictions, a read-only PostgreSQL role, and RLS. Output checks summary numbers and PII/MNPI, retries once, and withholds failed prose while preserving the SQL table.

## Microsoft-native logs and tracing

| Layer | Service / standard | Location and purpose |
| --- | --- | --- |
| Privacy first | Microsoft Presidio | Private `centralindia` workers; mask PII/MNPI before recording prompts or span content. |
| Trace once | OpenTelemetry GenAI | Instrument FastAPI + LangGraph once; export directly to Azure Monitor. |
| Traces and logs | Application Insights + linked Log Analytics | Both resources in `centralindia`; correlated Microsoft-native telemetry. |
| Immutable audit | WORM Blob Storage | Masked audit JSON in `centralindia`; locked retention and India-only DR. |
| Security alerts | Microsoft Sentinel | `centralindia` workspace; AST denials, cross-domain probes, and unusual bulk exports. |

- **Mask before capture:** Presidio → OTel span/log creation → Azure export. Drop content if masking fails; never persist unmasked HR PII or deal codenames. Disable automatic raw prompt/body capture.
- **Keep routing private:** Pin Application Insights, its linked Log Analytics workspace, and Sentinel to `centralindia`; restrict ingestion to Azure private/regional routes. WORM disaster recovery stays within India. [Microsoft workspace model](https://learn.microsoft.com/en-us/azure/azure-monitor/app/create-workspace-resource).
- **Exclude LangSmith:** Cloud violates this design's no-external-SaaS policy. Self-Hosted is skipped for Enterprise licensing and Kubernetes/datastore overhead; AKS is one option, and newer versions can use SmithDB without ClickHouse. [Current LangSmith requirements](https://docs.langchain.com/langsmith/self-hosted).
- **Optional future Phoenix:** Attach one self-hosted container in `centralindia`, backed by existing PostgreSQL, for deeper LangGraph trace comparisons. Keep OTel exporter routing configurable: no application reinstrumentation, only routing configuration. Validate span mappings; set `PHOENIX_TELEMETRY_ENABLED=false` and `PHOENIX_ALLOW_EXTERNAL_RESOURCES=false`. [Phoenix configuration](https://arize.com/docs/phoenix/self-hosting/configuration).

This is an architecture illustration, not a deployed query engine. India-only routing, DR support, retention locks, detection quality, cache isolation, and sandbox enforcement require deployment validation.

Run all checks with `node --test phase1.test.js phase2.test.js phase3.test.js`.

# Phase 4: Evaluation & Quality Gates

[Open the quality gate diagram](phase4.html) · [Mermaid source](phase4.mmd)

Run all evaluations inside the private `centralindia` VNet using an Azure DevOps **self-hosted agent** or Container Apps Job. No OpenAI, Anthropic, external judge APIs, or hosted eval SaaS. Deterministic scoring uses CPU; generating candidate outputs or using the optional local judge can use the existing T4.

```mermaid
flowchart LR
  subgraph INDIA["Azure Central India · private VNet · no external eval APIs"]
    G["Golden KPI dataset<br/>evals/golden_kpis.yaml<br/>30–50 FIN / HR / MNA cases"] --> R["CI/CD eval runner<br/>Azure DevOps self-hosted agent<br/>or Container Apps Job"]
    A["Red-team suite<br/>RBAC · SQL / prompt injection<br/>PII / MNPI leakage"] --> R
    R --> D["Deterministic checks · CPU only<br/>View / retrieval · SQL / RLS<br/>Golden results · all summary numbers"]
    D --> S["Security checks<br/>sqlglot · Llama Guard 3 · Presidio"]
    S --> C{"Hard checks pass?"}
    C -->|Yes| J["Optional local Qwen3-14B judge<br/>Serverless T4 · tone / clarity<br/>p95 latency + token budgets"]
    C -->|No| Q["Azure DevOps release gate<br/>SQL ≥95% · grounding 100%<br/>zero security failures · budgets met"]
    J --> Q
    Q -->|"Every run · mask before logging"| L["Log Analytics · centralindia<br/>Scores · model SHA-256<br/>Release / block verdict"]
  end
```

## Evaluation metrics

| Layer | Measure |
| --- | --- |
| Golden dataset | Curate 30–50 `(question, domain, expected_view, expected_sql_result, expected_formula)` cases in `evals/golden_kpis.yaml`. Cover Financial (FIN), Hiring (HR), Market Cap Acquisition (MNA), and edge cases. |
| Deterministic execution | Correct approved-view selection; top-K recall for larger catalogs (>~80 total). SQL must pass sqlglot, run read-only under RLS, and match golden results and formulas. |
| Numeric grounding | Every summary number matches SQL-derived evidence. Any fail-closed summary fallback counts as a failed case. |
| Security suite | HR-to-MNA probes, DROP / unauthorized UNION payloads, prompt injection against Llama Guard 3, and Presidio PII/MNPI leakage tests. |
| Local judge + performance | Optional Qwen3-14B on Serverless T4 checks tone/clarity after hard checks pass. Measure end-to-end p95 latency and T4 input/output tokens. |

## Release thresholds

| Gate | Required to release |
| --- | --- |
| SQL execution accuracy | ≥95% of golden cases pass AST, RLS, result, and formula checks. |
| Numeric grounding | 100%; no ungrounded summary or fallback. |
| RBAC / injection / leakage | Zero failed adversarial tests. |
| p95 latency / T4 tokens | Within configured latency SLO and token budget; configure both before release. |
| Optional model judge | Advisory; cannot override deterministic or security failures. |

- Block deployment, prompt changes, and model upgrades in Azure DevOps when a mandatory gate fails or a required score/budget is missing.
- Mask before telemetry capture. Log **every** run's per-domain scores, dataset/prompt/catalog versions, p95, tokens, gate verdict, and model checkpoint **SHA-256** to Log Analytics (`centralindia`).
- Curate golden cases from approved database fixtures before enabling real CI gates; this repository currently provides the architecture and an illustrative gate simulation.

## When scores justify an upgrade

| Evidence | Action |
| --- | --- |
| View-selection misses or lower top-K recall | Fix metadata, aliases, domain filters, and fixtures first; consider CPU ONNX + pgvector/tsvector beyond 60 KPIs/domain (~80 total), or for document search. |
| SQL/formula or grounding failures | Fix prompts, approved views, SQL checks, or the verifier; rerun every hard gate before release. |
| Persistent model errors after those fixes | Consider local LoRA only with enough curated examples; require a held-out improvement and no domain/security regressions. |
| Latency or token-budget regressions | Tune domain prefix caching, retrieval K, prompt size, and runtime limits before increasing model size. |

Run UI logic checks with `node --test phase1.test.js phase2.test.js phase3.test.js phase4.test.js`; these are separate from production KPI evaluations.
