-- =====================================================
-- TORCH: T-MSIS Outcome Review & Compliance Hub
-- 03 - Config Schema Tables (Page Visibility & RBAC)
-- =====================================================

SET search_path TO config, core, public;

-- -----------------------------------------------------
-- DROP EXISTING TABLES (reverse dependency order)
-- -----------------------------------------------------

DROP TABLE IF EXISTS config.role_data_scopes CASCADE;
DROP TABLE IF EXISTS config.role_component_visibility CASCADE;
DROP TABLE IF EXISTS config.role_action_access CASCADE;
DROP TABLE IF EXISTS config.role_tab_access CASCADE;
DROP TABLE IF EXISTS config.role_page_access CASCADE;
DROP TABLE IF EXISTS config.ui_components CASCADE;
DROP TABLE IF EXISTS config.ui_actions CASCADE;
DROP TABLE IF EXISTS config.page_tabs CASCADE;
DROP TABLE IF EXISTS config.pages CASCADE;
DROP TABLE IF EXISTS config.app_modules CASCADE;
DROP TABLE IF EXISTS config.entra_app_roles CASCADE;
DROP TABLE IF EXISTS config.entra_tenant_config CASCADE;
DROP TABLE IF EXISTS config.validation_templates CASCADE;
DROP TABLE IF EXISTS config.email_templates CASCADE;
DROP TABLE IF EXISTS config.scheduled_jobs CASCADE;
DROP TABLE IF EXISTS config.feature_flags CASCADE;
DROP TABLE IF EXISTS config.cms_threshold_updates CASCADE;
DROP TABLE IF EXISTS config.threshold_defaults CASCADE;
DROP TABLE IF EXISTS config.system_settings CASCADE;

-- -----------------------------------------------------
-- SYSTEM SETTINGS
-- -----------------------------------------------------

CREATE TABLE config.system_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    setting_key VARCHAR(255) NOT NULL UNIQUE,
    setting_value TEXT,
    value_type VARCHAR(50) DEFAULT 'string',
    category VARCHAR(100),
    description TEXT,
    is_encrypted BOOLEAN DEFAULT FALSE,
    updated_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE config.threshold_defaults (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    severity VARCHAR(20) NOT NULL UNIQUE,
    default_min DECIMAL(5,2) DEFAULT 0,
    default_max DECIMAL(5,2) NOT NULL,
    description TEXT,
    updated_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE config.cms_threshold_updates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID NOT NULL,
    old_threshold_min DECIMAL(5,2),
    old_threshold_max DECIMAL(5,2),
    new_threshold_min DECIMAL(5,2),
    new_threshold_max DECIMAL(5,2),
    effective_date DATE NOT NULL,
    cms_reference VARCHAR(255),
    notes TEXT,
    applied_at TIMESTAMPTZ,
    applied_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_cms_threshold_rule ON config.cms_threshold_updates(rule_id);

CREATE TABLE config.feature_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flag_key VARCHAR(100) NOT NULL UNIQUE,
    is_enabled BOOLEAN DEFAULT FALSE,
    description TEXT,
    rollout_percentage INT DEFAULT 100,
    allowed_users UUID[],
    expires_at TIMESTAMPTZ,
    updated_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE config.scheduled_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_name VARCHAR(255) NOT NULL UNIQUE,
    job_type VARCHAR(100) NOT NULL,
    cron_expression VARCHAR(100),
    is_enabled BOOLEAN DEFAULT TRUE,
    configuration JSONB,
    last_run_at TIMESTAMPTZ,
    next_run_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE config.email_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_key VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    subject_template TEXT NOT NULL,
    body_template TEXT NOT NULL,
    body_html_template TEXT,
    variables JSONB,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE config.validation_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    file_type_id UUID,
    validation_config JSONB NOT NULL,
    is_default BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- -----------------------------------------------------
-- ENTRA ID CONFIGURATION
-- -----------------------------------------------------

CREATE TABLE config.entra_tenant_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL UNIQUE,
    tenant_name VARCHAR(255) NOT NULL,
    authority_url VARCHAR(500) NOT NULL,
    client_id VARCHAR(255) NOT NULL,
    token_issuer VARCHAR(500),
    jwks_uri VARCHAR(500),
    default_scopes TEXT[],
    auto_provision_users BOOLEAN DEFAULT TRUE,
    auto_sync_groups BOOLEAN DEFAULT TRUE,
    sync_interval_minutes INT DEFAULT 60,
    last_sync_at TIMESTAMPTZ,
    default_role_id UUID REFERENCES core.roles(id),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE config.entra_app_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entra_role_id UUID NOT NULL UNIQUE,
    tenant_id UUID NOT NULL REFERENCES config.entra_tenant_config(tenant_id),
    display_name VARCHAR(255) NOT NULL,
    description TEXT,
    value VARCHAR(255) NOT NULL,
    mapped_role_id UUID REFERENCES core.roles(id),
    is_enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_entra_app_roles_tenant ON config.entra_app_roles(tenant_id);

-- -----------------------------------------------------
-- APPLICATION NAVIGATION & PAGES
-- -----------------------------------------------------

CREATE TABLE config.app_modules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    icon VARCHAR(100),
    route_path VARCHAR(255) NOT NULL,
    display_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    requires_auth BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE config.pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_id UUID NOT NULL REFERENCES config.app_modules(id) ON DELETE CASCADE,
    code VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    route_path VARCHAR(255) NOT NULL,
    route_params JSONB,
    parent_page_id UUID REFERENCES config.pages(id),
    display_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_pages_module ON config.pages(module_id);
CREATE INDEX idx_pages_parent ON config.pages(parent_page_id);

CREATE TABLE config.page_tabs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id UUID NOT NULL REFERENCES config.pages(id) ON DELETE CASCADE,
    code VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    display_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(page_id, code)
);

CREATE INDEX idx_page_tabs_page ON config.page_tabs(page_id);

CREATE TABLE config.ui_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    action_type VARCHAR(50) NOT NULL,
    page_id UUID REFERENCES config.pages(id),
    tab_id UUID REFERENCES config.page_tabs(id),
    icon VARCHAR(100),
    button_variant VARCHAR(50),
    confirmation_required BOOLEAN DEFAULT FALSE,
    confirmation_message TEXT,
    action_group VARCHAR(100),
    display_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ui_actions_page ON config.ui_actions(page_id);
CREATE INDEX idx_ui_actions_tab ON config.ui_actions(tab_id);

CREATE TABLE config.ui_components (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    component_type VARCHAR(50) NOT NULL,
    page_id UUID REFERENCES config.pages(id),
    tab_id UUID REFERENCES config.page_tabs(id),
    parent_component_id UUID REFERENCES config.ui_components(id),
    display_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ui_components_page ON config.ui_components(page_id);

-- -----------------------------------------------------
-- ROLE-BASED ACCESS CONTROL
-- -----------------------------------------------------

CREATE TABLE config.role_page_access (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES core.roles(id) ON DELETE CASCADE,
    page_id UUID NOT NULL REFERENCES config.pages(id) ON DELETE CASCADE,
    can_view BOOLEAN DEFAULT FALSE,
    can_create BOOLEAN DEFAULT FALSE,
    can_edit BOOLEAN DEFAULT FALSE,
    can_delete BOOLEAN DEFAULT FALSE,
    can_export BOOLEAN DEFAULT FALSE,
    access_conditions JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(role_id, page_id)
);

CREATE INDEX idx_role_page_access_role ON config.role_page_access(role_id);
CREATE INDEX idx_role_page_access_page ON config.role_page_access(page_id);

CREATE TABLE config.role_tab_access (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES core.roles(id) ON DELETE CASCADE,
    tab_id UUID NOT NULL REFERENCES config.page_tabs(id) ON DELETE CASCADE,
    can_view BOOLEAN DEFAULT FALSE,
    can_edit BOOLEAN DEFAULT FALSE,
    access_conditions JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(role_id, tab_id)
);

CREATE INDEX idx_role_tab_access_role ON config.role_tab_access(role_id);

CREATE TABLE config.role_action_access (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES core.roles(id) ON DELETE CASCADE,
    action_id UUID NOT NULL REFERENCES config.ui_actions(id) ON DELETE CASCADE,
    can_execute BOOLEAN DEFAULT FALSE,
    rate_limit_per_hour INT,
    rate_limit_per_day INT,
    access_conditions JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(role_id, action_id)
);

CREATE INDEX idx_role_action_access_role ON config.role_action_access(role_id);

CREATE TABLE config.role_component_visibility (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES core.roles(id) ON DELETE CASCADE,
    component_id UUID NOT NULL REFERENCES config.ui_components(id) ON DELETE CASCADE,
    is_visible BOOLEAN DEFAULT TRUE,
    is_readonly BOOLEAN DEFAULT FALSE,
    visibility_conditions JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(role_id, component_id)
);

CREATE INDEX idx_role_component_visibility_role ON config.role_component_visibility(role_id);

CREATE TABLE config.role_data_scopes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES core.roles(id) ON DELETE CASCADE,
    entity_type VARCHAR(100) NOT NULL,
    scope_type VARCHAR(50) NOT NULL,
    scope_filter JSONB,
    allowed_states VARCHAR(2)[],
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(role_id, entity_type)
);

CREATE INDEX idx_role_data_scopes_role ON config.role_data_scopes(role_id);
