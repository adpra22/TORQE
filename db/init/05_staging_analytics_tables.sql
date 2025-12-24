-- =====================================================
-- TORCH: T-MSIS Outcome Review & Compliance Hub
-- 05 - Staging & Analytics Schema Tables
-- =====================================================

-- =====================================================
-- STAGING SCHEMA
-- =====================================================

SET search_path TO staging, public;

-- -----------------------------------------------------
-- DROP EXISTING TABLES (reverse dependency order)
-- -----------------------------------------------------

DROP TABLE IF EXISTS staging.data_type_mappings CASCADE;
DROP TABLE IF EXISTS staging.load_errors CASCADE;
DROP TABLE IF EXISTS staging.load_sessions CASCADE;

CREATE TABLE staging.load_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_run_id UUID NOT NULL,
    session_schema VARCHAR(100) NOT NULL,
    status VARCHAR(50) DEFAULT 'active',
    tables_created TEXT[],
    started_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    cleaned_up_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_load_sessions_run ON staging.load_sessions(job_run_id);
CREATE INDEX idx_load_sessions_status ON staging.load_sessions(status);

CREATE TABLE staging.load_errors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    load_session_id UUID REFERENCES staging.load_sessions(id) ON DELETE CASCADE,
    file_id UUID,
    row_number BIGINT,
    error_type VARCHAR(100),
    error_message TEXT,
    raw_data TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_load_errors_session ON staging.load_errors(load_session_id);

CREATE TABLE staging.data_type_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_type_id UUID NOT NULL,
    source_field VARCHAR(255) NOT NULL,
    source_type VARCHAR(100),
    target_field VARCHAR(255) NOT NULL,
    target_type VARCHAR(100) NOT NULL,
    transformation_rule TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(file_type_id, source_field)
);

-- =====================================================
-- ANALYTICS SCHEMA
-- =====================================================

SET search_path TO analytics, public;

-- -----------------------------------------------------
-- DROP EXISTING TABLES (reverse dependency order)
-- -----------------------------------------------------

DROP TABLE IF EXISTS analytics.alert_statistics CASCADE;
DROP TABLE IF EXISTS analytics.dashboard_snapshot CASCADE;
DROP TABLE IF EXISTS analytics.state_quality_scores CASCADE;
DROP TABLE IF EXISTS analytics.rule_performance CASCADE;
DROP TABLE IF EXISTS analytics.file_type_statistics CASCADE;
DROP TABLE IF EXISTS analytics.submission_summary CASCADE;
DROP TABLE IF EXISTS analytics.measure_history CASCADE;

CREATE TABLE analytics.measure_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID NOT NULL,
    state_code VARCHAR(2) NOT NULL,
    period_year INT NOT NULL,
    period_month INT NOT NULL,
    measure_value DECIMAL(10,4),
    numerator BIGINT,
    denominator BIGINT,
    status VARCHAR(50),
    job_run_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(rule_id, state_code, period_year, period_month)
);

CREATE INDEX idx_measure_history_rule ON analytics.measure_history(rule_id);
CREATE INDEX idx_measure_history_period ON analytics.measure_history(period_year, period_month);
CREATE INDEX idx_measure_history_state ON analytics.measure_history(state_code);

CREATE TABLE analytics.submission_summary (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_code VARCHAR(2) NOT NULL,
    period_year INT NOT NULL,
    period_month INT NOT NULL,
    environment CHAR(1) NOT NULL CHECK (environment IN ('P', 'T')),
    total_submissions INT DEFAULT 0,
    successful_submissions INT DEFAULT 0,
    failed_submissions INT DEFAULT 0,
    avg_quality_score DECIMAL(5,2),
    total_records BIGINT DEFAULT 0,
    total_files INT DEFAULT 0,
    avg_processing_time_minutes INT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(state_code, period_year, period_month, environment)
);

CREATE INDEX idx_submission_summary_period ON analytics.submission_summary(period_year, period_month);
CREATE INDEX idx_submission_summary_env ON analytics.submission_summary(environment);
COMMENT ON COLUMN analytics.submission_summary.environment IS 'P = Production, T = Test';

CREATE TABLE analytics.file_type_statistics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_type_id UUID NOT NULL,
    state_code VARCHAR(2) NOT NULL,
    period_year INT NOT NULL,
    period_month INT NOT NULL,
    total_files INT DEFAULT 0,
    total_records BIGINT DEFAULT 0,
    avg_file_size BIGINT,
    pass_rate DECIMAL(5,2),
    avg_errors_per_file DECIMAL(10,2),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(file_type_id, state_code, period_year, period_month)
);

CREATE TABLE analytics.rule_performance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID NOT NULL,
    period_year INT NOT NULL,
    period_month INT NOT NULL,
    total_executions INT DEFAULT 0,
    pass_count INT DEFAULT 0,
    fail_count INT DEFAULT 0,
    flag_count INT DEFAULT 0,
    avg_value DECIMAL(10,4),
    min_value DECIMAL(10,4),
    max_value DECIMAL(10,4),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(rule_id, period_year, period_month)
);

CREATE INDEX idx_rule_performance_rule ON analytics.rule_performance(rule_id);

CREATE TABLE analytics.state_quality_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_code VARCHAR(2) NOT NULL,
    period_year INT NOT NULL,
    period_month INT NOT NULL,
    overall_score DECIMAL(5,2),
    completeness_score DECIMAL(5,2),
    accuracy_score DECIMAL(5,2),
    timeliness_score DECIMAL(5,2),
    consistency_score DECIMAL(5,2),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(state_code, period_year, period_month)
);

CREATE INDEX idx_state_scores_state ON analytics.state_quality_scores(state_code);

CREATE TABLE analytics.dashboard_snapshot (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    snapshot_date DATE NOT NULL,
    state_code VARCHAR(2),
    active_submissions INT DEFAULT 0,
    pending_validations INT DEFAULT 0,
    critical_alerts INT DEFAULT 0,
    avg_quality_score DECIMAL(5,2),
    submissions_this_month INT DEFAULT 0,
    next_deadline DATE,
    metrics_json JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(snapshot_date, state_code)
);

CREATE TABLE analytics.alert_statistics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_year INT NOT NULL,
    period_month INT NOT NULL,
    state_code VARCHAR(2),
    alert_type VARCHAR(100),
    severity VARCHAR(20),
    total_alerts INT DEFAULT 0,
    resolved_count INT DEFAULT 0,
    avg_resolution_time_hours DECIMAL(10,2),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
