-- =====================================================
-- TORCH: T-MSIS Outcome Review & Compliance Hub
-- 01 - Create Schemas
-- =====================================================

-- Enable extensions (pgcrypto provides gen_random_uuid() in older PG versions, built-in since PG 13)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create schemas
CREATE SCHEMA IF NOT EXISTS core;
CREATE SCHEMA IF NOT EXISTS analytics;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS staging;
CREATE SCHEMA IF NOT EXISTS config;

-- Set default search path
ALTER DATABASE torch_db SET search_path TO core, config, analytics, audit, staging, public;

-- Grant usage on schemas
GRANT USAGE ON SCHEMA core TO torch_admin;
GRANT USAGE ON SCHEMA analytics TO torch_admin;
GRANT USAGE ON SCHEMA audit TO torch_admin;
GRANT USAGE ON SCHEMA staging TO torch_admin;
GRANT USAGE ON SCHEMA config TO torch_admin;

-- Schemas created successfully
