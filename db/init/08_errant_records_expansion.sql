-- =====================================================
-- TORCH: T-MSIS Outcome Review & Compliance Hub
-- 08 - Errant Records Expansion for Drill-Down Support
-- Supports storing up to 5000 error records per measure
-- =====================================================

SET search_path TO core, public;

-- -----------------------------------------------------
-- SCHEMA MIGRATION: Enhance errant_records table
-- -----------------------------------------------------

-- Add new columns if they don't exist
DO $$
BEGIN
    -- Add line_number for file position reference
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'errant_records'
        AND column_name = 'line_number'
    ) THEN
        ALTER TABLE core.errant_records ADD COLUMN line_number BIGINT;
        COMMENT ON COLUMN core.errant_records.line_number IS 'Line number in source file where error was found';
    END IF;

    -- Add segment_type for T-MSIS segment reference
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'errant_records'
        AND column_name = 'segment_type'
    ) THEN
        ALTER TABLE core.errant_records ADD COLUMN segment_type VARCHAR(50);
        COMMENT ON COLUMN core.errant_records.segment_type IS 'T-MSIS segment type (e.g., HEADER, DETAIL, CLAIM-LINE)';
    END IF;

    -- Add msis_id for beneficiary reference
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'errant_records'
        AND column_name = 'msis_id'
    ) THEN
        ALTER TABLE core.errant_records ADD COLUMN msis_id VARCHAR(50);
        COMMENT ON COLUMN core.errant_records.msis_id IS 'MSIS Identification Number for beneficiary tracking';
    END IF;

    -- Add claim_id for claim reference
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'errant_records'
        AND column_name = 'claim_id'
    ) THEN
        ALTER TABLE core.errant_records ADD COLUMN claim_id VARCHAR(100);
        COMMENT ON COLUMN core.errant_records.claim_id IS 'Claim ID for claims file records';
    END IF;

    -- Add provider_id for provider reference
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'errant_records'
        AND column_name = 'provider_id'
    ) THEN
        ALTER TABLE core.errant_records ADD COLUMN provider_id VARCHAR(100);
        COMMENT ON COLUMN core.errant_records.provider_id IS 'Provider ID (NPI or state-assigned) for provider tracking';
    END IF;

    -- Add service_date for temporal reference
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'errant_records'
        AND column_name = 'service_date'
    ) THEN
        ALTER TABLE core.errant_records ADD COLUMN service_date DATE;
        COMMENT ON COLUMN core.errant_records.service_date IS 'Service date associated with the errant record';
    END IF;

    -- Add error_code for categorization
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'errant_records'
        AND column_name = 'error_code'
    ) THEN
        ALTER TABLE core.errant_records ADD COLUMN error_code VARCHAR(50);
        COMMENT ON COLUMN core.errant_records.error_code IS 'Specific error code for categorization';
    END IF;

    -- Add expected_value for comparison
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'errant_records'
        AND column_name = 'expected_value'
    ) THEN
        ALTER TABLE core.errant_records ADD COLUMN expected_value TEXT;
        COMMENT ON COLUMN core.errant_records.expected_value IS 'Expected value for validation failures';
    END IF;

    -- Add severity for record-level severity
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'core'
        AND table_name = 'errant_records'
        AND column_name = 'severity'
    ) THEN
        ALTER TABLE core.errant_records ADD COLUMN severity VARCHAR(20) DEFAULT 'Medium';
        COMMENT ON COLUMN core.errant_records.severity IS 'Record-level severity (Critical, High, Medium, Low)';
    END IF;
END $$;

-- -----------------------------------------------------
-- PERFORMANCE INDEXES for drill-down queries
-- -----------------------------------------------------

-- Index for measure result lookup (primary access pattern)
CREATE INDEX IF NOT EXISTS idx_errant_records_measure_sample
ON core.errant_records(measure_result_id, sample_order);

-- Index for MSIS ID lookups (beneficiary drill-down)
CREATE INDEX IF NOT EXISTS idx_errant_records_msis
ON core.errant_records(msis_id) WHERE msis_id IS NOT NULL;

-- Index for claim ID lookups (claims drill-down)
CREATE INDEX IF NOT EXISTS idx_errant_records_claim
ON core.errant_records(claim_id) WHERE claim_id IS NOT NULL;

-- Index for provider ID lookups (provider drill-down)
CREATE INDEX IF NOT EXISTS idx_errant_records_provider
ON core.errant_records(provider_id) WHERE provider_id IS NOT NULL;

-- Index for failed field filtering
CREATE INDEX IF NOT EXISTS idx_errant_records_field
ON core.errant_records(measure_result_id, failed_field);

-- Index for severity filtering
CREATE INDEX IF NOT EXISTS idx_errant_records_severity
ON core.errant_records(measure_result_id, severity);

-- Index for segment type filtering
CREATE INDEX IF NOT EXISTS idx_errant_records_segment
ON core.errant_records(measure_result_id, segment_type) WHERE segment_type IS NOT NULL;

-- -----------------------------------------------------
-- COMMENTS for documentation
-- -----------------------------------------------------

COMMENT ON TABLE core.errant_records IS
'Stores detailed error records from DQ measure failures. Supports up to 5000 records per measure for drill-down analysis.';

COMMENT ON COLUMN core.errant_records.record_key IS
'Unique identifier for the source record (e.g., MSIS-ID + Claim-ID combination)';

COMMENT ON COLUMN core.errant_records.context_fields IS
'JSON object containing additional context fields from the source record for display in drill-down';

COMMENT ON COLUMN core.errant_records.sample_order IS
'Order of the record in the sample (1-5000). Used for pagination in drill-down views';
