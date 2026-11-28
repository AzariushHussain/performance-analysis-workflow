-- Phase 2 reference tables supplied in the architecture design.
-- Worker, authorization, dry-run, and atomic promotion logic are separate.
CREATE SCHEMA IF NOT EXISTS governance;

CREATE TABLE governance.kpi_formula_drafts (
    draft_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kpi_code          TEXT NOT NULL,
    domain            TEXT NOT NULL CHECK (domain IN ('FIN', 'HR', 'MNA')),
    kpi_name          TEXT NOT NULL,
    business_formula  TEXT NOT NULL,
    sql_view_name     TEXT NOT NULL,
    sql_select_def    TEXT NOT NULL,
    python_calc_spec  JSONB,
    dry_run_preview   JSONB NOT NULL,
    source_doc_sha256 TEXT NOT NULL,
    submitted_by_oid TEXT NOT NULL,
    status            TEXT NOT NULL CHECK (status IN ('PENDING_REVIEW', 'APPROVED', 'REJECTED')),
    reviewer_notes    TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Add vector(384) and search_tsv when optional embedding is enabled.
CREATE TABLE governance.kpi_registry (
    registry_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kpi_code          TEXT NOT NULL,
    version           INT NOT NULL,
    domain            TEXT NOT NULL CHECK (domain IN ('FIN', 'HR', 'MNA')),
    kpi_name          TEXT NOT NULL,
    business_formula  TEXT NOT NULL,
    sql_view_name     TEXT NOT NULL,
    sql_select_def    TEXT NOT NULL,
    python_calc_spec  JSONB,
    status            TEXT NOT NULL CHECK (status IN ('APPROVED', 'SUPERSEDED', 'DEPRECATED')),
    source_doc_sha256 TEXT NOT NULL,
    submitted_by_oid TEXT NOT NULL,
    approved_by_oid  TEXT NOT NULL,
    approved_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_four_eyes CHECK (submitted_by_oid <> approved_by_oid),
    CONSTRAINT uq_kpi_version UNIQUE (kpi_code, version)
);

CREATE UNIQUE INDEX uq_active_kpi_code
    ON governance.kpi_registry (kpi_code)
    WHERE status = 'APPROVED';
