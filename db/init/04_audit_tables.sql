-- =====================================================
-- TORCH: T-MSIS Outcome Review & Compliance Hub
-- 04 - Audit Schema Tables
-- =====================================================

SET search_path TO audit, core, public;

-- -----------------------------------------------------
-- DROP EXISTING TABLES (reverse dependency order)
-- -----------------------------------------------------

DROP TABLE IF EXISTS audit.entra_sync_log CASCADE;
DROP TABLE IF EXISTS audit.token_audit_log CASCADE;
DROP TABLE IF EXISTS audit.action_execution_log CASCADE;
DROP TABLE IF EXISTS audit.page_access_log CASCADE;
DROP TABLE IF EXISTS audit.notification_audit_log CASCADE;
DROP TABLE IF EXISTS audit.file_access_log CASCADE;
DROP TABLE IF EXISTS audit.api_access_log CASCADE;
DROP TABLE IF EXISTS audit.data_change_log CASCADE;
DROP TABLE IF EXISTS audit.audit_log CASCADE;
DROP TABLE IF EXISTS audit.security_audit_log CASCADE;
DROP TABLE IF EXISTS audit.login_audit_log CASCADE;

-- -----------------------------------------------------
-- LOGIN AUDIT
-- -----------------------------------------------------

CREATE TABLE audit.login_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    email VARCHAR(255) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    auth_provider VARCHAR(50),
    ip_address INET,
    user_agent TEXT,
    failure_reason VARCHAR(255),
    session_id VARCHAR(255),

    -- Entra ID specific
    entra_correlation_id UUID,
    entra_request_id VARCHAR(255),
    entra_error_codes TEXT[],
    mfa_completed BOOLEAN,
    conditional_access_status VARCHAR(50),
    risk_level VARCHAR(50),
    location_city VARCHAR(255),
    location_country VARCHAR(100),

    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_login_audit_user ON audit.login_audit_log(user_id);
CREATE INDEX idx_login_audit_created ON audit.login_audit_log(created_at);
CREATE INDEX idx_login_audit_event ON audit.login_audit_log(event_type);
CREATE INDEX idx_login_audit_email ON audit.login_audit_log(email);

-- -----------------------------------------------------
-- SECURITY AUDIT
-- -----------------------------------------------------

CREATE TABLE audit.security_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    action VARCHAR(100) NOT NULL,
    target_type VARCHAR(50),
    target_id UUID,
    details JSONB,
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_security_audit_user ON audit.security_audit_log(user_id);
CREATE INDEX idx_security_audit_created ON audit.security_audit_log(created_at);
CREATE INDEX idx_security_audit_action ON audit.security_audit_log(action);

-- -----------------------------------------------------
-- GENERAL AUDIT LOG
-- -----------------------------------------------------

CREATE TABLE audit.audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    user_email VARCHAR(255),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50),
    entity_id UUID,
    old_values JSONB,
    new_values JSONB,
    changes JSONB,
    details TEXT,
    ip_address INET,
    user_agent TEXT,
    request_id VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_log_user ON audit.audit_log(user_id);
CREATE INDEX idx_audit_log_entity ON audit.audit_log(entity_type, entity_id);
CREATE INDEX idx_audit_log_created ON audit.audit_log(created_at);
CREATE INDEX idx_audit_log_action ON audit.audit_log(action);

-- -----------------------------------------------------
-- DATA CHANGE LOG (CDC)
-- -----------------------------------------------------

CREATE TABLE audit.data_change_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    schema_name VARCHAR(100) NOT NULL,
    table_name VARCHAR(100) NOT NULL,
    record_id UUID NOT NULL,
    operation VARCHAR(20) NOT NULL,
    old_data JSONB,
    new_data JSONB,
    changed_by UUID,
    changed_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_data_change_table ON audit.data_change_log(schema_name, table_name);
CREATE INDEX idx_data_change_record ON audit.data_change_log(record_id);
CREATE INDEX idx_data_change_time ON audit.data_change_log(changed_at);

-- -----------------------------------------------------
-- API ACCESS LOG
-- -----------------------------------------------------

CREATE TABLE audit.api_access_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    endpoint VARCHAR(500) NOT NULL,
    method VARCHAR(10) NOT NULL,
    request_body JSONB,
    response_status INT,
    response_time_ms INT,
    ip_address INET,
    user_agent TEXT,
    request_id VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_api_access_user ON audit.api_access_log(user_id);
CREATE INDEX idx_api_access_endpoint ON audit.api_access_log(endpoint);
CREATE INDEX idx_api_access_created ON audit.api_access_log(created_at);

-- -----------------------------------------------------
-- FILE ACCESS LOG
-- -----------------------------------------------------

CREATE TABLE audit.file_access_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    file_id UUID NOT NULL,
    action VARCHAR(50) NOT NULL,
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_file_access_file ON audit.file_access_log(file_id);
CREATE INDEX idx_file_access_user ON audit.file_access_log(user_id);

-- -----------------------------------------------------
-- NOTIFICATION AUDIT LOG
-- -----------------------------------------------------

CREATE TABLE audit.notification_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    provider_response JSONB,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notification_audit ON audit.notification_audit_log(notification_id);

-- -----------------------------------------------------
-- PAGE ACCESS LOG
-- -----------------------------------------------------

CREATE TABLE audit.page_access_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    session_id UUID,
    page_code VARCHAR(100) NOT NULL,
    tab_code VARCHAR(100),
    route_path VARCHAR(500),
    route_params JSONB,
    query_params JSONB,
    referrer_page VARCHAR(100),
    access_granted BOOLEAN NOT NULL,
    denial_reason VARCHAR(255),
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_page_access_log_user ON audit.page_access_log(user_id);
CREATE INDEX idx_page_access_log_page ON audit.page_access_log(page_code);
CREATE INDEX idx_page_access_log_created ON audit.page_access_log(created_at);
CREATE INDEX idx_page_access_log_denied ON audit.page_access_log(access_granted) WHERE access_granted = FALSE;

-- -----------------------------------------------------
-- ACTION EXECUTION LOG
-- -----------------------------------------------------

CREATE TABLE audit.action_execution_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    session_id UUID,
    action_code VARCHAR(100) NOT NULL,
    page_code VARCHAR(100),
    execution_granted BOOLEAN NOT NULL,
    denial_reason VARCHAR(255),
    target_entity_type VARCHAR(100),
    target_entity_id UUID,
    request_payload JSONB,
    response_status VARCHAR(50),
    response_message TEXT,
    execution_time_ms INT,
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_action_execution_user ON audit.action_execution_log(user_id);
CREATE INDEX idx_action_execution_action ON audit.action_execution_log(action_code);
CREATE INDEX idx_action_execution_created ON audit.action_execution_log(created_at);

-- -----------------------------------------------------
-- TOKEN AUDIT LOG
-- -----------------------------------------------------

CREATE TABLE audit.token_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    session_id UUID,
    event_type VARCHAR(50) NOT NULL,
    token_type VARCHAR(50),
    entra_correlation_id UUID,
    details JSONB,
    error_message TEXT,
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_token_audit_user ON audit.token_audit_log(user_id);
CREATE INDEX idx_token_audit_session ON audit.token_audit_log(session_id);
CREATE INDEX idx_token_audit_type ON audit.token_audit_log(event_type);

-- -----------------------------------------------------
-- ENTRA SYNC LOG
-- -----------------------------------------------------

CREATE TABLE audit.entra_sync_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sync_type VARCHAR(50) NOT NULL,
    tenant_id UUID,
    status VARCHAR(50) NOT NULL,
    records_processed INT DEFAULT 0,
    records_created INT DEFAULT 0,
    records_updated INT DEFAULT 0,
    records_deleted INT DEFAULT 0,
    records_failed INT DEFAULT 0,
    error_message TEXT,
    error_details JSONB,
    started_at TIMESTAMPTZ NOT NULL,
    completed_at TIMESTAMPTZ,
    duration_ms INT,
    triggered_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_entra_sync_type ON audit.entra_sync_log(sync_type);
CREATE INDEX idx_entra_sync_status ON audit.entra_sync_log(status);
CREATE INDEX idx_entra_sync_created ON audit.entra_sync_log(created_at);
