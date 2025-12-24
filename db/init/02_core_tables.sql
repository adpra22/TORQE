-- =====================================================
-- TORCH: T-MSIS Outcome Review & Compliance Hub
-- 02 - Core Schema Tables
-- =====================================================

SET search_path TO core, public;

-- -----------------------------------------------------
-- DROP EXISTING TABLES (reverse dependency order)
-- -----------------------------------------------------

DROP TABLE IF EXISTS core.notifications CASCADE;
DROP TABLE IF EXISTS core.user_notification_preferences CASCADE;
DROP TABLE IF EXISTS core.notification_channels CASCADE;
DROP TABLE IF EXISTS core.alerts CASCADE;
DROP TABLE IF EXISTS core.errant_records CASCADE;
DROP TABLE IF EXISTS core.dq_measure_step_results CASCADE;
DROP TABLE IF EXISTS core.dq_measure_results CASCADE;
DROP TABLE IF EXISTS core.validation_check_results CASCADE;
DROP TABLE IF EXISTS core.validation_results CASCADE;
DROP TABLE IF EXISTS core.staging_load_batches CASCADE;
DROP TABLE IF EXISTS core.job_runs CASCADE;
DROP TABLE IF EXISTS core.files CASCADE;
DROP TABLE IF EXISTS core.tickets CASCADE;
DROP TABLE IF EXISTS core.submission_groups CASCADE;
DROP TABLE IF EXISTS core.validation_rules CASCADE;
DROP TABLE IF EXISTS core.dq_rule_specifications CASCADE;
DROP TABLE IF EXISTS core.dq_rules CASCADE;
DROP TABLE IF EXISTS core.job_definition_file_types CASCADE;
DROP TABLE IF EXISTS core.job_definitions CASCADE;
DROP TABLE IF EXISTS core.validation_stages CASCADE;
DROP TABLE IF EXISTS core.oba_categories CASCADE;
DROP TABLE IF EXISTS core.dq_categories CASCADE;
DROP TABLE IF EXISTS core.file_types CASCADE;
DROP TABLE IF EXISTS core.refresh_tokens CASCADE;
DROP TABLE IF EXISTS core.user_sessions CASCADE;
DROP TABLE IF EXISTS core.entra_group_role_mappings CASCADE;
DROP TABLE IF EXISTS core.user_entra_groups CASCADE;
DROP TABLE IF EXISTS core.entra_groups CASCADE;
DROP TABLE IF EXISTS core.users CASCADE;
DROP TABLE IF EXISTS core.role_permissions CASCADE;
DROP TABLE IF EXISTS core.permissions CASCADE;
DROP TABLE IF EXISTS core.roles CASCADE;

-- -----------------------------------------------------
-- ROLES & PERMISSIONS
-- -----------------------------------------------------

CREATE TABLE core.roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    is_super_user BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE core.permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE core.role_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES core.roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES core.permissions(id) ON DELETE CASCADE,
    access_level VARCHAR(20) DEFAULT 'view',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(role_id, permission_id)
);

-- -----------------------------------------------------
-- USERS (with Entra ID support)
-- -----------------------------------------------------

CREATE TABLE core.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255),
    full_name VARCHAR(255) NOT NULL,
    department VARCHAR(255),
    role_id UUID NOT NULL REFERENCES core.roles(id),

    -- Entra ID fields
    entra_id VARCHAR(255) UNIQUE,
    entra_object_id UUID UNIQUE,
    entra_upn VARCHAR(255),
    entra_tenant_id UUID,
    auth_provider VARCHAR(50) DEFAULT 'local',

    -- Profile
    avatar_url TEXT,
    job_title VARCHAR(255),
    office_location VARCHAR(255),
    phone_number VARCHAR(50),

    -- Status
    is_active BOOLEAN DEFAULT TRUE,
    is_external BOOLEAN DEFAULT FALSE,
    account_enabled BOOLEAN DEFAULT TRUE,

    -- Timestamps
    last_login_at TIMESTAMPTZ,
    last_synced_at TIMESTAMPTZ,
    password_changed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_email ON core.users(email);
CREATE INDEX idx_users_role ON core.users(role_id);
CREATE INDEX idx_users_active ON core.users(is_active);
CREATE INDEX idx_users_entra_object_id ON core.users(entra_object_id);
CREATE INDEX idx_users_auth_provider ON core.users(auth_provider);

-- -----------------------------------------------------
-- ENTRA ID GROUPS & MAPPINGS
-- -----------------------------------------------------

CREATE TABLE core.entra_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entra_group_id UUID NOT NULL UNIQUE,
    entra_tenant_id UUID NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    description TEXT,
    mail_nickname VARCHAR(255),
    group_type VARCHAR(50),
    is_synced BOOLEAN DEFAULT TRUE,
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE core.user_entra_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES core.users(id) ON DELETE CASCADE,
    entra_group_id UUID NOT NULL REFERENCES core.entra_groups(id) ON DELETE CASCADE,
    membership_type VARCHAR(50) DEFAULT 'member',
    synced_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, entra_group_id)
);

CREATE TABLE core.entra_group_role_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entra_group_id UUID NOT NULL REFERENCES core.entra_groups(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES core.roles(id) ON DELETE CASCADE,
    priority INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID REFERENCES core.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(entra_group_id, role_id)
);

-- -----------------------------------------------------
-- SESSIONS & TOKENS
-- -----------------------------------------------------

CREATE TABLE core.user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES core.users(id) ON DELETE CASCADE,
    session_token_hash VARCHAR(255) NOT NULL UNIQUE,

    -- Entra ID Token Info
    entra_access_token_hash VARCHAR(255),
    entra_refresh_token_hash VARCHAR(255),
    entra_id_token_claims JSONB,
    entra_token_expires_at TIMESTAMPTZ,

    -- Session metadata
    ip_address INET,
    user_agent TEXT,
    device_info JSONB,
    location_info JSONB,

    -- Status
    is_active BOOLEAN DEFAULT TRUE,
    last_activity_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,

    -- Revocation
    revoked_at TIMESTAMPTZ,
    revoked_reason VARCHAR(255),

    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_user_sessions_user ON core.user_sessions(user_id);
CREATE INDEX idx_user_sessions_active ON core.user_sessions(is_active, expires_at);
CREATE INDEX idx_user_sessions_token ON core.user_sessions(session_token_hash);

CREATE TABLE core.refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES core.users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES core.user_sessions(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    token_family UUID NOT NULL,
    is_revoked BOOLEAN DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user ON core.refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_family ON core.refresh_tokens(token_family);

-- -----------------------------------------------------
-- REFERENCE DATA
-- -----------------------------------------------------

CREATE TABLE core.file_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(10) NOT NULL UNIQUE,
    entity_code CHAR(1) NOT NULL,
    name VARCHAR(50) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    description TEXT,
    is_required BOOLEAN DEFAULT FALSE,
    display_order INT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE core.dq_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    display_order INT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE core.oba_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE core.validation_stages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    stage_order INT NOT NULL,
    is_blocking BOOLEAN DEFAULT TRUE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- -----------------------------------------------------
-- JOB DEFINITIONS
-- -----------------------------------------------------

CREATE TABLE core.job_definitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    expected_file_count INT,
    sequence_rules JSONB,
    validation_config JSONB,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID REFERENCES core.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE core.job_definition_file_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_definition_id UUID NOT NULL REFERENCES core.job_definitions(id) ON DELETE CASCADE,
    file_type_id UUID NOT NULL REFERENCES core.file_types(id),
    is_required BOOLEAN DEFAULT FALSE,
    expected_record_count_min INT,
    expected_record_count_max INT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(job_definition_id, file_type_id)
);

-- -----------------------------------------------------
-- DQ RULES
-- -----------------------------------------------------

CREATE TABLE core.dq_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id VARCHAR(50) NOT NULL UNIQUE,
    category_id UUID REFERENCES core.dq_categories(id),
    topic_number INT,
    measure_number INT,
    version INT DEFAULT 1,
    name VARCHAR(500) NOT NULL,
    description TEXT,
    file_type_id UUID REFERENCES core.file_types(id),
    oba_category_id UUID REFERENCES core.oba_categories(id),
    claim_category VARCHAR(100),
    severity VARCHAR(20) DEFAULT 'Medium',
    tpi_indicator VARCHAR(50),
    threshold_min DECIMAL(5,2) DEFAULT 0,
    threshold_max DECIMAL(5,2) DEFAULT 100,
    is_active BOOLEAN DEFAULT TRUE,
    cms_last_updated DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_dq_rules_file_type ON core.dq_rules(file_type_id);
CREATE INDEX idx_dq_rules_severity ON core.dq_rules(severity);
CREATE INDEX idx_dq_rules_active ON core.dq_rules(is_active);
CREATE INDEX idx_dq_rules_category ON core.dq_rules(category_id);

CREATE TABLE core.dq_rule_specifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID NOT NULL REFERENCES core.dq_rules(id) ON DELETE CASCADE,
    step_number INT NOT NULL,
    description TEXT NOT NULL,
    instructions TEXT,
    display_order INT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_rule_specs_rule ON core.dq_rule_specifications(rule_id);

CREATE TABLE core.validation_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stage_id UUID NOT NULL REFERENCES core.validation_stages(id),
    rule_code VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    file_type_id UUID REFERENCES core.file_types(id),
    expected_pattern TEXT,
    severity VARCHAR(20) DEFAULT 'High',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_validation_rules_stage ON core.validation_rules(stage_id);

-- -----------------------------------------------------
-- SUBMISSIONS (TICKETS)
-- -----------------------------------------------------

CREATE TABLE core.submission_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_key VARCHAR(100) NOT NULL UNIQUE,
    state_code VARCHAR(2) NOT NULL,
    period_year INT NOT NULL,
    period_month INT NOT NULL,
    environment CHAR(1) NOT NULL DEFAULT 'T' CHECK (environment IN ('P', 'T')),
    expected_next_sequence INT DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(state_code, period_year, period_month, environment)
);

CREATE INDEX idx_submission_groups_state ON core.submission_groups(state_code);
CREATE INDEX idx_submission_groups_env ON core.submission_groups(environment);
COMMENT ON COLUMN core.submission_groups.environment IS 'P = Production, T = Test';

CREATE TABLE core.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number VARCHAR(50) NOT NULL UNIQUE,
    job_definition_id UUID REFERENCES core.job_definitions(id),
    submission_group_id UUID REFERENCES core.submission_groups(id),

    -- Submission specs
    state_code VARCHAR(2) NOT NULL,
    reporting_period_from DATE NOT NULL,
    reporting_period_to DATE,  -- NULL means same as from period (single month)
    period_display VARCHAR(50),
    environment CHAR(1) NOT NULL DEFAULT 'T' CHECK (environment IN ('P', 'T')),
    submission_type VARCHAR(50) DEFAULT 'full',
    sequence_number INT DEFAULT 1,

    -- Status
    status VARCHAR(50) NOT NULL DEFAULT 'draft',

    -- Counts
    expected_file_count INT,
    actual_file_count INT DEFAULT 0,
    total_records BIGINT DEFAULT 0,
    quality_score DECIMAL(5,2),

    -- Measure counts
    total_measures INT DEFAULT 0,
    passed_measures INT DEFAULT 0,
    flagged_measures INT DEFAULT 0,
    failed_measures INT DEFAULT 0,

    -- Timestamps
    submitted_at TIMESTAMPTZ,
    validation_started_at TIMESTAMPTZ,
    validation_completed_at TIMESTAMPTZ,
    dq_started_at TIMESTAMPTZ,
    dq_completed_at TIMESTAMPTZ,

    -- User/notes
    submitted_by UUID REFERENCES core.users(id),
    notes TEXT,

    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_tickets_status ON core.tickets(status);
CREATE INDEX idx_tickets_state ON core.tickets(state_code);
CREATE INDEX idx_tickets_period_from ON core.tickets(reporting_period_from);
CREATE INDEX idx_tickets_period_to ON core.tickets(reporting_period_to);
CREATE INDEX idx_tickets_env ON core.tickets(environment);
CREATE INDEX idx_tickets_submitted_at ON core.tickets(submitted_at);
CREATE INDEX idx_tickets_group ON core.tickets(submission_group_id);
CREATE INDEX idx_tickets_submitted_by ON core.tickets(submitted_by);
COMMENT ON COLUMN core.tickets.environment IS 'P = Production, T = Test';

-- -----------------------------------------------------
-- FILES
-- -----------------------------------------------------

CREATE TABLE core.files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES core.tickets(id) ON DELETE CASCADE,
    file_type_id UUID NOT NULL REFERENCES core.file_types(id),

    -- File identification
    original_filename VARCHAR(500) NOT NULL,
    tmsis_filename VARCHAR(500),

    -- Blob storage
    blob_uri TEXT NOT NULL,
    blob_container VARCHAR(255),
    blob_path VARCHAR(500),
    storage_provider VARCHAR(50) DEFAULT 'azure',

    -- Metadata
    file_size BIGINT NOT NULL,
    checksum_md5 VARCHAR(32),
    checksum_sha256 VARCHAR(64),
    etag VARCHAR(255),
    content_type VARCHAR(100),

    -- Processing
    status VARCHAR(50) DEFAULT 'uploaded',
    record_count BIGINT,

    -- Header content (first line of file for validation)
    header_content TEXT,

    -- Errors
    errors_critical INT DEFAULT 0,
    errors_high INT DEFAULT 0,
    errors_medium INT DEFAULT 0,
    errors_low INT DEFAULT 0,

    -- Upload method
    upload_method VARCHAR(50) DEFAULT 'direct',

    -- Timestamps
    uploaded_at TIMESTAMPTZ DEFAULT NOW(),
    validation_started_at TIMESTAMPTZ,
    validation_completed_at TIMESTAMPTZ,
    processing_started_at TIMESTAMPTZ,
    processing_completed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_files_ticket ON core.files(ticket_id);
CREATE INDEX idx_files_status ON core.files(status);
CREATE INDEX idx_files_type ON core.files(file_type_id);

-- -----------------------------------------------------
-- JOB RUNS & EXECUTION
-- -----------------------------------------------------

CREATE TABLE core.job_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES core.tickets(id),
    run_number INT DEFAULT 1,
    status VARCHAR(50) DEFAULT 'pending',
    staging_schema VARCHAR(100),
    started_at TIMESTAMPTZ,
    staging_completed_at TIMESTAMPTZ,
    dq_completed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    total_records_loaded BIGINT DEFAULT 0,
    total_errors INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_job_runs_ticket ON core.job_runs(ticket_id);
CREATE INDEX idx_job_runs_status ON core.job_runs(status);

CREATE TABLE core.staging_load_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_run_id UUID NOT NULL REFERENCES core.job_runs(id) ON DELETE CASCADE,
    file_id UUID REFERENCES core.files(id),
    target_table VARCHAR(255) NOT NULL,
    target_schema VARCHAR(100),
    status VARCHAR(50) DEFAULT 'pending',
    records_attempted BIGINT DEFAULT 0,
    records_loaded BIGINT DEFAULT 0,
    records_rejected BIGINT DEFAULT 0,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    duration_ms INT,
    error_message TEXT,
    error_details JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_staging_batches_run ON core.staging_load_batches(job_run_id);

-- -----------------------------------------------------
-- VALIDATION RESULTS
-- -----------------------------------------------------

CREATE TABLE core.validation_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_id UUID NOT NULL REFERENCES core.files(id) ON DELETE CASCADE,
    stage_id UUID NOT NULL REFERENCES core.validation_stages(id),
    status VARCHAR(50) NOT NULL,
    checks_total INT DEFAULT 0,
    checks_passed INT DEFAULT 0,
    checks_failed INT DEFAULT 0,
    checks_warning INT DEFAULT 0,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    duration_ms INT,
    metrics_json JSONB,
    error_messages TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_validation_results_file ON core.validation_results(file_id);
CREATE INDEX idx_validation_results_stage ON core.validation_results(stage_id);

CREATE TABLE core.validation_check_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    validation_result_id UUID NOT NULL REFERENCES core.validation_results(id) ON DELETE CASCADE,
    rule_id UUID NOT NULL REFERENCES core.validation_rules(id),
    status VARCHAR(50) NOT NULL,
    expected_value TEXT,
    actual_value TEXT,
    message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_check_results_validation ON core.validation_check_results(validation_result_id);

-- -----------------------------------------------------
-- DQ MEASURE RESULTS
-- -----------------------------------------------------

CREATE TABLE core.dq_measure_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_run_id UUID NOT NULL REFERENCES core.job_runs(id) ON DELETE CASCADE,
    rule_id UUID NOT NULL REFERENCES core.dq_rules(id),
    file_id UUID REFERENCES core.files(id),
    numerator BIGINT NOT NULL DEFAULT 0,
    denominator BIGINT NOT NULL DEFAULT 0,
    measure_value DECIMAL(10,4),
    threshold_min_applied DECIMAL(5,2),
    threshold_max_applied DECIMAL(5,2),
    status VARCHAR(50) NOT NULL,
    errant_count BIGINT DEFAULT 0,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    duration_ms INT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_measure_results_run ON core.dq_measure_results(job_run_id);
CREATE INDEX idx_measure_results_rule ON core.dq_measure_results(rule_id);
CREATE INDEX idx_measure_results_status ON core.dq_measure_results(status);

CREATE TABLE core.dq_measure_step_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    measure_result_id UUID NOT NULL REFERENCES core.dq_measure_results(id) ON DELETE CASCADE,
    specification_id UUID NOT NULL REFERENCES core.dq_rule_specifications(id),
    record_count BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_step_results_measure ON core.dq_measure_step_results(measure_result_id);

CREATE TABLE core.errant_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    measure_result_id UUID NOT NULL REFERENCES core.dq_measure_results(id) ON DELETE CASCADE,
    record_key VARCHAR(500) NOT NULL,
    file_id UUID REFERENCES core.files(id),
    failed_field VARCHAR(255),
    failed_value TEXT,
    failure_reason TEXT,
    context_fields JSONB,
    sample_order INT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_errant_records_result ON core.errant_records(measure_result_id);
CREATE INDEX idx_errant_records_file ON core.errant_records(file_id);

-- -----------------------------------------------------
-- ALERTS & NOTIFICATIONS
-- -----------------------------------------------------

CREATE TABLE core.alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES core.tickets(id),
    file_id UUID REFERENCES core.files(id),
    job_run_id UUID REFERENCES core.job_runs(id),
    alert_type VARCHAR(100) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    title VARCHAR(500) NOT NULL,
    message TEXT,
    details JSONB,
    expected_sequence INT,
    actual_sequence INT,
    resubmission_guidance TEXT,
    status VARCHAR(50) DEFAULT 'open',
    acknowledged_by UUID REFERENCES core.users(id),
    acknowledged_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES core.users(id),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_alerts_ticket ON core.alerts(ticket_id);
CREATE INDEX idx_alerts_status ON core.alerts(status);
CREATE INDEX idx_alerts_severity ON core.alerts(severity);
CREATE INDEX idx_alerts_created ON core.alerts(created_at);

CREATE TABLE core.notification_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_type VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    configuration JSONB NOT NULL,
    is_enabled BOOLEAN DEFAULT TRUE,
    created_by UUID REFERENCES core.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE core.user_notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES core.users(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES core.notification_channels(id),
    on_critical BOOLEAN DEFAULT TRUE,
    on_high BOOLEAN DEFAULT TRUE,
    on_completed BOOLEAN DEFAULT FALSE,
    on_failed BOOLEAN DEFAULT TRUE,
    contact_info VARCHAR(500),
    is_enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, channel_id)
);

CREATE TABLE core.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_id UUID REFERENCES core.alerts(id),
    channel_id UUID NOT NULL REFERENCES core.notification_channels(id),
    recipient_user_id UUID REFERENCES core.users(id),
    recipient_address VARCHAR(500),
    subject VARCHAR(500),
    body TEXT,
    body_html TEXT,
    status VARCHAR(50) DEFAULT 'pending',
    attempt_count INT DEFAULT 0,
    max_attempts INT DEFAULT 3,
    next_retry_at TIMESTAMPTZ,
    provider_message_id VARCHAR(255),
    provider_response JSONB,
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    failed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_status ON core.notifications(status);
CREATE INDEX idx_notifications_alert ON core.notifications(alert_id);
CREATE INDEX idx_notifications_created ON core.notifications(created_at);
