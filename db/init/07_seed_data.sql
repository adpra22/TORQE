-- =====================================================
-- TORCH: T-MSIS Outcome Review & Compliance Hub
-- 07 - Seed Data
-- =====================================================

SET search_path TO core, config, public;

-- =====================================================
-- SCHEMA MIGRATIONS (for existing databases)
-- =====================================================

-- Add header_content column to files table if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'files'
        AND column_name = 'header_content'
    ) THEN
        ALTER TABLE core.files ADD COLUMN header_content TEXT;
        COMMENT ON COLUMN core.files.header_content IS 'First line of file (header record) for validation';
    END IF;
END $$;

-- =====================================================
-- CORE REFERENCE DATA
-- =====================================================

-- -----------------------------------------------------
-- Roles
-- -----------------------------------------------------

INSERT INTO core.roles (id, name, description, is_super_user) VALUES
('10000000-0000-0000-0000-000000000001', 'Admin', 'Full system access including user management and configuration', TRUE),
('10000000-0000-0000-0000-000000000002', 'Developer', 'Access to technical features, logs, and debugging tools', FALSE),
('10000000-0000-0000-0000-000000000003', 'Analyst', 'Access to view and analyze submissions, run reports, manage rules', FALSE),
('10000000-0000-0000-0000-000000000004', 'Submitter', 'Can create and submit jobs, view own submissions', FALSE),
('10000000-0000-0000-0000-000000000005', 'Viewer', 'Read-only access to dashboard and analytics', FALSE)
ON CONFLICT (name) DO NOTHING;

-- -----------------------------------------------------
-- File Types (T-MSIS)
-- -----------------------------------------------------

INSERT INTO core.file_types (id, code, entity_code, name, full_name, display_order) VALUES
('20000000-0000-0000-0000-000000000001', 'ELG', 'E', 'Eligibility', 'Eligibility', 1),
('20000000-0000-0000-0000-000000000002', 'CLT', 'L', 'Claims LTC', 'Claims Long-Term Care', 2),
('20000000-0000-0000-0000-000000000003', 'CIP', 'I', 'Claims IP', 'Claims Inpatient', 3),
('20000000-0000-0000-0000-000000000004', 'COT', 'O', 'Claims OT', 'Claims Outpatient/Other', 4),
('20000000-0000-0000-0000-000000000005', 'CRX', 'R', 'Claims RX', 'Claims Pharmacy', 5),
('20000000-0000-0000-0000-000000000006', 'MCR', 'M', 'Managed Care', 'Managed Care', 6),
('20000000-0000-0000-0000-000000000007', 'PRV', 'P', 'Provider', 'Provider', 7),
('20000000-0000-0000-0000-000000000008', 'TPL', 'T', 'TPL', 'Third Party Liability', 8),
('20000000-0000-0000-0000-000000000009', 'FTX', 'F', 'Financial', 'Financial Transactions', 9)
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------
-- DQ Categories
-- -----------------------------------------------------

INSERT INTO core.dq_categories (id, code, name, display_order) VALUES
('30000000-0000-0000-0000-000000000001', 'EL', 'Eligibility', 1),
('30000000-0000-0000-0000-000000000002', 'ALL', 'All Claims', 2),
('30000000-0000-0000-0000-000000000003', 'EXP', 'Expenditures', 3),
('30000000-0000-0000-0000-000000000004', 'FFS', 'Fee-For-Service', 4),
('30000000-0000-0000-0000-000000000005', 'MCR', 'Managed Care', 5),
('30000000-0000-0000-0000-000000000006', 'MIS', 'Miscellaneous', 6)
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------
-- OBA Categories (T-MSIS Outcome Based Assessment)
-- -----------------------------------------------------

INSERT INTO core.oba_categories (id, name, description) VALUES
('40000000-0000-0000-0000-000000000001', 'Expenditures', 'Measures related to financial expenditures and payments'),
('40000000-0000-0000-0000-000000000002', 'File Integrity', 'Measures validating file structure and data integrity'),
('40000000-0000-0000-0000-000000000003', 'N/A', 'Measures not categorized under specific OBA category'),
('40000000-0000-0000-0000-000000000004', 'Provider Enrollment', 'Measures related to provider enrollment status and data'),
('40000000-0000-0000-0000-000000000005', 'Provider Information', 'Measures validating provider demographic and contact information'),
('40000000-0000-0000-0000-000000000006', 'Utilization', 'Measures related to service utilization patterns'),
('40000000-0000-0000-0000-000000000007', 'Beneficiary Demographics', 'Measures validating beneficiary demographic data'),
('40000000-0000-0000-0000-000000000008', 'Beneficiary Eligibility', 'Measures related to beneficiary eligibility determination'),
('40000000-0000-0000-0000-000000000009', 'Program Participation', 'Measures tracking program enrollment and participation'),
('40000000-0000-0000-0000-000000000010', 'Managed Care File', 'Measures specific to managed care file data quality'),
('40000000-0000-0000-0000-000000000011', 'Provider Characteristics', 'Measures validating provider type and specialty data'),
('40000000-0000-0000-0000-000000000012', 'Provider Identifiers', 'Measures validating provider identification numbers (NPI, etc.)')
ON CONFLICT (name) DO NOTHING;

-- -----------------------------------------------------
-- Validation Stages
-- -----------------------------------------------------

INSERT INTO core.validation_stages (id, code, name, stage_order, is_blocking) VALUES
('50000000-0000-0000-0000-000000000001', 'virus_scan', 'Virus Scan', 1, TRUE),
('50000000-0000-0000-0000-000000000002', 'primary', 'Primary Validation', 2, TRUE),
('50000000-0000-0000-0000-000000000003', 'secondary', 'Secondary Validation', 3, TRUE),
('50000000-0000-0000-0000-000000000004', 'schema', 'Schema Validation', 4, TRUE),
('50000000-0000-0000-0000-000000000005', 'format', 'Format Validation', 5, FALSE),
('50000000-0000-0000-0000-000000000006', 'business', 'Business Rule Checks', 6, FALSE)
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------
-- Validation Rules (Pre-DQ Pipeline)
-- -----------------------------------------------------

INSERT INTO core.validation_rules (id, stage_id, rule_code, name, description, severity, is_active) VALUES
-- Primary Stage - Filename Validation
('70000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002',
 'filename.format', 'Filename Format',
 'Validates filename follows T-MSIS naming convention: {Env}_{State}_C{Entity}_{YYYYMM}_{Seq}.txt',
 'High', TRUE),
('70000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002',
 'filename.environment', 'Environment Match',
 'Validates environment code (P/T) matches submission environment',
 'High', TRUE),
('70000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000002',
 'filename.state', 'State Code Match',
 'Validates state code in filename matches submission state',
 'High', TRUE),
('70000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000002',
 'filename.period', 'Period Match',
 'Validates period (YYYYMM) in filename matches submission reporting period',
 'High', TRUE),
('70000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000002',
 'filename.entity', 'Entity Code Valid',
 'Validates entity code (E,L,I,O,R,M,P,T,F) matches expected file type',
 'High', TRUE),
('70000000-0000-0000-0000-000000000006', '50000000-0000-0000-0000-000000000002',
 'filename.action', 'Action Code Valid',
 'Validates action code (C=Create, R=Replace, U=Update) is valid',
 'Medium', TRUE),
('70000000-0000-0000-0000-000000000007', '50000000-0000-0000-0000-000000000002',
 'filename.sequence', 'Sequence Valid',
 'Validates sequence number (01-99) is valid',
 'Low', TRUE),
('70000000-0000-0000-0000-000000000008', '50000000-0000-0000-0000-000000000002',
 'filename.extension', 'Extension Valid',
 'Validates file extension (.txt, .dat, .csv) is valid',
 'Medium', TRUE),

-- Secondary Stage - Header Validation
('70000000-0000-0000-0000-000000000010', '50000000-0000-0000-0000-000000000003',
 'header.present', 'Header Present',
 'Validates first record is header with record type 001',
 'High', TRUE),
('70000000-0000-0000-0000-000000000011', '50000000-0000-0000-0000-000000000003',
 'header.field_count', 'Header Field Count',
 'Validates header has expected number of pipe-delimited fields',
 'High', TRUE),
('70000000-0000-0000-0000-000000000012', '50000000-0000-0000-0000-000000000003',
 'header.state', 'Header State Match',
 'Validates STATE-CODE in header matches submission state',
 'High', TRUE),
('70000000-0000-0000-0000-000000000013', '50000000-0000-0000-0000-000000000003',
 'header.period', 'Header Period Match',
 'Validates PERIOD in header matches submission reporting period (YYYYMM)',
 'High', TRUE),
('70000000-0000-0000-0000-000000000014', '50000000-0000-0000-0000-000000000003',
 'header.file_type', 'Header File Type Match',
 'Validates FILE-TYPE in header matches expected file type code',
 'High', TRUE),
('70000000-0000-0000-0000-000000000015', '50000000-0000-0000-0000-000000000003',
 'header.record_count', 'Record Count Validation',
 'Validates actual record count matches count declared in header',
 'Medium', TRUE),
('70000000-0000-0000-0000-000000000016', '50000000-0000-0000-0000-000000000003',
 'header.segment_count', 'Segment Count Validation',
 'Validates number of segments matches expected for file type',
 'Medium', TRUE),
('70000000-0000-0000-0000-000000000017', '50000000-0000-0000-0000-000000000003',
 'header.action_match', 'Header Action Match',
 'Validates action code in header matches submission type',
 'Medium', TRUE),
('70000000-0000-0000-0000-000000000018', '50000000-0000-0000-0000-000000000003',
 'header.date_valid', 'Submission Date Valid',
 'Validates submission date in header is valid and not in future',
 'Low', TRUE)
ON CONFLICT (rule_code) DO NOTHING;

-- -----------------------------------------------------
-- Test Users
-- -----------------------------------------------------

INSERT INTO core.users (id, email, password_hash, full_name, department, role_id, auth_provider, is_active) VALUES
('a0000000-0000-0000-0000-000000000001', 'admin@torch.dev',
 '$2b$10$dummyHashForTestingOnlyDoNotUseInProduction', 'Sarah Johnson', 'IT Administration',
 '10000000-0000-0000-0000-000000000001', 'local', TRUE),

('a0000000-0000-0000-0000-000000000002', 'analyst@torch.dev',
 '$2b$10$dummyHashForTestingOnlyDoNotUseInProduction', 'Mike Chen', 'Data Quality',
 '10000000-0000-0000-0000-000000000003', 'local', TRUE),

('a0000000-0000-0000-0000-000000000003', 'submitter@torch.dev',
 '$2b$10$dummyHashForTestingOnlyDoNotUseInProduction', 'Emily Davis', 'Medicaid Operations',
 '10000000-0000-0000-0000-000000000004', 'local', TRUE),

('a0000000-0000-0000-0000-000000000004', 'viewer@torch.dev',
 '$2b$10$dummyHashForTestingOnlyDoNotUseInProduction', 'John Smith', 'Compliance',
 '10000000-0000-0000-0000-000000000005', 'local', TRUE),

('a0000000-0000-0000-0000-000000000005', 'developer@torch.dev',
 '$2b$10$dummyHashForTestingOnlyDoNotUseInProduction', 'Alex Kumar', 'Engineering',
 '10000000-0000-0000-0000-000000000002', 'local', TRUE)
ON CONFLICT (email) DO NOTHING;

-- -----------------------------------------------------
-- Sample DQ Rules
-- -----------------------------------------------------

INSERT INTO core.dq_rules (id, rule_id, category_id, topic_number, measure_number, version, name, description, file_type_id, oba_category_id, severity, threshold_min, threshold_max, is_active) VALUES
-- ELG (Eligibility) rules - use Beneficiary Demographics, Beneficiary Eligibility
('60000000-0000-0000-0000-000000000001', 'EL-1-001-1', '30000000-0000-0000-0000-000000000001', 1, 1, 1,
 'SSN Validity', 'Percentage of eligibility records with invalid SSN format',
 '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000007', 'Critical', 0, 5, TRUE),

('60000000-0000-0000-0000-000000000002', 'EL-1-002-1', '30000000-0000-0000-0000-000000000001', 1, 2, 1,
 'DOB Completeness', 'Percentage of eligibility records missing date of birth',
 '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000007', 'High', 0, 3, TRUE),

('60000000-0000-0000-0000-000000000003', 'EL-1-003-1', '30000000-0000-0000-0000-000000000001', 1, 3, 1,
 'Gender Code Validity', 'Percentage of records with invalid gender codes',
 '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000007', 'Medium', 0, 10, TRUE),

-- Claims rules - use Utilization, Expenditures, File Integrity
('60000000-0000-0000-0000-000000000004', 'ALL-2-001-1', '30000000-0000-0000-0000-000000000002', 2, 1, 1,
 'Claim ID Uniqueness', 'Percentage of duplicate claim IDs across all claim types',
 NULL, '40000000-0000-0000-0000-000000000002', 'Critical', 0, 1, TRUE),

('60000000-0000-0000-0000-000000000005', 'CIP-3-001-1', '30000000-0000-0000-0000-000000000002', 3, 1, 1,
 'Admission Date Valid', 'Percentage of inpatient claims with invalid admission dates',
 '20000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000006', 'High', 0, 5, TRUE),

('60000000-0000-0000-0000-000000000006', 'CIP-3-002-1', '30000000-0000-0000-0000-000000000002', 3, 2, 1,
 'Discharge Date Consistency', 'Percentage of claims where discharge date is before admission date',
 '20000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000006', 'Critical', 0, 2, TRUE),

('60000000-0000-0000-0000-000000000007', 'COT-4-001-1', '30000000-0000-0000-0000-000000000002', 4, 1, 1,
 'Service Date Range', 'Percentage of outpatient claims with service date outside valid range',
 '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000006', 'Medium', 0, 10, TRUE),

('60000000-0000-0000-0000-000000000008', 'COT-4-002-1', '30000000-0000-0000-0000-000000000002', 4, 2, 1,
 'Procedure Code Validity', 'Percentage of claims with invalid procedure codes',
 '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000006', 'High', 0, 8, TRUE),

('60000000-0000-0000-0000-000000000009', 'CRX-5-001-1', '30000000-0000-0000-0000-000000000002', 5, 1, 1,
 'NDC Code Validity', 'Percentage of pharmacy claims with invalid NDC codes',
 '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', 'High', 0, 5, TRUE),

('60000000-0000-0000-0000-000000000010', 'CRX-5-002-1', '30000000-0000-0000-0000-000000000002', 5, 2, 1,
 'Days Supply Reasonableness', 'Percentage of pharmacy claims with unreasonable days supply values',
 '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', 'Medium', 0, 10, TRUE),

-- PRV (Provider) rules - use Provider Information, Provider Identifiers, Provider Characteristics
('60000000-0000-0000-0000-000000000011', 'PRV-6-001-1', '30000000-0000-0000-0000-000000000006', 6, 1, 1,
 'NPI Validity', 'Percentage of provider records with invalid NPI format',
 '20000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000012', 'Critical', 0, 2, TRUE),

('60000000-0000-0000-0000-000000000012', 'PRV-6-002-1', '30000000-0000-0000-0000-000000000006', 6, 2, 1,
 'Provider Type Completeness', 'Percentage of provider records missing provider type',
 '20000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000011', 'High', 0, 5, TRUE),

-- MCR (Managed Care) rules - use Managed Care File
('60000000-0000-0000-0000-000000000013', 'MCR-7-001-1', '30000000-0000-0000-0000-000000000005', 7, 1, 1,
 'Plan ID Completeness', 'Percentage of managed care records missing plan ID',
 '20000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000010', 'High', 0, 5, TRUE),

('60000000-0000-0000-0000-000000000014', 'MCR-7-002-1', '30000000-0000-0000-0000-000000000005', 7, 2, 1,
 'Enrollment Date Validity', 'Percentage of managed care records with invalid enrollment dates',
 '20000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000010', 'Medium', 0, 8, TRUE),

-- TPL rules - use Provider Enrollment
('60000000-0000-0000-0000-000000000015', 'TPL-8-001-1', '30000000-0000-0000-0000-000000000006', 8, 1, 1,
 'TPL Coverage Type', 'Percentage of TPL records with invalid coverage type codes',
 '20000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000004', 'Medium', 0, 10, TRUE)
ON CONFLICT (rule_id) DO NOTHING;

-- -----------------------------------------------------
-- Sample Submission Groups (NC State Only)
-- Naming: {State}|{YYYY-MM}|{Env}
-- P = Production, T = Test
-- -----------------------------------------------------

INSERT INTO core.submission_groups (id, group_key, state_code, period_year, period_month, environment, expected_next_sequence) VALUES
-- NC Production groups
('b0000000-0000-0000-0000-000000000001', 'NC|2025-01|P', 'NC', 2025, 1, 'P', 2),
('b0000000-0000-0000-0000-000000000002', 'NC|2024-12|P', 'NC', 2024, 12, 'P', 2),
('b0000000-0000-0000-0000-000000000003', 'NC|2024-11|P', 'NC', 2024, 11, 'P', 1),
-- NC Test groups
('b0000000-0000-0000-0000-000000000004', 'NC|2025-01|T', 'NC', 2025, 1, 'T', 2),
('b0000000-0000-0000-0000-000000000005', 'NC|2024-12|T', 'NC', 2024, 12, 'T', 1)
ON CONFLICT (group_key) DO NOTHING;

-- -----------------------------------------------------
-- Sample Tickets/Submissions (NC State Only)
-- ticket_number format: {Env}_{State}_{YYYYMM}_{Seq}
-- Matches file naming: P_NC_CE_202501_01.txt
-- -----------------------------------------------------

INSERT INTO core.tickets (
    id, ticket_number, submission_group_id, state_code, reporting_period_from, reporting_period_to,
    period_display, environment, submission_type, sequence_number, status,
    total_records, quality_score, total_measures, passed_measures, flagged_measures, failed_measures,
    submitted_by, submitted_at, notes
) VALUES
-- NC Production January 2025 - Completed (first submission)
('c0000000-0000-0000-0000-000000000001', 'P_NC_202501_01',
 'b0000000-0000-0000-0000-000000000001', 'NC', '2025-01-01', NULL,
 'January 2025', 'P', 'full', 1, 'completed',
 3125847, 91.8, 1103, 1012, 58, 33,
 'a0000000-0000-0000-0000-000000000002', NOW() - INTERVAL '1 day',
 'North Carolina January 2025 Production submission'),

-- NC Production December 2024 - Completed
('c0000000-0000-0000-0000-000000000002', 'P_NC_202412_01',
 'b0000000-0000-0000-0000-000000000002', 'NC', '2024-12-01', NULL,
 'December 2024', 'P', 'full', 1, 'completed',
 2987654, 94.2, 1103, 1040, 45, 18,
 'a0000000-0000-0000-0000-000000000002', NOW() - INTERVAL '30 days',
 'North Carolina December 2024 Production submission'),

-- NC Production November 2024 - Completed with warnings
('c0000000-0000-0000-0000-000000000003', 'P_NC_202411_01',
 'b0000000-0000-0000-0000-000000000003', 'NC', '2024-11-01', NULL,
 'November 2024', 'P', 'full', 1, 'completed',
 2856123, 87.5, 1103, 965, 98, 40,
 'a0000000-0000-0000-0000-000000000003', NOW() - INTERVAL '60 days',
 'North Carolina November 2024 Production - Some DQ issues'),

-- NC Test January 2025 - Processing
('c0000000-0000-0000-0000-000000000004', 'T_NC_202501_01',
 'b0000000-0000-0000-0000-000000000004', 'NC', '2025-01-01', NULL,
 'January 2025', 'T', 'full', 1, 'processing',
 1250000, NULL, 0, 0, 0, 0,
 'a0000000-0000-0000-0000-000000000003', NOW() - INTERVAL '3 hours',
 'NC Test run for February changes'),

-- NC Test December 2024 - Draft
('c0000000-0000-0000-0000-000000000005', 'T_NC_202412_01',
 'b0000000-0000-0000-0000-000000000005', 'NC', '2024-12-01', NULL,
 'December 2024', 'T', 'full', 1, 'draft',
 0, NULL, 0, 0, 0, 0,
 'a0000000-0000-0000-0000-000000000003', NULL,
 NULL)
ON CONFLICT (ticket_number) DO NOTHING;

-- -----------------------------------------------------
-- Sample Files (NC State Only)
-- File naming: {Env}_{State}_{Action}{Entity}_{YYYYMM}_{Seq}.txt
-- P = Production, T = Test, NC = North Carolina
-- C = Create, E = Eligibility, I = Inpatient, O = Outpatient, R = Pharmacy, M = Managed Care, P = Provider
-- -----------------------------------------------------

INSERT INTO core.files (
    id, ticket_id, file_type_id, original_filename, tmsis_filename,
    blob_uri, file_size, status, record_count, upload_method,
    errors_critical, errors_high, errors_medium, errors_low
) VALUES
-- NC Production January 2025 Files (P_NC_202501_01)
('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001',
 '20000000-0000-0000-0000-000000000001',
 'P_NC_CE_202501_01.txt', 'P_NC_CE_202501_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202501_01/P_NC_CE_202501_01.txt',
 612000000, 'completed', 1456789, 'direct', 0, 3, 8, 22),

('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001',
 '20000000-0000-0000-0000-000000000003',
 'P_NC_CI_202501_01.txt', 'P_NC_CI_202501_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202501_01/P_NC_CI_202501_01.txt',
 298000000, 'completed', 612345, 'direct', 1, 4, 12, 18),

('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001',
 '20000000-0000-0000-0000-000000000004',
 'P_NC_CO_202501_01.txt', 'P_NC_CO_202501_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202501_01/P_NC_CO_202501_01.txt',
 445000000, 'completed', 756890, 'direct', 0, 2, 5, 11),

('d0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001',
 '20000000-0000-0000-0000-000000000005',
 'P_NC_CR_202501_01.txt', 'P_NC_CR_202501_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202501_01/P_NC_CR_202501_01.txt',
 178000000, 'completed', 299823, 'direct', 0, 1, 3, 7),

-- NC Production December 2024 Files (P_NC_202412_01)
('d0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000002',
 '20000000-0000-0000-0000-000000000001',
 'P_NC_CE_202412_01.txt', 'P_NC_CE_202412_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202412_01/P_NC_CE_202412_01.txt',
 598000000, 'completed', 1398654, 'direct', 0, 1, 4, 9),

('d0000000-0000-0000-0000-000000000006', 'c0000000-0000-0000-0000-000000000002',
 '20000000-0000-0000-0000-000000000003',
 'P_NC_CI_202412_01.txt', 'P_NC_CI_202412_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202412_01/P_NC_CI_202412_01.txt',
 285000000, 'completed', 589000, 'direct', 0, 2, 6, 12),

('d0000000-0000-0000-0000-000000000007', 'c0000000-0000-0000-0000-000000000002',
 '20000000-0000-0000-0000-000000000004',
 'P_NC_CO_202412_01.txt', 'P_NC_CO_202412_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202412_01/P_NC_CO_202412_01.txt',
 432000000, 'completed', 700000, 'direct', 0, 1, 3, 6),

('d0000000-0000-0000-0000-000000000008', 'c0000000-0000-0000-0000-000000000002',
 '20000000-0000-0000-0000-000000000005',
 'P_NC_CR_202412_01.txt', 'P_NC_CR_202412_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202412_01/P_NC_CR_202412_01.txt',
 165000000, 'completed', 300000, 'direct', 0, 0, 2, 4),

-- NC Production November 2024 Files (P_NC_202411_01)
('d0000000-0000-0000-0000-000000000009', 'c0000000-0000-0000-0000-000000000003',
 '20000000-0000-0000-0000-000000000001',
 'P_NC_CE_202411_01.txt', 'P_NC_CE_202411_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202411_01/P_NC_CE_202411_01.txt',
 575000000, 'completed', 1356123, 'direct', 0, 5, 12, 28),

('d0000000-0000-0000-0000-000000000010', 'c0000000-0000-0000-0000-000000000003',
 '20000000-0000-0000-0000-000000000003',
 'P_NC_CI_202411_01.txt', 'P_NC_CI_202411_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202411_01/P_NC_CI_202411_01.txt',
 268000000, 'completed', 550000, 'direct', 2, 6, 15, 25),

('d0000000-0000-0000-0000-000000000011', 'c0000000-0000-0000-0000-000000000003',
 '20000000-0000-0000-0000-000000000004',
 'P_NC_CO_202411_01.txt', 'P_NC_CO_202411_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202411_01/P_NC_CO_202411_01.txt',
 412000000, 'completed', 650000, 'direct', 0, 3, 8, 14),

('d0000000-0000-0000-0000-000000000012', 'c0000000-0000-0000-0000-000000000003',
 '20000000-0000-0000-0000-000000000005',
 'P_NC_CR_202411_01.txt', 'P_NC_CR_202411_01.txt',
 'https://storage.blob.core.windows.net/uploads/P_NC_202411_01/P_NC_CR_202411_01.txt',
 155000000, 'completed', 300000, 'direct', 0, 2, 5, 10),

-- NC Test January 2025 Files (T_NC_202501_01) - Processing
('d0000000-0000-0000-0000-000000000013', 'c0000000-0000-0000-0000-000000000004',
 '20000000-0000-0000-0000-000000000001',
 'T_NC_CE_202501_01.txt', 'T_NC_CE_202501_01.txt',
 'https://storage.blob.core.windows.net/uploads/T_NC_202501_01/T_NC_CE_202501_01.txt',
 580000000, 'processing', 1250000, 'direct', 0, 0, 0, 0),

('d0000000-0000-0000-0000-000000000014', 'c0000000-0000-0000-0000-000000000004',
 '20000000-0000-0000-0000-000000000003',
 'T_NC_CI_202501_01.txt', 'T_NC_CI_202501_01.txt',
 'https://storage.blob.core.windows.net/uploads/T_NC_202501_01/T_NC_CI_202501_01.txt',
 275000000, 'pending', NULL, 'direct', 0, 0, 0, 0)
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------
-- Sample Job Runs (NC State Only)
-- -----------------------------------------------------

INSERT INTO core.job_runs (id, ticket_id, run_number, status, started_at, completed_at, total_records_loaded) VALUES
-- P_NC_202501_01 Job Run (completed)
('e0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001',
 1, 'completed', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day' + INTERVAL '2 hours', 3125847),
-- P_NC_202412_01 Job Run (completed)
('e0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002',
 1, 'completed', NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days' + INTERVAL '3 hours', 2987654),
-- P_NC_202411_01 Job Run (completed)
('e0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003',
 1, 'completed', NOW() - INTERVAL '60 days', NOW() - INTERVAL '60 days' + INTERVAL '4 hours', 2856123),
-- T_NC_202501_01 Job Run (running - test environment)
('e0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004',
 1, 'running', NOW() - INTERVAL '3 hours', NULL, 1250000)
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------
-- Sample DQ Measure Results (NC State Only)
-- -----------------------------------------------------

INSERT INTO core.dq_measure_results (
    id, job_run_id, rule_id, numerator, denominator, measure_value,
    threshold_min_applied, threshold_max_applied, status, errant_count
) VALUES
-- Results for P_NC_202501_01 (Job Run 001)
('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
 '60000000-0000-0000-0000-000000000001', 2800, 1456789, 0.19, 0, 5, 'Passed', 2800),
('f0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001',
 '60000000-0000-0000-0000-000000000002', 1500, 1456789, 0.10, 0, 3, 'Passed', 1500),
('f0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001',
 '60000000-0000-0000-0000-000000000003', 12000, 1456789, 0.82, 0, 10, 'Passed', 12000),
('f0000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001',
 '60000000-0000-0000-0000-000000000005', 32500, 612345, 5.31, 0, 5, 'Failed', 32500),
('f0000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000001',
 '60000000-0000-0000-0000-000000000006', 8200, 612345, 1.34, 0, 2, 'Passed', 8200),
('f0000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000001',
 '60000000-0000-0000-0000-000000000007', 65000, 756890, 8.59, 0, 10, 'Flagged', 65000),
('f0000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000001',
 '60000000-0000-0000-0000-000000000009', 14500, 299823, 4.84, 0, 5, 'Flagged', 14500),
('f0000000-0000-0000-0000-000000000008', 'e0000000-0000-0000-0000-000000000001',
 '60000000-0000-0000-0000-000000000011', 2200, 125000, 1.76, 0, 2, 'Passed', 2200),

-- Results for P_NC_202412_01 (Job Run 002)
('f0000000-0000-0000-0000-000000000009', 'e0000000-0000-0000-0000-000000000002',
 '60000000-0000-0000-0000-000000000001', 2100, 1398654, 0.15, 0, 5, 'Passed', 2100),
('f0000000-0000-0000-0000-000000000010', 'e0000000-0000-0000-0000-000000000002',
 '60000000-0000-0000-0000-000000000002', 1100, 1398654, 0.08, 0, 3, 'Passed', 1100),
('f0000000-0000-0000-0000-000000000011', 'e0000000-0000-0000-0000-000000000002',
 '60000000-0000-0000-0000-000000000005', 28000, 589000, 4.75, 0, 5, 'Flagged', 28000),
('f0000000-0000-0000-0000-000000000012', 'e0000000-0000-0000-0000-000000000002',
 '60000000-0000-0000-0000-000000000006', 6800, 589000, 1.15, 0, 2, 'Passed', 6800),
('f0000000-0000-0000-0000-000000000013', 'e0000000-0000-0000-0000-000000000002',
 '60000000-0000-0000-0000-000000000009', 11200, 300000, 3.73, 0, 5, 'Passed', 11200),

-- Results for P_NC_202411_01 (Job Run 003) - Some DQ issues
('f0000000-0000-0000-0000-000000000014', 'e0000000-0000-0000-0000-000000000003',
 '60000000-0000-0000-0000-000000000001', 68000, 1356123, 5.01, 0, 5, 'Failed', 68000),
('f0000000-0000-0000-0000-000000000015', 'e0000000-0000-0000-0000-000000000003',
 '60000000-0000-0000-0000-000000000002', 45000, 1356123, 3.32, 0, 3, 'Failed', 45000),
('f0000000-0000-0000-0000-000000000016', 'e0000000-0000-0000-0000-000000000003',
 '60000000-0000-0000-0000-000000000005', 38500, 550000, 7.00, 0, 5, 'Failed', 38500),
('f0000000-0000-0000-0000-000000000017', 'e0000000-0000-0000-0000-000000000003',
 '60000000-0000-0000-0000-000000000006', 12500, 550000, 2.27, 0, 2, 'Failed', 12500),
('f0000000-0000-0000-0000-000000000018', 'e0000000-0000-0000-0000-000000000003',
 '60000000-0000-0000-0000-000000000007', 58000, 650000, 8.92, 0, 10, 'Flagged', 58000),
('f0000000-0000-0000-0000-000000000019', 'e0000000-0000-0000-0000-000000000003',
 '60000000-0000-0000-0000-000000000009', 13500, 300000, 4.50, 0, 5, 'Flagged', 13500)
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------
-- Sample Errant Records (NC State Only)
-- -----------------------------------------------------

INSERT INTO core.errant_records (measure_result_id, record_key, file_id, failed_field, failed_value, failure_reason, context_fields, sample_order) VALUES
-- P_NC_202501_01 Errant Records (from P_NC_CI_202501_01.txt - Inpatient Claims - measure 004)
('f0000000-0000-0000-0000-000000000004', 'NC-CIP-2025-01-55001', 'd0000000-0000-0000-0000-000000000002',
 'ADMISSION_DATE', '2025-12-15', 'Admission date is in the future',
 '{"CLAIM_ID": "NC-CIP-2025-01-55001", "BENE_ID": "NC-BENE-10001", "PROVIDER_NPI": "1987654320"}', 1),
('f0000000-0000-0000-0000-000000000004', 'NC-CIP-2025-01-55002', 'd0000000-0000-0000-0000-000000000002',
 'ADMISSION_DATE', '1901-03-15', 'Admission date is before valid range',
 '{"CLAIM_ID": "NC-CIP-2025-01-55002", "BENE_ID": "NC-BENE-10002", "PROVIDER_NPI": "1987654321"}', 2),
('f0000000-0000-0000-0000-000000000004', 'NC-CIP-2025-01-55003', 'd0000000-0000-0000-0000-000000000002',
 'ADMISSION_DATE', '0000-00-00', 'Invalid admission date format',
 '{"CLAIM_ID": "NC-CIP-2025-01-55003", "BENE_ID": "NC-BENE-10003", "PROVIDER_NPI": "1987654322"}', 3),

-- P_NC_202501_01 Errant Records (from P_NC_CO_202501_01.txt - Outpatient Claims - measure 006)
('f0000000-0000-0000-0000-000000000006', 'NC-COT-2025-01-78901', 'd0000000-0000-0000-0000-000000000003',
 'SERVICE_DATE', '2024-02-30', 'Invalid service date - day does not exist',
 '{"CLAIM_ID": "NC-COT-2025-01-78901", "BENE_ID": "NC-BENE-20001", "PROCEDURE_CODE": "99213"}', 1),
('f0000000-0000-0000-0000-000000000006', 'NC-COT-2025-01-78902', 'd0000000-0000-0000-0000-000000000003',
 'SERVICE_DATE', '2019-01-01', 'Service date outside reporting period range',
 '{"CLAIM_ID": "NC-COT-2025-01-78902", "BENE_ID": "NC-BENE-20002", "PROCEDURE_CODE": "99214"}', 2),

-- P_NC_202501_01 Errant Records (from P_NC_CR_202501_01.txt - Pharmacy Claims - measure 007)
('f0000000-0000-0000-0000-000000000007', 'NC-CRX-2025-01-45601', 'd0000000-0000-0000-0000-000000000004',
 'NDC_CODE', '99999999999', 'NDC code not found in reference data',
 '{"CLAIM_ID": "NC-CRX-2025-01-45601", "BENE_ID": "NC-BENE-30001", "PHARMACY_NPI": "1567890123"}', 1),
('f0000000-0000-0000-0000-000000000007', 'NC-CRX-2025-01-45602', 'd0000000-0000-0000-0000-000000000004',
 'NDC_CODE', 'ABCD1234567', 'Invalid NDC code format - contains letters',
 '{"CLAIM_ID": "NC-CRX-2025-01-45602", "BENE_ID": "NC-BENE-30002", "PHARMACY_NPI": "1567890124"}', 2),

-- P_NC_202411_01 Errant Records (from P_NC_CE_202411_01.txt - Eligibility - measure 014)
('f0000000-0000-0000-0000-000000000014', 'NC-ELG-2024-11-99001', 'd0000000-0000-0000-0000-000000000009',
 'SSN', '000-00-0000', 'Invalid SSN format - all zeros',
 '{"MSIS_ID": "NC-ELG-2024-11-99001", "BENE_ID": "NC-BENE-40001", "LAST_NAME": "DOE"}', 1),
('f0000000-0000-0000-0000-000000000014', 'NC-ELG-2024-11-99002', 'd0000000-0000-0000-0000-000000000009',
 'SSN', '123-45-678', 'Invalid SSN format - incorrect digit count',
 '{"MSIS_ID": "NC-ELG-2024-11-99002", "BENE_ID": "NC-BENE-40002", "LAST_NAME": "SMITH"}', 2),

-- P_NC_202411_01 Errant Records (from P_NC_CI_202411_01.txt - Inpatient - measure 016)
('f0000000-0000-0000-0000-000000000016', 'NC-CIP-2024-11-66001', 'd0000000-0000-0000-0000-000000000010',
 'ADMISSION_DATE', '2024-13-01', 'Invalid admission date - month out of range',
 '{"CLAIM_ID": "NC-CIP-2024-11-66001", "BENE_ID": "NC-BENE-50001", "PROVIDER_NPI": "1234567899"}', 1),
('f0000000-0000-0000-0000-000000000016', 'NC-CIP-2024-11-66002', 'd0000000-0000-0000-0000-000000000010',
 'ADMISSION_DATE', '2024-11-31', 'Invalid admission date - November has 30 days',
 '{"CLAIM_ID": "NC-CIP-2024-11-66002", "BENE_ID": "NC-BENE-50002", "PROVIDER_NPI": "1234567898"}', 2)
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------
-- Sample Alerts (NC State Only)
-- -----------------------------------------------------

INSERT INTO core.alerts (id, ticket_id, file_id, job_run_id, alert_type, severity, title, message, status) VALUES
-- Alerts for P_NC_202501_01
('70000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001',
 'threshold_breach', 'Critical', 'CIP-3-001-1 threshold exceeded for NC January 2025',
 'Admission Date Valid measure (5.31%) exceeded critical threshold of 5% in P_NC_CI_202501_01.txt', 'open'),

('70000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001',
 'dq_warning', 'High', 'Service Date Range flagged for NC Outpatient',
 'COT-4-001-1 measure (8.59%) is flagged - within warning range in P_NC_CO_202501_01.txt', 'acknowledged'),

('70000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001',
 'dq_warning', 'Medium', 'NDC Code Validity approaching threshold for NC Pharmacy',
 'CRX-5-001-1 measure (4.84%) is flagged - approaching 5% threshold in P_NC_CR_202501_01.txt', 'open'),

-- Alerts for P_NC_202412_01
('70000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000002',
 'dq_warning', 'High', 'Admission Date Valid approaching threshold for NC December 2024',
 'CIP-3-001-1 measure (4.75%) is flagged - approaching 5% threshold in P_NC_CI_202412_01.txt', 'resolved'),

-- Alerts for P_NC_202411_01 (Multiple issues)
('70000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000009', 'e0000000-0000-0000-0000-000000000003',
 'threshold_breach', 'Critical', 'SSN Validity threshold exceeded for NC November 2024',
 'EL-1-001-1 measure (5.01%) exceeded critical threshold of 5% in P_NC_CE_202411_01.txt', 'open'),

('70000000-0000-0000-0000-000000000006', 'c0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000009', 'e0000000-0000-0000-0000-000000000003',
 'threshold_breach', 'Critical', 'DOB Completeness threshold exceeded for NC November 2024',
 'EL-1-002-1 measure (3.32%) exceeded critical threshold of 3% in P_NC_CE_202411_01.txt', 'open'),

('70000000-0000-0000-0000-000000000007', 'c0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000010', 'e0000000-0000-0000-0000-000000000003',
 'threshold_breach', 'Critical', 'Multiple Inpatient measures failed for NC November 2024',
 'Admission Date Valid (7.00%) and Discharge Date Consistency (2.27%) exceeded thresholds in P_NC_CI_202411_01.txt', 'acknowledged'),

('70000000-0000-0000-0000-000000000008', 'c0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000011', 'e0000000-0000-0000-0000-000000000003',
 'dq_warning', 'High', 'Service Date Range flagged for NC November 2024 Outpatient',
 'COT-4-001-1 measure (8.92%) is flagged - approaching 10% limit in P_NC_CO_202411_01.txt', 'open')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------
-- Notification Channels
-- -----------------------------------------------------

INSERT INTO core.notification_channels (id, channel_type, name, configuration, is_enabled) VALUES
('80000000-0000-0000-0000-000000000001', 'email', 'Default Email', '{"smtp_host": "smtp.example.com", "smtp_port": 587}', TRUE),
('80000000-0000-0000-0000-000000000002', 'slack', 'Team Slack', '{"webhook_url": "https://hooks.slack.com/services/xxx"}', FALSE),
('80000000-0000-0000-0000-000000000003', 'teams', 'MS Teams', '{"webhook_url": "https://outlook.office.com/webhook/xxx"}', FALSE)
ON CONFLICT DO NOTHING;

-- =====================================================
-- CONFIG SCHEMA SEED DATA
-- =====================================================

SET search_path TO config, core, public;

-- -----------------------------------------------------
-- Threshold Defaults
-- -----------------------------------------------------

INSERT INTO config.threshold_defaults (severity, default_min, default_max, description) VALUES
('Critical', 0, 5, 'Critical measures must be under 5%'),
('High', 0, 10, 'High severity measures must be under 10%'),
('Medium', 0, 15, 'Medium severity measures must be under 15%'),
('Low', 0, 25, 'Low severity measures must be under 25%')
ON CONFLICT (severity) DO NOTHING;

-- -----------------------------------------------------
-- Application Modules
-- -----------------------------------------------------

INSERT INTO config.app_modules (id, code, name, icon, route_path, display_order, requires_auth) VALUES
('90000000-0000-0000-0000-000000000001', 'dashboard', 'Dashboard', 'LayoutDashboard', '/', 1, TRUE),
('90000000-0000-0000-0000-000000000002', 'submissions', 'Submissions', 'FileText', '/submissions', 2, TRUE),
('90000000-0000-0000-0000-000000000003', 'analytics', 'Analytics', 'BarChart3', '/analytics', 3, TRUE),
('90000000-0000-0000-0000-000000000004', 'admin', 'Administration', 'Settings', '/admin', 4, TRUE),
('90000000-0000-0000-0000-000000000005', 'help', 'Help & Docs', 'HelpCircle', '/help', 5, TRUE)
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------
-- Pages
-- -----------------------------------------------------

INSERT INTO config.pages (id, module_id, code, name, route_path, display_order, is_default) VALUES
-- Dashboard
('91000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000001', 'dashboard.home', 'Dashboard', '/', 1, TRUE),

-- Submissions
('91000000-0000-0000-0000-000000000002', '90000000-0000-0000-0000-000000000002', 'submissions.list', 'All Submissions', '/submissions', 1, TRUE),
('91000000-0000-0000-0000-000000000003', '90000000-0000-0000-0000-000000000002', 'submissions.new', 'New Submission', '/submissions/new-wizard', 2, FALSE),
('91000000-0000-0000-0000-000000000004', '90000000-0000-0000-0000-000000000002', 'submissions.detail', 'Submission Detail', '/submissions/:id', 3, FALSE),

-- Analytics
('91000000-0000-0000-0000-000000000005', '90000000-0000-0000-0000-000000000003', 'analytics.overview', 'Analytics Overview', '/analytics', 1, TRUE),

-- Admin
('91000000-0000-0000-0000-000000000006', '90000000-0000-0000-0000-000000000004', 'admin.rules', 'DQ Rules', '/admin', 1, TRUE),
('91000000-0000-0000-0000-000000000007', '90000000-0000-0000-0000-000000000004', 'admin.thresholds', 'Thresholds', '/admin?tab=thresholds', 2, FALSE),
('91000000-0000-0000-0000-000000000008', '90000000-0000-0000-0000-000000000004', 'admin.notifications', 'Notifications', '/admin?tab=notifications', 3, FALSE),
('91000000-0000-0000-0000-000000000009', '90000000-0000-0000-0000-000000000004', 'admin.users', 'Users & Roles', '/admin?tab=users', 4, FALSE),
('91000000-0000-0000-0000-000000000010', '90000000-0000-0000-0000-000000000004', 'admin.audit', 'Audit Log', '/admin?tab=audit', 5, FALSE),

-- Help
('91000000-0000-0000-0000-000000000011', '90000000-0000-0000-0000-000000000005', 'help.docs', 'Documentation', '/help', 1, TRUE)
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------
-- Page Tabs (for submission detail)
-- -----------------------------------------------------

INSERT INTO config.page_tabs (id, page_id, code, name, display_order, is_default) VALUES
('92000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000004', 'overview', 'Overview', 1, TRUE),
('92000000-0000-0000-0000-000000000002', '91000000-0000-0000-0000-000000000004', 'files', 'Files', 2, FALSE),
('92000000-0000-0000-0000-000000000003', '91000000-0000-0000-0000-000000000004', 'measures', 'DQ Measures', 3, FALSE),
('92000000-0000-0000-0000-000000000004', '91000000-0000-0000-0000-000000000004', 'errors', 'Errant Records', 4, FALSE)
ON CONFLICT (page_id, code) DO NOTHING;

-- -----------------------------------------------------
-- UI Actions
-- -----------------------------------------------------

INSERT INTO config.ui_actions (id, code, name, action_type, page_id, icon, button_variant) VALUES
('93000000-0000-0000-0000-000000000001', 'submission.create', 'New Submission', 'button', '91000000-0000-0000-0000-000000000002', 'Plus', 'primary'),
('93000000-0000-0000-0000-000000000002', 'submission.export', 'Export Report', 'button', '91000000-0000-0000-0000-000000000004', 'Download', 'secondary'),
('93000000-0000-0000-0000-000000000003', 'submission.delete', 'Delete Submission', 'menu_item', '91000000-0000-0000-0000-000000000004', 'Trash2', 'destructive'),
('93000000-0000-0000-0000-000000000004', 'rule.create', 'Add Rule', 'button', '91000000-0000-0000-0000-000000000006', 'Plus', 'primary'),
('93000000-0000-0000-0000-000000000005', 'rule.edit', 'Edit Rule', 'menu_item', '91000000-0000-0000-0000-000000000006', 'Edit', 'secondary'),
('93000000-0000-0000-0000-000000000006', 'rule.toggle', 'Toggle Rule Status', 'button', '91000000-0000-0000-0000-000000000006', 'Power', 'secondary'),
('93000000-0000-0000-0000-000000000007', 'user.create', 'Add User', 'button', '91000000-0000-0000-0000-000000000009', 'UserPlus', 'primary'),
('93000000-0000-0000-0000-000000000008', 'user.edit', 'Edit User', 'menu_item', '91000000-0000-0000-0000-000000000009', 'Edit', 'secondary'),
('93000000-0000-0000-0000-000000000009', 'user.deactivate', 'Deactivate User', 'menu_item', '91000000-0000-0000-0000-000000000009', 'XCircle', 'destructive'),
('93000000-0000-0000-0000-000000000010', 'config.export', 'Export Configuration', 'button', '91000000-0000-0000-0000-000000000006', 'Download', 'secondary'),
('93000000-0000-0000-0000-000000000011', 'config.import', 'Import Configuration', 'button', '91000000-0000-0000-0000-000000000006', 'Upload', 'secondary')
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------
-- Role Page Access - Admin (full access to everything)
-- -----------------------------------------------------

INSERT INTO config.role_page_access (role_id, page_id, can_view, can_create, can_edit, can_delete, can_export)
SELECT '10000000-0000-0000-0000-000000000001', p.id, TRUE, TRUE, TRUE, TRUE, TRUE
FROM config.pages p WHERE p.is_active = TRUE
ON CONFLICT (role_id, page_id) DO NOTHING;

-- Role Page Access - Analyst
INSERT INTO config.role_page_access (role_id, page_id, can_view, can_create, can_edit, can_delete, can_export)
SELECT '10000000-0000-0000-0000-000000000003', p.id, TRUE,
       p.code NOT IN ('admin.users', 'admin.audit'),
       p.code NOT IN ('admin.users', 'admin.audit'),
       FALSE, TRUE
FROM config.pages p
WHERE p.is_active = TRUE AND p.code NOT IN ('admin.users', 'admin.audit')
ON CONFLICT (role_id, page_id) DO NOTHING;

-- Role Page Access - Submitter
INSERT INTO config.role_page_access (role_id, page_id, can_view, can_create, can_edit, can_delete, can_export)
SELECT '10000000-0000-0000-0000-000000000004', p.id, TRUE,
       p.code IN ('submissions.new'),
       FALSE, FALSE,
       p.code IN ('submissions.detail')
FROM config.pages p
WHERE p.is_active = TRUE AND p.code IN ('dashboard.home', 'submissions.list', 'submissions.new', 'submissions.detail', 'help.docs')
ON CONFLICT (role_id, page_id) DO NOTHING;

-- Role Page Access - Viewer
INSERT INTO config.role_page_access (role_id, page_id, can_view, can_create, can_edit, can_delete, can_export)
SELECT '10000000-0000-0000-0000-000000000005', p.id, TRUE, FALSE, FALSE, FALSE, TRUE
FROM config.pages p
WHERE p.is_active = TRUE AND p.code IN ('dashboard.home', 'submissions.list', 'submissions.detail', 'analytics.overview', 'help.docs')
ON CONFLICT (role_id, page_id) DO NOTHING;

-- Role Page Access - Developer
INSERT INTO config.role_page_access (role_id, page_id, can_view, can_create, can_edit, can_delete, can_export)
SELECT '10000000-0000-0000-0000-000000000002', p.id, TRUE, TRUE, TRUE, FALSE, TRUE
FROM config.pages p WHERE p.is_active = TRUE
ON CONFLICT (role_id, page_id) DO NOTHING;

-- -----------------------------------------------------
-- Role Tab Access (for submission detail tabs)
-- -----------------------------------------------------

-- Admin - all tabs
INSERT INTO config.role_tab_access (role_id, tab_id, can_view, can_edit)
SELECT '10000000-0000-0000-0000-000000000001', pt.id, TRUE, TRUE
FROM config.page_tabs pt
ON CONFLICT (role_id, tab_id) DO NOTHING;

-- Analyst - all tabs
INSERT INTO config.role_tab_access (role_id, tab_id, can_view, can_edit)
SELECT '10000000-0000-0000-0000-000000000003', pt.id, TRUE, TRUE
FROM config.page_tabs pt
ON CONFLICT (role_id, tab_id) DO NOTHING;

-- Submitter - view all tabs, no edit
INSERT INTO config.role_tab_access (role_id, tab_id, can_view, can_edit)
SELECT '10000000-0000-0000-0000-000000000004', pt.id, TRUE, FALSE
FROM config.page_tabs pt
ON CONFLICT (role_id, tab_id) DO NOTHING;

-- Viewer - view all tabs, no edit
INSERT INTO config.role_tab_access (role_id, tab_id, can_view, can_edit)
SELECT '10000000-0000-0000-0000-000000000005', pt.id, TRUE, FALSE
FROM config.page_tabs pt
ON CONFLICT (role_id, tab_id) DO NOTHING;

-- -----------------------------------------------------
-- Role Action Access
-- -----------------------------------------------------

-- Admin - all actions
INSERT INTO config.role_action_access (role_id, action_id, can_execute)
SELECT '10000000-0000-0000-0000-000000000001', ua.id, TRUE
FROM config.ui_actions ua WHERE ua.is_active = TRUE
ON CONFLICT (role_id, action_id) DO NOTHING;

-- Analyst - most actions except user management
INSERT INTO config.role_action_access (role_id, action_id, can_execute)
SELECT '10000000-0000-0000-0000-000000000003', ua.id, TRUE
FROM config.ui_actions ua
WHERE ua.is_active = TRUE AND ua.code NOT IN ('user.create', 'user.edit', 'user.deactivate', 'config.import')
ON CONFLICT (role_id, action_id) DO NOTHING;

-- Submitter - limited actions
INSERT INTO config.role_action_access (role_id, action_id, can_execute)
SELECT '10000000-0000-0000-0000-000000000004', ua.id, TRUE
FROM config.ui_actions ua
WHERE ua.code IN ('submission.create', 'submission.export')
ON CONFLICT (role_id, action_id) DO NOTHING;

-- Viewer - export only
INSERT INTO config.role_action_access (role_id, action_id, can_execute)
SELECT '10000000-0000-0000-0000-000000000005', ua.id, TRUE
FROM config.ui_actions ua
WHERE ua.code IN ('submission.export')
ON CONFLICT (role_id, action_id) DO NOTHING;

-- -----------------------------------------------------
-- Role Data Scopes
-- -----------------------------------------------------

-- Submitter can only see own submissions
INSERT INTO config.role_data_scopes (role_id, entity_type, scope_type, scope_filter) VALUES
('10000000-0000-0000-0000-000000000004', 'ticket', 'own',
 '{"field": "submitted_by", "operator": "eq", "value": "$current_user_id"}'::jsonb)
ON CONFLICT (role_id, entity_type) DO NOTHING;

-- -----------------------------------------------------
-- Email Templates
-- -----------------------------------------------------

INSERT INTO config.email_templates (template_key, name, subject_template, body_template, body_html_template) VALUES
('submission_completed', 'Submission Completed',
 'TORCH: Submission {{ticket_number}} Completed',
 'Your submission {{ticket_number}} for {{period}} has completed processing with a quality score of {{quality_score}}%.',
 '<h2>Submission Completed</h2><p>Your submission <strong>{{ticket_number}}</strong> for {{period}} has completed processing with a quality score of <strong>{{quality_score}}%</strong>.</p>'),

('critical_alert', 'Critical Alert',
 'TORCH CRITICAL: {{alert_title}}',
 'A critical issue has been detected:\n\n{{alert_message}}\n\nPlease review immediately.',
 '<h2 style="color: #dc2626;">Critical Alert</h2><p>A critical issue has been detected:</p><p><strong>{{alert_message}}</strong></p><p>Please review immediately.</p>'),

('validation_failed', 'Validation Failed',
 'TORCH: Validation Failed for {{ticket_number}}',
 'Validation has failed for submission {{ticket_number}}.\n\nReason: {{failure_reason}}',
 '<h2>Validation Failed</h2><p>Validation has failed for submission <strong>{{ticket_number}}</strong>.</p><p><strong>Reason:</strong> {{failure_reason}}</p>'),

('welcome_user', 'Welcome to TORCH',
 'Welcome to TORCH - T-MSIS Data Quality Hub',
 'Welcome {{user_name}}!\n\nYour account has been created for the TORCH system.\n\nYou can access the system at: {{app_url}}',
 '<h2>Welcome to TORCH</h2><p>Welcome <strong>{{user_name}}</strong>!</p><p>Your account has been created for the TORCH system.</p><p>You can access the system at: <a href="{{app_url}}">{{app_url}}</a></p>')
ON CONFLICT (template_key) DO NOTHING;

-- Update ticket counts
UPDATE core.tickets t SET
    actual_file_count = (SELECT COUNT(*) FROM core.files f WHERE f.ticket_id = t.id),
    total_records = (SELECT COALESCE(SUM(f.record_count), 0) FROM core.files f WHERE f.ticket_id = t.id);
