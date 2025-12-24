-- =====================================================
-- Migration 001: Add header_content column to files table
--
-- Run this script to update an existing database
-- This is safe to run multiple times (idempotent)
-- =====================================================

-- Add header_content column to core.files table if it doesn't exist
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
        RAISE NOTICE 'Added header_content column to core.files table';
    ELSE
        RAISE NOTICE 'header_content column already exists in core.files table';
    END IF;
END $$;

-- Verify the column was added
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'core'
AND table_name = 'files'
AND column_name = 'header_content';
