-- =====================================================
-- TORCH: T-MSIS Outcome Review & Compliance Hub
-- 06 - Views and Functions
-- =====================================================

SET search_path TO core, config, public;

-- =====================================================
-- VIEWS
-- =====================================================

-- -----------------------------------------------------
-- User Effective Roles (considering Entra groups)
-- -----------------------------------------------------

CREATE OR REPLACE VIEW core.v_user_effective_roles AS
SELECT
    u.id AS user_id,
    u.email,
    u.full_name,
    u.auth_provider,
    u.is_active,
    COALESCE(
        u.role_id,
        (
            SELECT egrm.role_id
            FROM core.user_entra_groups ueg
            JOIN core.entra_group_role_mappings egrm ON ueg.entra_group_id = egrm.entra_group_id
            WHERE ueg.user_id = u.id AND egrm.is_active = TRUE
            ORDER BY egrm.priority DESC
            LIMIT 1
        )
    ) AS effective_role_id,
    r.name AS role_name,
    r.is_super_user
FROM core.users u
LEFT JOIN core.roles r ON r.id = COALESCE(
    u.role_id,
    (
        SELECT egrm.role_id
        FROM core.user_entra_groups ueg
        JOIN core.entra_group_role_mappings egrm ON ueg.entra_group_id = egrm.entra_group_id
        WHERE ueg.user_id = u.id AND egrm.is_active = TRUE
        ORDER BY egrm.priority DESC
        LIMIT 1
    )
);

-- -----------------------------------------------------
-- Role Accessible Pages
-- -----------------------------------------------------

CREATE OR REPLACE VIEW config.v_role_accessible_pages AS
SELECT
    rpa.role_id,
    r.name AS role_name,
    am.id AS module_id,
    am.code AS module_code,
    am.name AS module_name,
    am.route_path AS module_route,
    am.icon AS module_icon,
    am.display_order AS module_order,
    p.id AS page_id,
    p.code AS page_code,
    p.name AS page_name,
    p.route_path AS page_route,
    p.display_order AS page_order,
    p.is_default AS page_is_default,
    rpa.can_view,
    rpa.can_create,
    rpa.can_edit,
    rpa.can_delete,
    rpa.can_export,
    rpa.access_conditions
FROM config.role_page_access rpa
JOIN core.roles r ON r.id = rpa.role_id
JOIN config.pages p ON p.id = rpa.page_id
JOIN config.app_modules am ON am.id = p.module_id
WHERE p.is_active = TRUE
  AND am.is_active = TRUE
ORDER BY am.display_order, p.display_order;

-- -----------------------------------------------------
-- Role Accessible Tabs
-- -----------------------------------------------------

CREATE OR REPLACE VIEW config.v_role_accessible_tabs AS
SELECT
    rta.role_id,
    r.name AS role_name,
    p.code AS page_code,
    pt.id AS tab_id,
    pt.code AS tab_code,
    pt.name AS tab_name,
    pt.display_order,
    pt.is_default AS tab_is_default,
    rta.can_view,
    rta.can_edit,
    rta.access_conditions
FROM config.role_tab_access rta
JOIN core.roles r ON r.id = rta.role_id
JOIN config.page_tabs pt ON pt.id = rta.tab_id
JOIN config.pages p ON p.id = pt.page_id
WHERE pt.is_active = TRUE
ORDER BY pt.display_order;

-- -----------------------------------------------------
-- Role Executable Actions
-- -----------------------------------------------------

CREATE OR REPLACE VIEW config.v_role_executable_actions AS
SELECT
    raa.role_id,
    r.name AS role_name,
    p.code AS page_code,
    pt.code AS tab_code,
    ua.id AS action_id,
    ua.code AS action_code,
    ua.name AS action_name,
    ua.action_type,
    ua.icon,
    ua.button_variant,
    ua.confirmation_required,
    ua.action_group,
    raa.can_execute,
    raa.rate_limit_per_hour,
    raa.rate_limit_per_day,
    raa.access_conditions
FROM config.role_action_access raa
JOIN core.roles r ON r.id = raa.role_id
JOIN config.ui_actions ua ON ua.id = raa.action_id
LEFT JOIN config.pages p ON p.id = ua.page_id
LEFT JOIN config.page_tabs pt ON pt.id = ua.tab_id
WHERE ua.is_active = TRUE;

-- -----------------------------------------------------
-- Submissions with User Info
-- -----------------------------------------------------

CREATE OR REPLACE VIEW core.v_submissions AS
SELECT
    t.id,
    t.ticket_number,
    t.state_code,
    t.reporting_period_from,
    t.reporting_period_to,
    t.period_display,
    t.environment,
    CASE t.environment WHEN 'P' THEN 'Production' WHEN 'T' THEN 'Test' END AS environment_display,
    t.submission_type,
    t.sequence_number,
    t.status,
    t.expected_file_count,
    t.actual_file_count,
    t.total_records,
    t.quality_score,
    t.total_measures,
    t.passed_measures,
    t.flagged_measures,
    t.failed_measures,
    t.submitted_at,
    t.validation_started_at,
    t.validation_completed_at,
    t.dq_started_at,
    t.dq_completed_at,
    t.notes,
    t.created_at,
    t.updated_at,
    u.id AS submitted_by_id,
    u.full_name AS submitted_by_name,
    u.email AS submitted_by_email,
    sg.environment AS group_environment,
    sg.expected_next_sequence
FROM core.tickets t
LEFT JOIN core.users u ON u.id = t.submitted_by
LEFT JOIN core.submission_groups sg ON sg.id = t.submission_group_id;

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- -----------------------------------------------------
-- Check if user can access a page
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION core.can_user_access_page(
    p_user_id UUID,
    p_page_code VARCHAR(100)
) RETURNS BOOLEAN AS $$
DECLARE
    v_role_id UUID;
    v_can_view BOOLEAN;
    v_is_super_user BOOLEAN;
BEGIN
    -- Get user's effective role
    SELECT effective_role_id, is_super_user
    INTO v_role_id, v_is_super_user
    FROM core.v_user_effective_roles
    WHERE user_id = p_user_id;

    -- Super users can access everything
    IF v_is_super_user THEN
        RETURN TRUE;
    END IF;

    -- Check page access
    SELECT rpa.can_view INTO v_can_view
    FROM config.role_page_access rpa
    JOIN config.pages p ON p.id = rpa.page_id
    WHERE rpa.role_id = v_role_id
      AND p.code = p_page_code
      AND p.is_active = TRUE;

    RETURN COALESCE(v_can_view, FALSE);
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------
-- Check if user can execute an action
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION core.can_user_execute_action(
    p_user_id UUID,
    p_action_code VARCHAR(100)
) RETURNS BOOLEAN AS $$
DECLARE
    v_role_id UUID;
    v_can_execute BOOLEAN;
    v_is_super_user BOOLEAN;
BEGIN
    -- Get user's effective role
    SELECT effective_role_id, is_super_user
    INTO v_role_id, v_is_super_user
    FROM core.v_user_effective_roles
    WHERE user_id = p_user_id;

    -- Super users can execute everything
    IF v_is_super_user THEN
        RETURN TRUE;
    END IF;

    -- Check action access
    SELECT raa.can_execute INTO v_can_execute
    FROM config.role_action_access raa
    JOIN config.ui_actions ua ON ua.id = raa.action_id
    WHERE raa.role_id = v_role_id
      AND ua.code = p_action_code
      AND ua.is_active = TRUE;

    RETURN COALESCE(v_can_execute, FALSE);
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------
-- Get user's navigation menu
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION core.get_user_navigation(p_user_id UUID)
RETURNS TABLE (
    module_code VARCHAR(50),
    module_name VARCHAR(255),
    module_route VARCHAR(255),
    module_icon VARCHAR(100),
    module_order INT,
    pages JSONB
) AS $$
DECLARE
    v_role_id UUID;
    v_is_super_user BOOLEAN;
BEGIN
    -- Get user's effective role
    SELECT effective_role_id, is_super_user
    INTO v_role_id, v_is_super_user
    FROM core.v_user_effective_roles
    WHERE user_id = p_user_id;

    RETURN QUERY
    SELECT
        am.code::VARCHAR(50),
        am.name::VARCHAR(255),
        am.route_path::VARCHAR(255),
        am.icon::VARCHAR(100),
        am.display_order,
        COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'code', p.code,
                    'name', p.name,
                    'route', p.route_path,
                    'isDefault', p.is_default,
                    'canView', COALESCE(rpa.can_view, v_is_super_user),
                    'canCreate', COALESCE(rpa.can_create, v_is_super_user),
                    'canEdit', COALESCE(rpa.can_edit, v_is_super_user),
                    'canDelete', COALESCE(rpa.can_delete, v_is_super_user),
                    'canExport', COALESCE(rpa.can_export, v_is_super_user)
                ) ORDER BY p.display_order
            ) FILTER (WHERE p.id IS NOT NULL AND (v_is_super_user OR rpa.can_view = TRUE)),
            '[]'::jsonb
        ) AS pages
    FROM config.app_modules am
    LEFT JOIN config.pages p ON p.module_id = am.id AND p.is_active = TRUE
    LEFT JOIN config.role_page_access rpa ON rpa.page_id = p.id AND rpa.role_id = v_role_id
    WHERE am.is_active = TRUE
    GROUP BY am.id, am.code, am.name, am.route_path, am.icon, am.display_order
    HAVING COUNT(p.id) FILTER (WHERE v_is_super_user OR rpa.can_view = TRUE) > 0
    ORDER BY am.display_order;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------
-- Get user's page permissions
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION core.get_user_page_permissions(
    p_user_id UUID,
    p_page_code VARCHAR(100)
) RETURNS JSONB AS $$
DECLARE
    v_role_id UUID;
    v_is_super_user BOOLEAN;
    v_permissions JSONB;
BEGIN
    -- Get user's effective role
    SELECT effective_role_id, is_super_user
    INTO v_role_id, v_is_super_user
    FROM core.v_user_effective_roles
    WHERE user_id = p_user_id;

    -- Super user gets all permissions
    IF v_is_super_user THEN
        RETURN jsonb_build_object(
            'canView', TRUE,
            'canCreate', TRUE,
            'canEdit', TRUE,
            'canDelete', TRUE,
            'canExport', TRUE,
            'tabs', (
                SELECT jsonb_agg(jsonb_build_object(
                    'code', pt.code,
                    'name', pt.name,
                    'canView', TRUE,
                    'canEdit', TRUE
                ))
                FROM config.page_tabs pt
                JOIN config.pages p ON p.id = pt.page_id
                WHERE p.code = p_page_code AND pt.is_active = TRUE
            ),
            'actions', (
                SELECT jsonb_agg(jsonb_build_object(
                    'code', ua.code,
                    'name', ua.name,
                    'canExecute', TRUE
                ))
                FROM config.ui_actions ua
                JOIN config.pages p ON p.id = ua.page_id
                WHERE p.code = p_page_code AND ua.is_active = TRUE
            )
        );
    END IF;

    -- Get role-based permissions
    SELECT jsonb_build_object(
        'canView', COALESCE(rpa.can_view, FALSE),
        'canCreate', COALESCE(rpa.can_create, FALSE),
        'canEdit', COALESCE(rpa.can_edit, FALSE),
        'canDelete', COALESCE(rpa.can_delete, FALSE),
        'canExport', COALESCE(rpa.can_export, FALSE),
        'tabs', (
            SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'code', pt.code,
                'name', pt.name,
                'canView', COALESCE(rta.can_view, FALSE),
                'canEdit', COALESCE(rta.can_edit, FALSE)
            )), '[]'::jsonb)
            FROM config.page_tabs pt
            JOIN config.pages pg ON pg.id = pt.page_id
            LEFT JOIN config.role_tab_access rta ON rta.tab_id = pt.id AND rta.role_id = v_role_id
            WHERE pg.code = p_page_code AND pt.is_active = TRUE
        ),
        'actions', (
            SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'code', ua.code,
                'name', ua.name,
                'canExecute', COALESCE(raa.can_execute, FALSE)
            )), '[]'::jsonb)
            FROM config.ui_actions ua
            JOIN config.pages pg ON pg.id = ua.page_id
            LEFT JOIN config.role_action_access raa ON raa.action_id = ua.id AND raa.role_id = v_role_id
            WHERE pg.code = p_page_code AND ua.is_active = TRUE
        )
    ) INTO v_permissions
    FROM config.pages p
    LEFT JOIN config.role_page_access rpa ON rpa.page_id = p.id AND rpa.role_id = v_role_id
    WHERE p.code = p_page_code;

    RETURN COALESCE(v_permissions, '{}'::jsonb);
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------
-- Generate next ticket number
-- Single month format: {Env}_{State}_{YYYYMM}_{Seq}
-- Date range format: {Env}_{State}_{fromYYYYMM}_{toYYYYMM}_{Seq}
-- Examples: T_NC_202501_01, T_NC_202501_202503_01
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION core.generate_ticket_number(
    p_environment CHAR(1),
    p_state_code VARCHAR(2),
    p_from_year INT,
    p_from_month INT,
    p_to_year INT DEFAULT NULL,
    p_to_month INT DEFAULT NULL
)
RETURNS VARCHAR(50) AS $$
DECLARE
    v_seq INT;
    v_ticket_number VARCHAR(50);
    v_from_period VARCHAR(6);
    v_to_period VARCHAR(6);
    v_prefix VARCHAR(30);
    v_is_range BOOLEAN;
    v_seq_position INT;
BEGIN
    -- Format from period as YYYYMM
    v_from_period := p_from_year || LPAD(p_from_month::TEXT, 2, '0');

    -- Determine if this is a date range (to period provided and different from from period)
    v_is_range := p_to_year IS NOT NULL AND p_to_month IS NOT NULL
                  AND (p_to_year != p_from_year OR p_to_month != p_from_month);

    IF v_is_range THEN
        -- Date range format: {Env}_{State}_{fromYYYYMM}_{toYYYYMM}_
        v_to_period := p_to_year || LPAD(p_to_month::TEXT, 2, '0');
        v_prefix := p_environment || '_' || p_state_code || '_' || v_from_period || '_' || v_to_period || '_';
        v_seq_position := 5;  -- Sequence is in 5th position for range format
    ELSE
        -- Single month format: {Env}_{State}_{YYYYMM}_
        v_prefix := p_environment || '_' || p_state_code || '_' || v_from_period || '_';
        v_seq_position := 4;  -- Sequence is in 4th position for single month
    END IF;

    -- Get next sequence number for this environment/state/period combination
    SELECT COALESCE(MAX(
        CAST(SPLIT_PART(ticket_number, '_', v_seq_position) AS INT)
    ), 0) + 1
    INTO v_seq
    FROM core.tickets
    WHERE ticket_number LIKE v_prefix || '%';

    -- Build ticket number
    v_ticket_number := v_prefix || LPAD(v_seq::TEXT, 2, '0');

    RETURN v_ticket_number;
END;
$$ LANGUAGE plpgsql;

-- Keep old function for backward compatibility (generates legacy format)
CREATE OR REPLACE FUNCTION core.generate_ticket_number()
RETURNS VARCHAR(50) AS $$
DECLARE
    v_year INT;
    v_seq INT;
    v_ticket_number VARCHAR(50);
BEGIN
    v_year := EXTRACT(YEAR FROM NOW());

    -- Get next sequence number for this year
    SELECT COALESCE(MAX(
        CAST(SPLIT_PART(ticket_number, '-', 3) AS INT)
    ), 0) + 1
    INTO v_seq
    FROM core.tickets
    WHERE ticket_number LIKE 'SUB-' || v_year || '-%';

    v_ticket_number := 'SUB-' || v_year || '-' || LPAD(v_seq::TEXT, 3, '0');

    RETURN v_ticket_number;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------
-- Update ticket counts trigger
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION core.update_ticket_file_counts()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE core.tickets t SET
        actual_file_count = (SELECT COUNT(*) FROM core.files f WHERE f.ticket_id = t.id),
        total_records = (SELECT COALESCE(SUM(f.record_count), 0) FROM core.files f WHERE f.ticket_id = t.id),
        updated_at = NOW()
    WHERE t.id = COALESCE(NEW.ticket_id, OLD.ticket_id);

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_ticket_file_counts
AFTER INSERT OR UPDATE OR DELETE ON core.files
FOR EACH ROW EXECUTE FUNCTION core.update_ticket_file_counts();

-- -----------------------------------------------------
-- Updated at trigger function
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION core.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger to key tables
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON core.users
FOR EACH ROW EXECUTE FUNCTION core.update_updated_at();

CREATE TRIGGER trg_tickets_updated_at BEFORE UPDATE ON core.tickets
FOR EACH ROW EXECUTE FUNCTION core.update_updated_at();

CREATE TRIGGER trg_dq_rules_updated_at BEFORE UPDATE ON core.dq_rules
FOR EACH ROW EXECUTE FUNCTION core.update_updated_at();

CREATE TRIGGER trg_alerts_updated_at BEFORE UPDATE ON core.alerts
FOR EACH ROW EXECUTE FUNCTION core.update_updated_at();
