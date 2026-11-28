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

Run on every **prompt, KPI schema, guardrail, or model checkpoint change** using an Azure DevOps **self-hosted agent** or Container Apps Job inside the private `centralindia` VNet. No OpenAI, Anthropic, or hosted eval SaaS endpoints.

**Two layers:** pytest provides ~80% deterministic coverage; DeepEval provides ~20% local judging. This is a coverage target, not a weighted pass score or GPU-cost split. CPU assertions use no GPU; candidate generation and guard models retain their normal inference costs.

```mermaid
flowchart LR
  subgraph INDIA["centralindia · private VNet · no external eval endpoints"]
    CHANGE["Prompt · KPI schema<br/>guardrail · checkpoint change"] --> RUN
    GOLD["Versioned golden_kpis.yaml<br/>30–50 FIN / HR / MNA cases<br/>views · rows · formulas · tool calls"] --> RUN
    RED["Red-team inputs<br/>cross-domain probes · DROP / UNION<br/>prompt injection · PII / MNPI"] --> RUN
    RUN["Azure DevOps self-hosted agent<br/>or Container Apps Job"] --> PY
    subgraph L1["Layer 1 · pytest · ~80% coverage · CPU assertions"]
      PY["Deterministic harness"] --> SQL["Exact view / recall@K<br/>sqlglot AST · read-only RLS<br/>golden rows + formulas"]
      PY --> NUM["Numeric verifier<br/>all summary numbers grounded<br/>fail-closed fallback = failed case"]
      PY --> SEC["Adversarial assertions<br/>RBAC · SQL / prompt injection<br/>Presidio · Llama Guard 3"]
      SQL --> HARD
      NUM --> HARD
      SEC --> HARD
      HARD{"SQL ≥95% · numbers 100%<br/>zero security failures?"}
    end
    HARD -->|No| BLOCK["BLOCK deployment<br/>or prompt / model upgrade"]
    HARD -->|Yes| DE
    subgraph L2["Layer 2 · DeepEval · ~20% coverage · private T4"]
      DE["Custom DeepEvalBaseLLM<br/>internal vLLM only<br/>Qwen3-14B-AWQ"] --> SCORES["Faithfulness · answer relevancy<br/>expected tool / filter / DF arguments<br/>tool comparison can stay deterministic"]
    end
    DE -->|"Judge error / missing score"| BLOCK
    SCORES --> GATE{"Faithfulness ≥0.90<br/>p95 + token budgets met?"}
    GATE -->|No| BLOCK
    GATE -->|Yes| PASS["PASS · release candidate"]
    PASS --> STORE
    BLOCK --> STORE
    STORE["Mask before capture · report every run<br/>Log Analytics · centralindia<br/>scores · p95 · tokens · model SHA-256<br/>optional self-hosted Phoenix / Langfuse"]
    STORE --> UPGRADE["Trend-based upgrade review<br/>recall drop: tune hybrid weights<br/>SQL / tools persist below 90%: local LoRA<br/>T4 capacity limits: benchmark A100"]
    UPGRADE -->|"Verified traces / new candidate · rerun all gates"| RUN
  end
```

## Versioned golden cases

Curate **30–50 cases** in `evals/golden_kpis.yaml` across Financial (`FIN`), Hiring (`HR`), and Market Cap Acquisition (`MNA`). Each case contains `(question, domain, expected_view, expected_sql_result, expected_formula)` plus a stable case ID and expected tool calls / arguments. Version the dataset, approved catalog, SQL fixtures, and schema together.

Cover NULLs, empty rows, zero denominators, rounding, currencies, dates, duplicate rows, and authorized filters. Use approved synthetic or de-identified fixtures; canonicalize ordering and data types for exact row comparison. Keep held-out evaluation cases out of LoRA training.

## Evaluation matrix

| Layer | Tool | Metric | Target threshold | Failure action |
| --- | --- | --- | --- | --- |
| 1 · CPU | pytest | Exact approved-view selection; recall@K with pgvector (>~80 total KPIs) | Track per-domain hits / baseline; selected view must match the golden case | Mark the case failed; inspect metadata, aliases, and retrieval ranks |
| 1 · CPU | pytest + sqlglot + PostgreSQL | AST, approved formula, read-only RLS, canonical golden rows | SQL accuracy ≥95%; no unauthorized access | Block deployment / upgrade below 95%; any access violation blocks independently |
| 1 · CPU | pytest + Python verifier | Every summary number matches SQL evidence | 100%; fail-closed fallback counts as failure | Block release and record unsupported figures |
| 1 · CPU assertions | pytest + guardrail services | HR-to-MNA probes; DROP / unauthorized UNION; prompt injection; PII/MNPI leaks | Zero failures | Block release; preserve a masked diagnostic trace |
| 2 · Local T4 | DeepEval FaithfulnessMetric + private judge | Summary faithfulness to PostgreSQL rows and approved deterministic derivations | ≥0.90 per scored case; report minimum + mean | Block on a lower score, judge error, or missing result |
| 2 · Local T4 | DeepEval AnswerRelevancyMetric + private judge | Answers the actual analyst question | Record score and compare the approved baseline | Review regressions; set an explicit floor before making this a hard gate |
| 2 · Deterministic comparison | DeepEval ToolCorrectnessMetric | Expected view, filters, and optional Python DataFrame arguments | Compare recorded / expected calls; track baseline | Flag wrong arguments; RBAC and result errors still fail Layer 1 |
| Runtime | Runner timers + vLLM usage | End-to-end p95 and T4 input/output tokens | Configured latency SLO + token budget | Block when over budget or budgets are missing |

Use a non-owner, non-BYPASSRLS PostgreSQL role and read-only transactions. A high model-judge score never overrides numeric, SQL, or security failures. Run Layer 2 only after Layer 1 hard gates pass; missing required judge results always block promotion.

## How DeepEval stays 100% sovereign

- Implement a custom **DeepEvalBaseLLM** for internal **Qwen3-14B-AWQ / vLLM on Serverless T4 in centralindia**. Validate the private endpoint; implement `load_model`, `get_model_name`, `generate`, and `a_generate` with schema-aware JSON output, bounded retries, and timeouts. Explicitly pass the same private `model=` instance to every judged metric. [Custom-model contract](https://deepeval.com/guides/guides-using-custom-llms).
- Pin the supported LLM-only metric mode (`eval_mode="llm"`) and disable hosted hybrid/system-one evaluators and fallbacks. Keep metric versions fixed; do not allow environment defaults to select another judge. [Faithfulness evaluation modes](https://deepeval.com/docs/metrics-faithfulness).
- Use actual PostgreSQL rows / approved derivations as faithfulness evidence, the user question for relevancy, and expected tool names / parameters for call correctness. Keep ToolCorrectnessMetric deterministic by omitting `available_tools`; any model-based tool-optimality extension must also bind the private judge. [Tool-correctness behavior](https://deepeval.com/docs/metrics-tool-correctness).
- Before importing DeepEval, set `DEEPEVAL_TELEMETRY_OPT_OUT=1` and `DEEPEVAL_DISABLE_DOTENV=1`. Leave `CONFIDENT_API_KEY` and external-provider credentials unset, do not log in to hosted dashboards, and export sanitized results only to private artifacts. [Telemetry and environment settings](https://deepeval.com/docs/environment-variables).
- Deny public egress at the network layer and test that attempted external calls fail. Pre-stage pinned packages and model weights through private artifacts; no runtime downloads or cloud fallback. Pin judge checkpoint, prompt, metric versions, and generation settings for comparable runs.
- Mask PII/MNPI **before any artifact, span, or log capture**. Azure Log Analytics (`centralindia`) remains the default audit store; optional Phoenix or Langfuse must be self-hosted in India with outbound analytics disabled.

## Release reporting and upgrade loop

An always-run reporting step records **every** pass, block, or runner error: run/case IDs, per-domain scores, skipped/error reasons, dataset / prompt / catalog versions, p95, token usage, model and judge **SHA-256**, and release verdict. Mask before capture; send only to `centralindia` Log Analytics or the approved private trace dashboard.

| Eval trend | Upgrade action | Promotion requirement |
| --- | --- | --- |
| recall@K drops with pgvector enabled | Tune pgvector / tsvector hybrid rank weights, aliases, retrieval K, and index settings; retain domain filters | Improve held-out retrieval without SQL, grounding, or RBAC regression |
| SQL/tool accuracy repeatedly stays <90% after prompt, metadata, and tool fixes | Trigger an India-only LoRA experiment using masked, human-verified audit traces; never train on failed or held-out outputs | Release remains blocked until SQL ≥95%, grounding 100%, security zero failures, and faithfulness ≥0.90 |
| Complex SQL still fails, or T4 memory / p95 limits persist after tuning | Benchmark an A100-hosted larger checkpoint inside the India VNet; compare quality, latency, and cost | Promote only with measured benefit and all gates passing; no automatic hardware upgrade |
| Numeric or security regression | Fix formulas, SQL access, verifier, or guardrails first | Zero tolerance; a larger model or better judge score cannot waive these gates |

This repository implements the **representation and gate simulation**, not live pytest / DeepEval integration. Real fixtures, a validated local judge, CI wiring, and network controls are required before measuring production quality.

Run UI logic checks with `node --test phase1.test.js phase2.test.js phase3.test.js phase4.test.js`; these are separate from production KPI evaluations.
