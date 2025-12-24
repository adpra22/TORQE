/**
 * Validation Routes
 * Handles file validation pipeline for T-MSIS submissions
 */

import { Router, Request, Response } from 'express';
import { query, queryOne } from '../db/client.js';
import { authenticateToken } from '../middleware/auth.js';
import {
  runValidationPipeline,
  storeValidationResults,
  ValidationPipelineResult
} from '../services/validation.js';
import type { ApiResponse } from '../types/index.js';

const router = Router();

/**
 * POST /api/submissions/:id/validate
 * Trigger validation pipeline for a submission
 */
router.post('/:id/validate', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Get ticket
    const ticket = await queryOne<{
      id: string;
      status: string;
      submission_type: string;
    }>(`
      SELECT id, status, submission_type
      FROM core.tickets
      WHERE id::text = $1 OR ticket_number = $1
    `, [id]);

    if (!ticket) {
      res.status(404).json({
        success: false,
        error: 'Submission not found'
      } as ApiResponse<null>);
      return;
    }

    // Allow validation for submitted, validating, validation_failed, and processing status
    const allowedStatuses = ['submitted', 'validating', 'validation_failed', 'processing'];
    if (!allowedStatuses.includes(ticket.status)) {
      res.status(400).json({
        success: false,
        error: `Cannot validate submission in '${ticket.status}' status. Submit the submission first.`
      } as ApiResponse<null>);
      return;
    }

    // Clear old validation results before re-validating
    // Always clear to prevent duplicate entries on rerun
    await query(`
      DELETE FROM core.validation_check_results
      WHERE validation_result_id IN (
        SELECT vr.id FROM core.validation_results vr
        JOIN core.files f ON f.id = vr.file_id
        WHERE f.ticket_id = $1
      )
    `, [ticket.id]);

    await query(`
      DELETE FROM core.validation_results
      WHERE file_id IN (SELECT id FROM core.files WHERE ticket_id = $1)
    `, [ticket.id]);

    // Update status to validating
    await query(`
      UPDATE core.tickets
      SET status = 'validating', validation_started_at = NOW(), updated_at = NOW()
      WHERE id = $1
    `, [ticket.id]);

    // Run validation pipeline
    const result = await runValidationPipeline(ticket.id);

    // Store results in database
    await storeValidationResults(ticket.id, result);

    // If validation passed, proceed to processing (or leave for DQ to start)
    if (result.status === 'passed' || result.status === 'warning') {
      await query(`
        UPDATE core.tickets
        SET status = 'processing', validation_completed_at = NOW(), updated_at = NOW()
        WHERE id = $1
      `, [ticket.id]);
    } else {
      // Validation failed - keep in failed status
      await query(`
        UPDATE core.tickets
        SET status = 'validation_failed', validation_completed_at = NOW(), updated_at = NOW()
        WHERE id = $1
      `, [ticket.id]);
    }

    // Transform result to match UI expected format
    const transformedFileValidations = result.file_validations.map(fv => {
      const primaryFailed = fv.primary_checks.filter(c => c.status === 'failed').length;
      const primaryWarning = fv.primary_checks.filter(c => c.status === 'warning').length;
      const primaryPassed = fv.primary_checks.filter(c => c.status === 'passed').length;

      const secondaryFailed = fv.secondary_checks.filter(c => c.status === 'failed').length;
      const secondaryWarning = fv.secondary_checks.filter(c => c.status === 'warning').length;
      const secondaryPassed = fv.secondary_checks.filter(c => c.status === 'passed').length;

      return {
        file_id: fv.file_id,
        file_type_code: fv.file_type_code,
        file_type_name: fv.file_type_code,
        original_filename: fv.original_filename,
        record_count: 0,
        file_status: fv.status,
        primary: {
          status: primaryFailed > 0 ? 'failed' : primaryWarning > 0 ? 'warning' : 'passed',
          checks_total: fv.primary_checks.length,
          checks_passed: primaryPassed,
          checks_failed: primaryFailed,
          checks_warning: primaryWarning,
          checks: fv.primary_checks
        },
        secondary: {
          status: secondaryFailed > 0 ? 'failed' : secondaryWarning > 0 ? 'warning' : 'passed',
          checks_total: fv.secondary_checks.length,
          checks_passed: secondaryPassed,
          checks_failed: secondaryFailed,
          checks_warning: secondaryWarning,
          checks: fv.secondary_checks
        }
      };
    });

    const transformedResult = {
      ticket_id: result.ticket_id,
      ticket_number: ticket.id,
      status: result.status,
      current_stage: result.current_stage,
      validation_started_at: new Date().toISOString(),
      validation_completed_at: new Date().toISOString(),
      completeness: result.completeness,
      file_validations: transformedFileValidations,
      summary: result.summary
    };

    res.json({
      success: true,
      data: transformedResult,
      message: result.status === 'passed'
        ? 'Validation completed successfully'
        : result.status === 'warning'
        ? 'Validation completed with warnings'
        : 'Validation failed - please fix issues and resubmit'
    });

  } catch (error) {
    console.error('Validation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to run validation pipeline'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/submissions/:id/validation-status
 * Get current validation status and results
 */
router.get('/:id/validation-status', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Get ticket with validation info
    const ticket = await queryOne<{
      id: string;
      ticket_number: string;
      status: string;
      submission_type: string;
      state_code: string;
      environment: string;
      reporting_period_from: Date;
      validation_started_at: Date | null;
      validation_completed_at: Date | null;
    }>(`
      SELECT id, ticket_number, status, submission_type, state_code, environment,
             reporting_period_from, validation_started_at, validation_completed_at
      FROM core.tickets
      WHERE id::text = $1 OR ticket_number = $1
    `, [id]);

    if (!ticket) {
      res.status(404).json({
        success: false,
        error: 'Submission not found'
      } as ApiResponse<null>);
      return;
    }

    // Get files with their validation results
    const filesWithValidation = await query<{
      file_id: string;
      file_type_code: string;
      file_type_name: string;
      original_filename: string;
      record_count: number;
      file_status: string;
      primary_status: string | null;
      primary_checks_total: number | null;
      primary_checks_passed: number | null;
      primary_checks_failed: number | null;
      primary_checks_warning: number | null;
      secondary_status: string | null;
      secondary_checks_total: number | null;
      secondary_checks_passed: number | null;
      secondary_checks_failed: number | null;
      secondary_checks_warning: number | null;
    }>(`
      SELECT
        f.id as file_id,
        ft.code as file_type_code,
        ft.name as file_type_name,
        f.original_filename,
        f.record_count,
        f.status as file_status,
        vr_primary.status as primary_status,
        vr_primary.checks_total as primary_checks_total,
        vr_primary.checks_passed as primary_checks_passed,
        vr_primary.checks_failed as primary_checks_failed,
        vr_primary.checks_warning as primary_checks_warning,
        vr_secondary.status as secondary_status,
        vr_secondary.checks_total as secondary_checks_total,
        vr_secondary.checks_passed as secondary_checks_passed,
        vr_secondary.checks_failed as secondary_checks_failed,
        vr_secondary.checks_warning as secondary_checks_warning
      FROM core.files f
      JOIN core.file_types ft ON ft.id = f.file_type_id
      LEFT JOIN core.validation_results vr_primary ON vr_primary.file_id = f.id
        AND vr_primary.stage_id = (SELECT id FROM core.validation_stages WHERE code = 'primary')
      LEFT JOIN core.validation_results vr_secondary ON vr_secondary.file_id = f.id
        AND vr_secondary.stage_id = (SELECT id FROM core.validation_stages WHERE code = 'secondary')
      WHERE f.ticket_id = $1
      ORDER BY ft.display_order
    `, [ticket.id]);

    // Get validation check details for each file
    const fileValidations = await Promise.all(filesWithValidation.map(async (file) => {
      // Get primary stage check results
      const primaryChecks = await query<{
        rule_code: string;
        rule_name: string;
        status: string;
        expected_value: string;
        actual_value: string;
        message: string;
      }>(`
        SELECT r.rule_code, r.name as rule_name, vcr.status,
               vcr.expected_value, vcr.actual_value, vcr.message
        FROM core.validation_check_results vcr
        JOIN core.validation_rules r ON r.id = vcr.rule_id
        JOIN core.validation_results vres ON vres.id = vcr.validation_result_id
        JOIN core.validation_stages vs ON vs.id = vres.stage_id
        WHERE vres.file_id = $1 AND vs.code = 'primary'
        ORDER BY r.id
      `, [file.file_id]);

      // Get secondary stage check results
      const secondaryChecks = await query<{
        rule_code: string;
        rule_name: string;
        status: string;
        expected_value: string;
        actual_value: string;
        message: string;
      }>(`
        SELECT r.rule_code, r.name as rule_name, vcr.status,
               vcr.expected_value, vcr.actual_value, vcr.message
        FROM core.validation_check_results vcr
        JOIN core.validation_rules r ON r.id = vcr.rule_id
        JOIN core.validation_results vres ON vres.id = vcr.validation_result_id
        JOIN core.validation_stages vs ON vs.id = vres.stage_id
        WHERE vres.file_id = $1 AND vs.code = 'secondary'
        ORDER BY r.id
      `, [file.file_id]);

      return {
        file_id: file.file_id,
        file_type_code: file.file_type_code,
        file_type_name: file.file_type_name,
        original_filename: file.original_filename,
        record_count: file.record_count,
        file_status: file.file_status,
        primary: {
          status: file.primary_status || 'pending',
          checks_total: file.primary_checks_total || 0,
          checks_passed: file.primary_checks_passed || 0,
          checks_failed: file.primary_checks_failed || 0,
          checks_warning: file.primary_checks_warning || 0,
          checks: primaryChecks.map(c => ({
            rule_code: c.rule_code,
            rule_name: c.rule_name,
            status: c.status,
            expected: c.expected_value,
            actual: c.actual_value,
            message: c.message
          }))
        },
        secondary: {
          status: file.secondary_status || 'pending',
          checks_total: file.secondary_checks_total || 0,
          checks_passed: file.secondary_checks_passed || 0,
          checks_failed: file.secondary_checks_failed || 0,
          checks_warning: file.secondary_checks_warning || 0,
          checks: secondaryChecks.map(c => ({
            rule_code: c.rule_code,
            rule_name: c.rule_name,
            status: c.status,
            expected: c.expected_value,
            actual: c.actual_value,
            message: c.message
          }))
        }
      };
    }));

    // Calculate file completeness
    const ALL_FILE_TYPES = ['ELG', 'CLT', 'CIP', 'COT', 'CRX', 'MCR', 'PRV', 'TPL', 'FTX'];
    const uploadedTypes = new Set(filesWithValidation.map(f => f.file_type_code));
    const missingFiles = ticket.submission_type === 'full'
      ? ALL_FILE_TYPES.filter(ft => !uploadedTypes.has(ft))
      : [];

    // Calculate validation pipeline status
    const hasValidation = ticket.validation_started_at !== null;
    const validationComplete = ticket.validation_completed_at !== null;

    // Determine current stage and overall status
    let pipelineStatus: 'pending' | 'running' | 'passed' | 'failed' | 'warning' = 'pending';
    let currentStage = 'pending';

    if (hasValidation) {
      if (validationComplete) {
        const hasFailedFiles = fileValidations.some(
          f => f.primary.status === 'failed' || f.secondary.status === 'failed'
        );
        const hasWarningFiles = fileValidations.some(
          f => f.primary.status === 'warning' || f.secondary.status === 'warning'
        );

        if (missingFiles.length > 0 && ticket.submission_type === 'full') {
          pipelineStatus = 'failed';
          currentStage = 'completeness';
        } else if (hasFailedFiles) {
          pipelineStatus = 'failed';
          currentStage = 'secondary';
        } else if (hasWarningFiles) {
          pipelineStatus = 'warning';
          currentStage = 'completed';
        } else {
          pipelineStatus = 'passed';
          currentStage = 'completed';
        }
      } else {
        pipelineStatus = 'running';
        currentStage = 'primary';
      }
    }

    // Calculate summary
    let totalChecks = 0;
    let passedChecks = 0;
    let failedChecks = 0;
    let warningChecks = 0;

    fileValidations.forEach(fv => {
      totalChecks += fv.primary.checks_total + fv.secondary.checks_total;
      passedChecks += fv.primary.checks_passed + fv.secondary.checks_passed;
      failedChecks += fv.primary.checks_failed + fv.secondary.checks_failed;
      warningChecks += fv.primary.checks_warning + fv.secondary.checks_warning;
    });

    res.json({
      success: true,
      data: {
        ticket_id: ticket.id,
        ticket_number: ticket.ticket_number,
        status: pipelineStatus,
        current_stage: currentStage,
        validation_started_at: ticket.validation_started_at,
        validation_completed_at: ticket.validation_completed_at,
        completeness: {
          status: missingFiles.length === 0 ? 'passed' : 'failed',
          expected_count: ticket.submission_type === 'full' ? 9 : uploadedTypes.size,
          actual_count: uploadedTypes.size,
          missing_files: missingFiles,
          message: missingFiles.length === 0
            ? `${uploadedTypes.size} file(s) uploaded`
            : `Missing files: ${missingFiles.join(', ')}`
        },
        file_validations: fileValidations,
        summary: {
          total_checks: totalChecks,
          passed: passedChecks,
          failed: failedChecks,
          warnings: warningChecks
        }
      }
    });

  } catch (error) {
    console.error('Get validation status error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get validation status'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/submissions/:id/validation-stages
 * Get validation stages configuration
 */
router.get('/:id/validation-stages', authenticateToken, async (req: Request, res: Response) => {
  try {
    const stages = await query<{
      id: string;
      code: string;
      name: string;
      stage_order: number;
      is_blocking: boolean;
    }>(`
      SELECT id, code, name, stage_order, is_blocking
      FROM core.validation_stages
      ORDER BY stage_order
    `);

    res.json({
      success: true,
      data: stages
    });

  } catch (error) {
    console.error('Get validation stages error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get validation stages'
    } as ApiResponse<null>);
  }
});

export default router;
