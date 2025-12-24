-- =====================================================
-- TORCH: T-MSIS Outcome Review & Compliance Hub
-- 09 - Errant Records Seed Data
-- Sample error records for drill-down demonstration
-- Uses dynamic lookups to match actual measure result IDs
-- =====================================================

SET search_path TO core, public;

-- -----------------------------------------------------
-- Clear existing errant records and re-seed
-- -----------------------------------------------------
DELETE FROM core.errant_records;

-- -----------------------------------------------------
-- Create temporary function to get measure_result_id by rule_id
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION get_measure_result_id(p_rule_id TEXT)
RETURNS UUID AS $$
DECLARE
    v_result_id UUID;
BEGIN
    SELECT mr.id INTO v_result_id
    FROM core.dq_measure_results mr
    JOIN core.dq_rules r ON r.id = mr.rule_id
    WHERE r.rule_id = p_rule_id
    ORDER BY mr.created_at DESC
    LIMIT 1;
    RETURN v_result_id;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------
-- ELIGIBILITY FILE (ELG) - SSN Validity Errors
-- Measure: EL-1-001-1 (SSN Validity)
-- -----------------------------------------------------

-- Generate SSN validity errors for all submissions with this measure
INSERT INTO core.errant_records (
    measure_result_id, record_key, file_id, line_number, segment_type,
    msis_id, failed_field, failed_value, expected_value, failure_reason,
    error_code, severity, context_fields, sample_order
)
SELECT
    mr.id,
    'NC-ELG-' || t.ticket_number || '-' || LPAD(n::TEXT, 5, '0'),
    NULL,
    (n * 1500) + 1000,
    'ENROLLMENT',
    'NC9000000' || LPAD(n::TEXT, 2, '0'),
    'SSN',
    CASE (n % 5)
        WHEN 0 THEN '000-00-0000'
        WHEN 1 THEN '123-45-678'
        WHEN 2 THEN '999-99-9999'
        WHEN 3 THEN 'XXX-XX-XXXX'
        ELSE ''
    END,
    '###-##-####',
    CASE (n % 5)
        WHEN 0 THEN 'Invalid SSN format - all zeros not allowed'
        WHEN 1 THEN 'Invalid SSN format - incorrect digit count'
        WHEN 2 THEN 'Invalid SSN - reserved number'
        WHEN 3 THEN 'Invalid SSN format - contains non-numeric characters'
        ELSE 'Missing SSN - field is empty'
    END,
    CASE (n % 5)
        WHEN 0 THEN 'SSN_ALL_ZEROS'
        WHEN 1 THEN 'SSN_WRONG_LENGTH'
        WHEN 2 THEN 'SSN_RESERVED'
        WHEN 3 THEN 'SSN_NON_NUMERIC'
        ELSE 'SSN_MISSING'
    END,
    CASE (n % 3)
        WHEN 0 THEN 'Critical'
        WHEN 1 THEN 'High'
        ELSE 'Medium'
    END,
    jsonb_build_object(
        'BENE_ID', 'NC-BENE-' || LPAD(n::TEXT, 5, '0'),
        'LAST_NAME', (ARRAY['JACKSON', 'WHITE', 'HARRIS', 'MARTIN', 'THOMPSON', 'GARCIA', 'MARTINEZ', 'ROBINSON', 'CLARK', 'RODRIGUEZ'])[((n - 1) % 10) + 1],
        'FIRST_NAME', (ARRAY['JOHN', 'MARY', 'WILLIAM', 'PATRICIA', 'RICHARD', 'LINDA', 'CHARLES', 'BARBARA', 'JOSEPH', 'ELIZABETH'])[((n - 1) % 10) + 1],
        'DOB', ('1970-01-01'::DATE + (n * 365))::TEXT,
        'GENDER', CASE WHEN n % 2 = 0 THEN 'M' ELSE 'F' END,
        'COUNTY', (ARRAY['WAKE', 'MECKLENBURG', 'GUILFORD', 'FORSYTH', 'DURHAM', 'CUMBERLAND', 'BUNCOMBE', 'GASTON', 'UNION', 'CABARRUS'])[((n - 1) % 10) + 1]
    ),
    n
FROM core.dq_measure_results mr
JOIN core.dq_rules r ON r.id = mr.rule_id
JOIN core.job_runs jr ON jr.id = mr.job_run_id
JOIN core.tickets t ON t.id = jr.ticket_id
CROSS JOIN generate_series(1, 50) AS n
WHERE r.rule_id = 'EL-1-001-1'
  AND mr.status IN ('Failed', 'Flagged');

-- -----------------------------------------------------
-- INPATIENT CLAIMS (CIP) - Admission Date Errors
-- Measure: CIP-3-001-1 (Admission Date Valid)
-- -----------------------------------------------------

INSERT INTO core.errant_records (
    measure_result_id, record_key, file_id, line_number, segment_type,
    msis_id, claim_id, provider_id, service_date, failed_field, failed_value, expected_value,
    failure_reason, error_code, severity, context_fields, sample_order
)
SELECT
    mr.id,
    'NC-CIP-' || t.ticket_number || '-' || LPAD(n::TEXT, 5, '0'),
    NULL,
    20000 + (n * 350),
    'CLAIM-HEADER',
    'NC90010' || LPAD(n::TEXT, 4, '0'),
    'CLM-IP-' || t.ticket_number || '-' || LPAD(n::TEXT, 5, '0'),
    '12345678' || LPAD((n % 100)::TEXT, 2, '0'),
    CASE (n % 4)
        WHEN 0 THEN '2025-12-15'::DATE
        WHEN 1 THEN NULL
        WHEN 2 THEN '1950-01-01'::DATE
        ELSE '2025-01-15'::DATE
    END,
    'ADMISSION_DATE',
    CASE (n % 4)
        WHEN 0 THEN '2025-12-15'
        WHEN 1 THEN ''
        WHEN 2 THEN '2025-02-30'
        ELSE '2025-01-15'
    END,
    CASE (n % 4)
        WHEN 0 THEN 'Valid date <= submission date'
        WHEN 1 THEN 'Non-empty date'
        WHEN 2 THEN 'Valid calendar date'
        ELSE 'Admission <= Discharge'
    END,
    CASE (n % 4)
        WHEN 0 THEN 'Admission date is in the future'
        WHEN 1 THEN 'Missing admission date - required field is empty'
        WHEN 2 THEN 'Invalid admission date - day does not exist'
        ELSE 'Admission date after discharge date'
    END,
    CASE (n % 4)
        WHEN 0 THEN 'ADM_DATE_FUTURE'
        WHEN 1 THEN 'ADM_DATE_MISSING'
        WHEN 2 THEN 'ADM_DATE_INVALID_DAY'
        ELSE 'ADM_DATE_AFTER_DISCHARGE'
    END,
    CASE (n % 3)
        WHEN 0 THEN 'Critical'
        WHEN 1 THEN 'High'
        ELSE 'Medium'
    END,
    jsonb_build_object(
        'DISCHARGE_DATE', '2025-01-' || LPAD(((n % 28) + 1)::TEXT, 2, '0'),
        'DRG_CODE', (ARRAY['470', '194', '291', '392', '481', '313', '208', '871', '682', '193'])[((n - 1) % 10) + 1],
        'DIAGNOSIS_CODE', (ARRAY['K80.20', 'I21.0', 'J18.9', 'N17.9', 'S72.001A', 'G20', 'M54.5', 'A41.9', 'I50.9', 'J96.01'])[((n - 1) % 10) + 1],
        'PROVIDER_NAME', (ARRAY['DUKE UNIVERSITY HOSPITAL', 'CAROLINAS MEDICAL CENTER', 'WAKEMED HEALTH', 'UNC HOSPITALS', 'ATRIUM HEALTH', 'VIDANT MEDICAL CENTER', 'CONE HEALTH', 'FIRSTHEALTH MOORE', 'NOVANT HEALTH', 'CAPE FEAR VALLEY'])[((n - 1) % 10) + 1],
        'TOTAL_CHARGE', (((n % 100) + 20) * 1000)::TEXT || '.00'
    ),
    n
FROM core.dq_measure_results mr
JOIN core.dq_rules r ON r.id = mr.rule_id
JOIN core.job_runs jr ON jr.id = mr.job_run_id
JOIN core.tickets t ON t.id = jr.ticket_id
CROSS JOIN generate_series(1, 100) AS n
WHERE r.rule_id = 'CIP-3-001-1'
  AND mr.status IN ('Failed', 'Flagged');

-- -----------------------------------------------------
-- OUTPATIENT CLAIMS (COT) - Service Date Errors
-- Measure: COT-4-001-1 (Service Date Range)
-- -----------------------------------------------------

INSERT INTO core.errant_records (
    measure_result_id, record_key, file_id, line_number, segment_type,
    msis_id, claim_id, provider_id, service_date, failed_field, failed_value, expected_value,
    failure_reason, error_code, severity, context_fields, sample_order
)
SELECT
    mr.id,
    'NC-COT-' || t.ticket_number || '-' || LPAD(n::TEXT, 5, '0'),
    NULL,
    5000 + (n * 250),
    'CLAIM-LINE',
    'NC90020' || LPAD(n::TEXT, 4, '0'),
    'CLM-OT-' || t.ticket_number || '-' || LPAD(n::TEXT, 5, '0'),
    '98765432' || LPAD((n % 100)::TEXT, 2, '0'),
    CASE (n % 5)
        WHEN 0 THEN NULL
        WHEN 1 THEN '2019-01-15'::DATE
        WHEN 2 THEN '2025-06-15'::DATE
        WHEN 3 THEN NULL
        ELSE NULL
    END,
    'SERVICE_DATE',
    CASE (n % 5)
        WHEN 0 THEN '2024-02-30'
        WHEN 1 THEN '2019-01-15'
        WHEN 2 THEN '2025-06-15'
        WHEN 3 THEN '1899-12-31'
        ELSE ''
    END,
    'Date within reporting period range',
    CASE (n % 5)
        WHEN 0 THEN 'Invalid service date - February 30 does not exist'
        WHEN 1 THEN 'Service date outside reporting period range (too old)'
        WHEN 2 THEN 'Service date is after reporting period end'
        WHEN 3 THEN 'Service date before valid range (pre-1900)'
        ELSE 'Missing service date - required field is empty'
    END,
    CASE (n % 5)
        WHEN 0 THEN 'SVC_DATE_INVALID'
        WHEN 1 THEN 'SVC_DATE_TOO_OLD'
        WHEN 2 THEN 'SVC_DATE_FUTURE'
        WHEN 3 THEN 'SVC_DATE_PRE1900'
        ELSE 'SVC_DATE_MISSING'
    END,
    CASE (n % 3)
        WHEN 0 THEN 'High'
        WHEN 1 THEN 'Medium'
        ELSE 'Low'
    END,
    jsonb_build_object(
        'PROCEDURE_CODE', (ARRAY['99213', '99214', '99215', '99203', '99204', '99211', '99212', '99205', '90834', '90837'])[((n - 1) % 10) + 1],
        'DIAGNOSIS_CODE', (ARRAY['J06.9', 'M54.5', 'E11.9', 'I10', 'F32.9', 'K21.0', 'R05', 'N39.0', 'Z00.00', 'J02.9'])[((n - 1) % 10) + 1],
        'PROVIDER_NAME', (ARRAY['TRIANGLE FAMILY MEDICINE', 'CHARLOTTE INTERNAL MED', 'RALEIGH URGENT CARE', 'GREENSBORO CLINIC', 'ASHEVILLE MEDICAL', 'WILMINGTON HEALTH', 'FAYETTEVILLE FAMILY', 'DURHAM PRIMARY CARE', 'CARY MEDICAL GROUP', 'CHAPEL HILL PHYSICIANS'])[((n - 1) % 10) + 1],
        'BILLED_AMOUNT', (((n % 50) + 10) * 10)::TEXT || '.00',
        'SERVICE_LOCATION', CASE WHEN n % 2 = 0 THEN 'OFFICE' ELSE 'CLINIC' END
    ),
    n
FROM core.dq_measure_results mr
JOIN core.dq_rules r ON r.id = mr.rule_id
JOIN core.job_runs jr ON jr.id = mr.job_run_id
JOIN core.tickets t ON t.id = jr.ticket_id
CROSS JOIN generate_series(1, 150) AS n
WHERE r.rule_id = 'COT-4-001-1'
  AND mr.status IN ('Failed', 'Flagged');

-- -----------------------------------------------------
-- PHARMACY CLAIMS (CRX) - NDC Code Errors
-- Measure: CRX-5-001-1 (NDC Code Validity)
-- -----------------------------------------------------

INSERT INTO core.errant_records (
    measure_result_id, record_key, file_id, line_number, segment_type,
    msis_id, claim_id, provider_id, service_date, failed_field, failed_value, expected_value,
    failure_reason, error_code, severity, context_fields, sample_order
)
SELECT
    mr.id,
    'NC-CRX-' || t.ticket_number || '-' || LPAD(n::TEXT, 5, '0'),
    NULL,
    2000 + (n * 150),
    'CLAIM-LINE',
    'NC90030' || LPAD(n::TEXT, 4, '0'),
    'CLM-RX-' || t.ticket_number || '-' || LPAD(n::TEXT, 5, '0'),
    '15678901' || LPAD((n % 100)::TEXT, 2, '0'),
    ('2025-01-' || LPAD(((n % 28) + 1)::TEXT, 2, '0'))::DATE,
    'NDC_CODE',
    CASE (n % 6)
        WHEN 0 THEN '99999999999'
        WHEN 1 THEN 'ABCD1234567'
        WHEN 2 THEN '1234567'
        WHEN 3 THEN '000000000000'
        WHEN 4 THEN '12345-6789-0'
        ELSE ''
    END,
    '11-digit numeric NDC code',
    CASE (n % 6)
        WHEN 0 THEN 'NDC code not found in reference data'
        WHEN 1 THEN 'Invalid NDC code format - contains letters'
        WHEN 2 THEN 'Invalid NDC code format - wrong length (7 digits)'
        WHEN 3 THEN 'Invalid NDC code - all zeros'
        WHEN 4 THEN 'Invalid NDC code format - contains dashes'
        ELSE 'Missing NDC code - required field is empty'
    END,
    CASE (n % 6)
        WHEN 0 THEN 'NDC_NOT_FOUND'
        WHEN 1 THEN 'NDC_NON_NUMERIC'
        WHEN 2 THEN 'NDC_WRONG_LENGTH'
        WHEN 3 THEN 'NDC_ALL_ZEROS'
        WHEN 4 THEN 'NDC_INVALID_FORMAT'
        ELSE 'NDC_MISSING'
    END,
    CASE (n % 3)
        WHEN 0 THEN 'High'
        WHEN 1 THEN 'Medium'
        ELSE 'Low'
    END,
    jsonb_build_object(
        'DRUG_NAME', (ARRAY['LISINOPRIL 10MG', 'METFORMIN 500MG', 'ATORVASTATIN 20MG', 'AMLODIPINE 5MG', 'OMEPRAZOLE 20MG', 'LOSARTAN 50MG', 'GABAPENTIN 300MG', 'SERTRALINE 50MG', 'LEVOTHYROXINE 50MCG', 'HYDROCHLOROTHIAZIDE 25MG'])[((n - 1) % 10) + 1],
        'QUANTITY', ((n % 90) + 30)::TEXT,
        'DAYS_SUPPLY', ((n % 90) + 1)::TEXT,
        'PHARMACY_NPI', '1567890' || LPAD(((n % 1000))::TEXT, 3, '0'),
        'PHARMACY_NAME', (ARRAY['CVS PHARMACY', 'WALGREENS', 'WALMART PHARMACY', 'RITE AID', 'PUBLIX PHARMACY', 'HARRIS TEETER', 'COSTCO PHARMACY', 'KROGER PHARMACY', 'TARGET PHARMACY', 'FOOD LION PHARMACY'])[((n - 1) % 10) + 1],
        'DISPENSED_AMOUNT', (((n % 100) + 5) * 2)::TEXT || '.99'
    ),
    n
FROM core.dq_measure_results mr
JOIN core.dq_rules r ON r.id = mr.rule_id
JOIN core.job_runs jr ON jr.id = mr.job_run_id
JOIN core.tickets t ON t.id = jr.ticket_id
CROSS JOIN generate_series(1, 120) AS n
WHERE r.rule_id = 'CRX-5-001-1'
  AND mr.status IN ('Failed', 'Flagged');

-- -----------------------------------------------------
-- PROVIDER FILE (PRV) - NPI Validity Errors
-- Measure: PRV-6-001-1 (NPI Validity)
-- -----------------------------------------------------

INSERT INTO core.errant_records (
    measure_result_id, record_key, file_id, line_number, segment_type,
    provider_id, failed_field, failed_value, expected_value,
    failure_reason, error_code, severity, context_fields, sample_order
)
SELECT
    mr.id,
    'NC-PRV-' || t.ticket_number || '-' || LPAD(n::TEXT, 5, '0'),
    NULL,
    1000 + (n * 100),
    'PROVIDER',
    'PRV-NC-' || LPAD(n::TEXT, 6, '0'),
    'NPI',
    CASE (n % 5)
        WHEN 0 THEN '123456789'
        WHEN 1 THEN '12345678901'
        WHEN 2 THEN 'ABCDEFGHIJ'
        WHEN 3 THEN '0000000000'
        ELSE ''
    END,
    '10-digit numeric NPI',
    CASE (n % 5)
        WHEN 0 THEN 'Invalid NPI format - wrong length (9 digits)'
        WHEN 1 THEN 'Invalid NPI format - wrong length (11 digits)'
        WHEN 2 THEN 'Invalid NPI format - contains non-numeric characters'
        WHEN 3 THEN 'Invalid NPI - all zeros'
        ELSE 'Missing NPI - required field is empty'
    END,
    CASE (n % 5)
        WHEN 0 THEN 'NPI_WRONG_LENGTH'
        WHEN 1 THEN 'NPI_WRONG_LENGTH'
        WHEN 2 THEN 'NPI_NON_NUMERIC'
        WHEN 3 THEN 'NPI_ALL_ZEROS'
        ELSE 'NPI_MISSING'
    END,
    'Critical',
    jsonb_build_object(
        'PROVIDER_NAME', (ARRAY['DR. JOHN SMITH', 'DR. SARAH JOHNSON', 'DR. MICHAEL WILLIAMS', 'DR. EMILY BROWN', 'DR. DAVID DAVIS', 'DR. JENNIFER MILLER', 'DR. ROBERT WILSON', 'DR. LISA MOORE', 'DR. JAMES TAYLOR', 'DR. AMANDA ANDERSON'])[((n - 1) % 10) + 1],
        'PROVIDER_TYPE', (ARRAY['MD', 'DO', 'NP', 'PA', 'DDS', 'DMD', 'PharmD', 'PT', 'OT', 'LCSW'])[((n - 1) % 10) + 1],
        'SPECIALTY', (ARRAY['FAMILY MEDICINE', 'INTERNAL MEDICINE', 'PEDIATRICS', 'CARDIOLOGY', 'ORTHOPEDICS', 'DERMATOLOGY', 'PSYCHIATRY', 'NEUROLOGY', 'ONCOLOGY', 'EMERGENCY MEDICINE'])[((n - 1) % 10) + 1],
        'STATE_LICENSE', 'NC-' || LPAD(((n * 7) % 100000)::TEXT, 6, '0'),
        'PRACTICE_ADDRESS', (ARRAY['123 MAIN ST', '456 OAK AVE', '789 PINE RD', '321 ELM BLVD', '654 MAPLE DR', '987 CEDAR LN', '147 BIRCH CT', '258 WILLOW WAY', '369 ASH PL', '741 SPRUCE TER'])[((n - 1) % 10) + 1] || ', ' || (ARRAY['RALEIGH', 'CHARLOTTE', 'GREENSBORO', 'DURHAM', 'WINSTON-SALEM', 'FAYETTEVILLE', 'CARY', 'WILMINGTON', 'HIGH POINT', 'ASHEVILLE'])[((n - 1) % 10) + 1] || ', NC'
    ),
    n
FROM core.dq_measure_results mr
JOIN core.dq_rules r ON r.id = mr.rule_id
JOIN core.job_runs jr ON jr.id = mr.job_run_id
JOIN core.tickets t ON t.id = jr.ticket_id
CROSS JOIN generate_series(1, 80) AS n
WHERE r.rule_id = 'PRV-6-001-1'
  AND mr.status IN ('Failed', 'Flagged');

-- -----------------------------------------------------
-- Also insert errant records for ALL Failed/Flagged measures
-- (generic records for any measure that doesn't have specific patterns)
-- -----------------------------------------------------

INSERT INTO core.errant_records (
    measure_result_id, record_key, file_id, line_number, segment_type,
    msis_id, failed_field, failed_value, expected_value,
    failure_reason, error_code, severity, context_fields, sample_order
)
SELECT
    mr.id,
    'NC-' || COALESCE(ft.code, 'GEN') || '-' || t.ticket_number || '-' || LPAD(n::TEXT, 5, '0'),
    NULL,
    1000 + (n * 100),
    'DATA-RECORD',
    'NC9999' || LPAD(n::TEXT, 5, '0'),
    r.name,
    'INVALID_VALUE_' || n,
    'Valid value per T-MSIS spec',
    'Value failed validation for ' || r.name,
    'ERR_' || UPPER(REPLACE(SUBSTRING(r.rule_id, 1, 3), '-', '_')) || '_' || LPAD(n::TEXT, 3, '0'),
    CASE (n % 3)
        WHEN 0 THEN 'Critical'
        WHEN 1 THEN 'High'
        ELSE 'Medium'
    END,
    jsonb_build_object(
        'RULE_ID', r.rule_id,
        'RULE_NAME', r.name,
        'MEASURE_VALUE', mr.measure_value,
        'THRESHOLD', mr.threshold_min_applied || '-' || mr.threshold_max_applied,
        'RECORD_INDEX', n
    ),
    n
FROM core.dq_measure_results mr
JOIN core.dq_rules r ON r.id = mr.rule_id
JOIN core.job_runs jr ON jr.id = mr.job_run_id
JOIN core.tickets t ON t.id = jr.ticket_id
LEFT JOIN core.file_types ft ON ft.id = r.file_type_id
CROSS JOIN generate_series(1, 50) AS n
WHERE mr.status IN ('Failed', 'Flagged')
  AND NOT EXISTS (
      SELECT 1 FROM core.errant_records er WHERE er.measure_result_id = mr.id
  );

-- -----------------------------------------------------
-- Update measure result errant counts to match actual records
-- -----------------------------------------------------

UPDATE core.dq_measure_results mr
SET errant_count = (
    SELECT COUNT(*) FROM core.errant_records er WHERE er.measure_result_id = mr.id
)
WHERE EXISTS (SELECT 1 FROM core.errant_records er WHERE er.measure_result_id = mr.id);

-- Clean up helper function
DROP FUNCTION IF EXISTS get_measure_result_id(TEXT);

-- Log results
DO $$
DECLARE
    v_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_count FROM core.errant_records;
    RAISE NOTICE 'Errant records seeded: % total records', v_count;
END $$;
