import { Router, Request, Response } from 'express';
import { query, queryOne } from '../db/client.js';
import { authenticateToken, requirePageAccess, requireActionAccess } from '../middleware/auth.js';
import { runValidationPipeline, storeValidationResults } from '../services/validation.js';
import type { Ticket, File, Alert, DQMeasureResult, ApiResponse, PaginatedResponse } from '../types/index.js';

const router = Router();

/**
 * GET /api/submissions
 * Get list of submissions with pagination and filtering
 */
router.get('/', authenticateToken, async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      pageSize = '20',
      status,
      environment,
      state,
      search
    } = req.query;

    const pageNum = parseInt(page as string);
    const size = Math.min(parseInt(pageSize as string), 100);
    const offset = (pageNum - 1) * size;

    // Build WHERE clause
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    let paramIndex = 1;

    // Check if user has data scope restrictions
    if (!req.user?.isSuperUser) {
      const scopeResult = await queryOne<{ scope_type: string; scope_filter: any }>(`
        SELECT scope_type, scope_filter
        FROM config.role_data_scopes
        WHERE role_id = (SELECT role_id FROM core.users WHERE id = $1)
        AND entity_type = 'ticket'
        AND is_active = TRUE
      `, [req.user?.userId]);

      if (scopeResult?.scope_type === 'own') {
        conditions.push(`t.submitted_by = $${paramIndex++}`);
        params.push(req.user?.userId);
      }
    }

    if (status) {
      conditions.push(`t.status = $${paramIndex++}`);
      params.push(status);
    }

    if (environment) {
      conditions.push(`t.environment = $${paramIndex++}`);
      params.push(environment);
    }

    if (state) {
      conditions.push(`t.state_code = $${paramIndex++}`);
      params.push(state);
    }

    if (search) {
      conditions.push(`(t.ticket_number ILIKE $${paramIndex} OR t.period_display ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Get total count
    const countResult = await queryOne<{ count: string }>(`
      SELECT COUNT(*) as count
      FROM core.tickets t
      WHERE ${whereClause}
    `, params);

    const total = parseInt(countResult?.count || '0');

    // Get submissions
    const submissions = await query<Ticket>(`
      SELECT
        t.id, t.ticket_number, t.state_code, t.reporting_period_from, t.reporting_period_to,
        t.period_display, t.environment, t.submission_type, t.sequence_number,
        t.status, t.expected_file_count, t.actual_file_count, t.total_records,
        t.quality_score, t.total_measures, t.passed_measures, t.flagged_measures,
        t.failed_measures, t.submitted_at, t.notes, t.created_at, t.updated_at,
        u.id as submitted_by_id,
        u.full_name as submitted_by_name,
        u.email as submitted_by_email
      FROM core.tickets t
      LEFT JOIN core.users u ON u.id = t.submitted_by
      WHERE ${whereClause}
      ORDER BY t.created_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex}
    `, [...params, size, offset]);

    res.json({
      success: true,
      data: {
        data: submissions,
        total,
        page: pageNum,
        pageSize: size,
        totalPages: Math.ceil(total / size)
      }
    } as ApiResponse<PaginatedResponse<Ticket>>);
  } catch (error) {
    console.error('Get submissions error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/submissions/:id
 * Get submission detail by ID or ticket number
 */
router.get('/:id', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Get ticket
    const ticket = await queryOne<Ticket>(`
      SELECT
        t.id, t.ticket_number, t.state_code, t.reporting_period_from, t.reporting_period_to,
        t.period_display, t.environment, t.submission_type, t.sequence_number,
        t.status, t.expected_file_count, t.actual_file_count, t.total_records,
        t.quality_score, t.total_measures, t.passed_measures, t.flagged_measures,
        t.failed_measures, t.submitted_at, t.validation_started_at,
        t.validation_completed_at, t.dq_started_at, t.dq_completed_at,
        t.notes, t.created_at, t.updated_at,
        u.id as submitted_by_id,
        u.full_name as submitted_by_name,
        u.email as submitted_by_email
      FROM core.tickets t
      LEFT JOIN core.users u ON u.id = t.submitted_by
      WHERE t.id::text = $1 OR t.ticket_number = $1
    `, [id]);

    if (!ticket) {
      res.status(404).json({
        success: false,
        error: 'Submission not found'
      } as ApiResponse<null>);
      return;
    }

    // Check access for non-super users
    if (!req.user?.isSuperUser) {
      const scopeResult = await queryOne<{ scope_type: string }>(`
        SELECT scope_type
        FROM config.role_data_scopes
        WHERE role_id = (SELECT role_id FROM core.users WHERE id = $1)
        AND entity_type = 'ticket'
        AND is_active = TRUE
      `, [req.user?.userId]);

      if (scopeResult?.scope_type === 'own' && ticket.submitted_by_id !== req.user?.userId) {
        res.status(403).json({
          success: false,
          error: 'Access denied to this submission'
        } as ApiResponse<null>);
        return;
      }
    }

    // Get files
    const files = await query<File>(`
      SELECT
        f.id, f.ticket_id, f.file_type_id,
        ft.code as file_type_code, ft.name as file_type_name, ft.full_name as file_type_full_name,
        f.original_filename, f.tmsis_filename, f.blob_uri,
        f.file_size, f.status, f.record_count,
        f.errors_critical, f.errors_high, f.errors_medium, f.errors_low,
        f.upload_method, f.uploaded_at
      FROM core.files f
      JOIN core.file_types ft ON ft.id = f.file_type_id
      WHERE f.ticket_id = $1
      ORDER BY ft.display_order
    `, [ticket.id]);

    // Get alerts
    const alerts = await query<Alert>(`
      SELECT id, ticket_id, file_id, alert_type, severity, title, message, status, created_at
      FROM core.alerts
      WHERE ticket_id = $1
      ORDER BY created_at DESC
    `, [ticket.id]);

    // Get latest job run
    const jobRun = await queryOne<{ id: string; status: string; run_number: number }>(`
      SELECT id, status, run_number
      FROM core.job_runs
      WHERE ticket_id = $1
      ORDER BY run_number DESC
      LIMIT 1
    `, [ticket.id]);

    // Get DQ measure results if job run exists
    let measureResults: DQMeasureResult[] = [];
    if (jobRun) {
      measureResults = await query<DQMeasureResult>(`
        SELECT
          mr.id, mr.rule_id, r.rule_id as rule_code, r.name as rule_name,
          mr.numerator, mr.denominator, mr.measure_value,
          mr.threshold_min_applied as threshold_min,
          mr.threshold_max_applied as threshold_max,
          mr.status, mr.errant_count
        FROM core.dq_measure_results mr
        JOIN core.dq_rules r ON r.id = mr.rule_id
        WHERE mr.job_run_id = $1
        ORDER BY
          CASE mr.status
            WHEN 'Failed' THEN 1
            WHEN 'Flagged' THEN 2
            ELSE 3
          END,
          mr.measure_value DESC
      `, [jobRun.id]);
    }

    // Log page access
    await query(`
      INSERT INTO audit.page_access_log (user_id, page_code, route_path, route_params, access_granted, ip_address)
      VALUES ($1, 'submissions.detail', '/submissions/:id', $2, TRUE, $3)
    `, [req.user?.userId, JSON.stringify({ id }), req.ip]);

    res.json({
      success: true,
      data: {
        ...ticket,
        files,
        alerts,
        jobRun,
        measureResults
      }
    });
  } catch (error) {
    console.error('Get submission detail error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * POST /api/submissions
 * Create a new submission
 */
router.post('/', authenticateToken, requireActionAccess('submission.create'), async (req: Request, res: Response) => {
  try {
    const {
      state_code,
      reporting_period_from,
      reporting_period_to,
      period_display,
      environment = 'T',
      submission_type = 'full',
      notes
    } = req.body;

    if (!state_code || !reporting_period_from) {
      res.status(400).json({
        success: false,
        error: 'State code and reporting period (from) are required'
      } as ApiResponse<null>);
      return;
    }

    // Parse period dates directly from string to avoid timezone issues
    // Format expected: YYYY-MM-DD
    const [fromYear, fromMonth] = reporting_period_from.split('-').map(Number);

    // Parse to period if provided, otherwise auto-populate from from_period (single month)
    let toYear: number | null = null;
    let toMonth: number | null = null;
    if (reporting_period_to) {
      const [toYearParsed, toMonthParsed] = reporting_period_to.split('-').map(Number);
      toYear = toYearParsed;
      toMonth = toMonthParsed;
    } else {
      // Auto-populate: single month scenario - to period equals from period
      toYear = fromYear;
      toMonth = fromMonth;
    }

    // Generate ticket number with proper format
    // Single month: {Env}_{State}_{YYYYMM}_{Seq}
    // Date range: {Env}_{State}_{fromYYYYMM}_{toYYYYMM}_{Seq}
    const ticketNumber = await queryOne<{ ticket_number: string }>(`
      SELECT core.generate_ticket_number($1, $2, $3, $4, $5, $6) as ticket_number
    `, [environment, state_code, fromYear, fromMonth, toYear, toMonth]);

    // Find or create submission group (based on from period and environment)
    const groupKey = `${state_code}|${fromYear}-${String(fromMonth).padStart(2, '0')}|${environment}`;

    let submissionGroup = await queryOne<{ id: string; expected_next_sequence: number }>(`
      SELECT id, expected_next_sequence
      FROM core.submission_groups
      WHERE group_key = $1
    `, [groupKey]);

    if (!submissionGroup) {
      submissionGroup = await queryOne<{ id: string; expected_next_sequence: number }>(`
        INSERT INTO core.submission_groups (group_key, state_code, period_year, period_month, environment)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, expected_next_sequence
      `, [groupKey, state_code, fromYear, fromMonth, environment]);
    }

    // Create ticket
    const ticket = await queryOne<Ticket>(`
      INSERT INTO core.tickets (
        ticket_number, submission_group_id, state_code, reporting_period_from, reporting_period_to,
        period_display, environment, submission_type, sequence_number,
        status, submitted_by, notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'draft', $10, $11)
      RETURNING *
    `, [
      ticketNumber?.ticket_number,
      submissionGroup?.id,
      state_code,
      reporting_period_from,
      reporting_period_to || null,
      period_display,
      environment,
      submission_type,
      submissionGroup?.expected_next_sequence || 1,
      req.user?.userId,
      notes
    ]);

    // Log action
    await query(`
      INSERT INTO audit.action_execution_log (
        user_id, action_code, page_code, execution_granted,
        target_entity_type, target_entity_id, response_status, ip_address
      )
      VALUES ($1, 'submission.create', 'submissions.new', TRUE, 'ticket', $2, 'success', $3)
    `, [req.user?.userId, ticket?.id, req.ip]);

    res.status(201).json({
      success: true,
      data: ticket,
      message: 'Submission created successfully'
    } as ApiResponse<Ticket>);
  } catch (error) {
    console.error('Create submission error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * PATCH /api/submissions/:id/submit
 * Submit a draft submission for pre-DQ validation
 * Workflow: draft → validating → (if passes) submitted OR (if fails) validation_failed
 *
 * Accepts optional file metadata in request body - files are created in the same transaction
 * This eliminates the need for a separate file upload step
 */
router.patch('/:id/submit', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { files: fileList, selectedMonths } = req.body as {
      files?: Array<{
        file_type_code: string;
        original_filename: string;
        file_size?: number;
      }>;
      selectedMonths?: string[];  // YYYYMM format for multi-month submissions
    };

    const ticket = await queryOne<Ticket>(`
      SELECT * FROM core.tickets
      WHERE (id::text = $1 OR ticket_number = $1) AND status = 'draft'
    `, [id]);

    if (!ticket) {
      res.status(404).json({
        success: false,
        error: 'Draft submission not found'
      } as ApiResponse<null>);
      return;
    }

    // Check if user owns this submission or is admin
    if (!req.user?.isSuperUser && ticket.submitted_by_id !== req.user?.userId) {
      res.status(403).json({
        success: false,
        error: 'Access denied'
      } as ApiResponse<null>);
      return;
    }

    // If file metadata is provided, create file records first
    if (fileList && Array.isArray(fileList) && fileList.length > 0) {
      // Get file type IDs
      const fileTypes = await query<{ id: string; code: string }>(`
        SELECT id, code FROM core.file_types
      `);
      const fileTypeMap = new Map(fileTypes.map(ft => [ft.code, ft.id]));

      // Clear any existing files for this ticket (in case of re-submission)
      await query(`DELETE FROM core.files WHERE ticket_id = $1`, [ticket.id]);

      // Insert new files
      for (const fileData of fileList) {
        const fileTypeId = fileTypeMap.get(fileData.file_type_code);
        if (!fileTypeId) continue;

        // Generate mock blob URI for the file
        const mockBlobUri = `https://tmsisstore.blob.core.windows.net/uploads/${ticket.ticket_number}/${fileData.original_filename}`;

        await query(`
          INSERT INTO core.files (
            ticket_id, file_type_id, original_filename, tmsis_filename, blob_uri,
            file_size, status, record_count, upload_method, uploaded_at
          ) VALUES ($1, $2, $3, $4, $5, $6, 'uploaded', $7, 'direct', NOW())
        `, [
          ticket.id,
          fileTypeId,
          fileData.original_filename,
          fileData.original_filename,
          mockBlobUri,
          fileData.file_size || 0,
          Math.floor(Math.random() * 50000) + 10000  // Mock record count
        ]);
      }

      // Update ticket file count
      await query(`
        UPDATE core.tickets
        SET actual_file_count = $2, updated_at = NOW()
        WHERE id = $1
      `, [ticket.id, fileList.length]);
    }

    // Update status to 'validating' and start validation
    await query(`
      UPDATE core.tickets
      SET status = 'validating', submitted_at = NOW(), validation_started_at = NOW(), updated_at = NOW()
      WHERE id = $1
    `, [ticket.id]);

    // Run validation pipeline with selected months for multi-month submissions
    const validationResult = await runValidationPipeline(ticket.id, selectedMonths);

    // Store validation results in database
    await storeValidationResults(ticket.id, validationResult);

    // Update status based on validation result
    let finalStatus: string;
    let message: string;

    if (validationResult.status === 'passed') {
      finalStatus = 'submitted';
      message = 'Pre-DQ validation passed. Submission ready for DQ processing.';
    } else if (validationResult.status === 'warning') {
      finalStatus = 'submitted';
      message = 'Pre-DQ validation completed with warnings. Submission ready for DQ processing.';
    } else {
      finalStatus = 'validation_failed';
      message = 'Pre-DQ validation failed. Please fix the issues and resubmit.';
    }

    const updatedTicket = await queryOne<Ticket>(`
      UPDATE core.tickets
      SET status = $2, validation_completed_at = NOW(), updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `, [ticket.id, finalStatus]);

    // Transform validation result to match UI expected format
    const transformedFileValidations = validationResult.file_validations.map(fv => {
      const primaryFailed = fv.primary_checks.filter(c => c.status === 'failed').length;
      const primaryWarning = fv.primary_checks.filter(c => c.status === 'warning').length;
      const primaryPassed = fv.primary_checks.filter(c => c.status === 'passed').length;

      const secondaryFailed = fv.secondary_checks.filter(c => c.status === 'failed').length;
      const secondaryWarning = fv.secondary_checks.filter(c => c.status === 'warning').length;
      const secondaryPassed = fv.secondary_checks.filter(c => c.status === 'passed').length;

      return {
        file_id: fv.file_id,
        file_type_code: fv.file_type_code,
        file_type_name: fv.file_type_code, // Will be filled by actual name if needed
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

    const transformedValidation = {
      ticket_id: validationResult.ticket_id,
      ticket_number: ticket.ticket_number,
      status: validationResult.status,
      current_stage: validationResult.current_stage,
      validation_started_at: new Date().toISOString(),
      validation_completed_at: new Date().toISOString(),
      completeness: validationResult.completeness,
      file_validations: transformedFileValidations,
      summary: validationResult.summary
    };

    res.json({
      success: true,
      data: {
        ticket: updatedTicket,
        validation: transformedValidation
      },
      message
    });
  } catch (error) {
    console.error('Submit submission error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * DELETE /api/submissions/:id/files/:fileId
 * Delete a file from a submission (only allowed for draft or validation_failed status)
 */
router.delete('/:id/files/:fileId', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id, fileId } = req.params;

    // Get ticket
    const ticket = await queryOne<{ id: string; status: string; submitted_by: string }>(`
      SELECT id, status, submitted_by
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

    // Only allow file deletion for draft or validation_failed status
    if (!['draft', 'validation_failed'].includes(ticket.status)) {
      res.status(400).json({
        success: false,
        error: `Cannot delete files from submission in '${ticket.status}' status`
      } as ApiResponse<null>);
      return;
    }

    // Check if user owns this submission or is admin
    if (!req.user?.isSuperUser && ticket.submitted_by !== req.user?.userId) {
      res.status(403).json({
        success: false,
        error: 'Access denied'
      } as ApiResponse<null>);
      return;
    }

    // Verify file belongs to this ticket
    const file = await queryOne<{ id: string }>(`
      SELECT id FROM core.files
      WHERE id::text = $1 AND ticket_id = $2
    `, [fileId, ticket.id]);

    if (!file) {
      res.status(404).json({
        success: false,
        error: 'File not found in this submission'
      } as ApiResponse<null>);
      return;
    }

    // Delete validation results for this file first
    await query(`
      DELETE FROM core.validation_check_results
      WHERE validation_result_id IN (
        SELECT id FROM core.validation_results WHERE file_id = $1
      )
    `, [fileId]);

    await query(`
      DELETE FROM core.validation_results WHERE file_id = $1
    `, [fileId]);

    // Delete the file
    await query(`DELETE FROM core.files WHERE id = $1`, [fileId]);

    // Update ticket file count
    await query(`
      UPDATE core.tickets
      SET actual_file_count = (SELECT COUNT(*) FROM core.files WHERE ticket_id = $1),
          updated_at = NOW()
      WHERE id = $1
    `, [ticket.id]);

    res.json({
      success: true,
      message: 'File deleted successfully'
    });
  } catch (error) {
    console.error('Delete file error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * PATCH /api/submissions/:id/reset-to-draft
 * Reset a validation_failed submission back to draft status to allow re-uploading
 */
router.patch('/:id/reset-to-draft', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const ticket = await queryOne<Ticket>(`
      SELECT * FROM core.tickets
      WHERE (id::text = $1 OR ticket_number = $1) AND status = 'validation_failed'
    `, [id]);

    if (!ticket) {
      res.status(404).json({
        success: false,
        error: 'Submission not found or not in validation_failed status'
      } as ApiResponse<null>);
      return;
    }

    // Check if user owns this submission or is admin
    if (!req.user?.isSuperUser && ticket.submitted_by_id !== req.user?.userId) {
      res.status(403).json({
        success: false,
        error: 'Access denied'
      } as ApiResponse<null>);
      return;
    }

    // Clear validation results for all files in this ticket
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

    // Reset ticket status to draft
    const updatedTicket = await queryOne<Ticket>(`
      UPDATE core.tickets
      SET status = 'draft',
          submitted_at = NULL,
          validation_started_at = NULL,
          validation_completed_at = NULL,
          updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `, [ticket.id]);

    res.json({
      success: true,
      data: updatedTicket,
      message: 'Submission reset to draft. You can now modify files and resubmit.'
    } as ApiResponse<Ticket>);
  } catch (error) {
    console.error('Reset to draft error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * POST /api/submissions/:id/files
 * Upload/register files for a submission (mock implementation)
 * Accepts an array of file metadata and creates file records in the database
 */
router.post('/:id/files', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { files: fileList } = req.body as {
      files: Array<{
        file_type_code: string;
        original_filename: string;
        file_size?: number;
        record_count?: number;
        header_content?: string;  // First line of file for header validation
      }>;
    };

    if (!fileList || !Array.isArray(fileList) || fileList.length === 0) {
      res.status(400).json({
        success: false,
        error: 'No files provided'
      } as ApiResponse<null>);
      return;
    }

    // Get ticket
    const ticket = await queryOne<{ id: string; status: string; submitted_by: string; ticket_number: string }>(`
      SELECT id, status, submitted_by, ticket_number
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

    // Only allow file upload for draft or validation_failed status
    if (!['draft', 'validation_failed'].includes(ticket.status)) {
      res.status(400).json({
        success: false,
        error: `Cannot upload files to submission in '${ticket.status}' status`
      } as ApiResponse<null>);
      return;
    }

    // Check if user owns this submission or is admin
    if (!req.user?.isSuperUser && ticket.submitted_by !== req.user?.userId) {
      res.status(403).json({
        success: false,
        error: 'Access denied'
      } as ApiResponse<null>);
      return;
    }

    // Get file type IDs
    const fileTypes = await query<{ id: string; code: string }>(`
      SELECT id, code FROM core.file_types
    `);
    const fileTypeMap = new Map(fileTypes.map(ft => [ft.code, ft.id]));

    const uploadedFiles: File[] = [];

    for (const fileData of fileList) {
      const fileTypeId = fileTypeMap.get(fileData.file_type_code);
      if (!fileTypeId) {
        continue; // Skip unknown file types
      }

      // Check if this file type already exists for this ticket
      const existingFile = await queryOne<{ id: string }>(`
        SELECT id FROM core.files WHERE ticket_id = $1 AND file_type_id = $2
      `, [ticket.id, fileTypeId]);

      if (existingFile) {
        // Update existing file
        await query(`
          UPDATE core.files
          SET original_filename = $3,
              file_size = $4,
              record_count = $5,
              header_content = $6,
              status = 'uploaded',
              uploaded_at = NOW(),
              updated_at = NOW()
          WHERE id = $1 AND ticket_id = $2
        `, [existingFile.id, ticket.id, fileData.original_filename, fileData.file_size || 0, fileData.record_count || Math.floor(Math.random() * 50000) + 10000, fileData.header_content || null]);
      } else {
        // Insert new file with mock blob_uri
        const mockBlobUri = `https://tmsisstore.blob.core.windows.net/uploads/${ticket.ticket_number}/${fileData.original_filename}`;
        const newFile = await queryOne<File>(`
          INSERT INTO core.files (
            ticket_id, file_type_id, original_filename, tmsis_filename, blob_uri,
            file_size, status, record_count, header_content, upload_method, uploaded_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, 'uploaded', $7, $8, 'direct', NOW()
          )
          RETURNING *
        `, [
          ticket.id,
          fileTypeId,
          fileData.original_filename,
          fileData.original_filename, // tmsis_filename same as original for now
          mockBlobUri,
          fileData.file_size || 0,
          fileData.record_count || Math.floor(Math.random() * 50000) + 10000,
          fileData.header_content || null
        ]);

        if (newFile) {
          uploadedFiles.push(newFile);
        }
      }
    }

    // Update ticket file count
    await query(`
      UPDATE core.tickets
      SET actual_file_count = (SELECT COUNT(*) FROM core.files WHERE ticket_id = $1),
          updated_at = NOW()
      WHERE id = $1
    `, [ticket.id]);

    res.json({
      success: true,
      data: uploadedFiles,
      message: `${fileList.length} file(s) registered successfully`
    });
  } catch (error) {
    console.error('Upload files error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/submissions/:id/files
 * Get files for a submission
 */
router.get('/:id/files', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const files = await query<File>(`
      SELECT
        f.id, f.ticket_id, f.file_type_id,
        ft.code as file_type_code, ft.name as file_type_name,
        f.original_filename, f.tmsis_filename, f.blob_uri,
        f.file_size, f.status, f.record_count,
        f.errors_critical, f.errors_high, f.errors_medium, f.errors_low,
        f.upload_method, f.uploaded_at
      FROM core.files f
      JOIN core.file_types ft ON ft.id = f.file_type_id
      JOIN core.tickets t ON t.id = f.ticket_id
      WHERE t.id::text = $1 OR t.ticket_number = $1
      ORDER BY ft.display_order
    `, [id]);

    res.json({
      success: true,
      data: files
    } as ApiResponse<File[]>);
  } catch (error) {
    console.error('Get files error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/submissions/:id/measures
 * Get DQ measure results for a submission
 */
router.get('/:id/measures', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, severity, fileType } = req.query;

    // Get latest job run for this ticket
    const jobRun = await queryOne<{ id: string }>(`
      SELECT jr.id
      FROM core.job_runs jr
      JOIN core.tickets t ON t.id = jr.ticket_id
      WHERE t.id::text = $1 OR t.ticket_number = $1
      ORDER BY jr.run_number DESC
      LIMIT 1
    `, [id]);

    if (!jobRun) {
      res.json({
        success: true,
        data: []
      } as ApiResponse<DQMeasureResult[]>);
      return;
    }

    // Build query
    const conditions: string[] = ['mr.job_run_id = $1'];
    const params: any[] = [jobRun.id];
    let paramIndex = 2;

    if (status) {
      conditions.push(`mr.status = $${paramIndex++}`);
      params.push(status);
    }

    if (severity) {
      conditions.push(`r.severity = $${paramIndex++}`);
      params.push(severity);
    }

    if (fileType) {
      conditions.push(`ft.code = $${paramIndex++}`);
      params.push(fileType);
    }

    const measureResults = await query<DQMeasureResult>(`
      SELECT
        mr.id, mr.rule_id, r.rule_id as rule_code, r.name as rule_name,
        r.description as rule_description, r.severity,
        ft.code as file_type_code,
        oba.name as oba_category,
        mr.numerator, mr.denominator, mr.measure_value,
        mr.threshold_min_applied as threshold_min,
        mr.threshold_max_applied as threshold_max,
        mr.status, mr.errant_count
      FROM core.dq_measure_results mr
      JOIN core.dq_rules r ON r.id = mr.rule_id
      LEFT JOIN core.file_types ft ON ft.id = r.file_type_id
      LEFT JOIN core.oba_categories oba ON oba.id = r.oba_category_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY
        CASE mr.status
          WHEN 'Failed' THEN 1
          WHEN 'Flagged' THEN 2
          ELSE 3
        END,
        mr.measure_value DESC
    `, params);

    res.json({
      success: true,
      data: measureResults
    });
  } catch (error) {
    console.error('Get measures error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/submissions/:id/measures/:measureId/errant-records
 * Get errant records for a specific measure (drill-down)
 * Supports pagination and filtering
 */
router.get('/:id/measures/:measureId/errant-records', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id, measureId } = req.params;
    const {
      page = '1',
      pageSize = '50',
      severity,
      errorCode,
      failedField,
      search
    } = req.query;

    const pageNum = parseInt(page as string);
    const size = Math.min(parseInt(pageSize as string), 100);
    const offset = (pageNum - 1) * size;

    // Verify the measure belongs to this submission
    const measure = await queryOne<{ id: string; rule_name: string; errant_count: number }>(`
      SELECT mr.id, r.name as rule_name, mr.errant_count
      FROM core.dq_measure_results mr
      JOIN core.dq_rules r ON r.id = mr.rule_id
      JOIN core.job_runs jr ON jr.id = mr.job_run_id
      JOIN core.tickets t ON t.id = jr.ticket_id
      WHERE mr.id::text = $1
        AND (t.id::text = $2 OR t.ticket_number = $2)
    `, [measureId, id]);

    if (!measure) {
      res.status(404).json({
        success: false,
        error: 'Measure not found for this submission'
      } as ApiResponse<null>);
      return;
    }

    // Build WHERE clause for errant records
    const conditions: string[] = ['er.measure_result_id::text = $1'];
    const params: any[] = [measureId];
    let paramIndex = 2;

    if (severity) {
      conditions.push(`er.severity = $${paramIndex++}`);
      params.push(severity);
    }

    if (errorCode) {
      conditions.push(`er.error_code = $${paramIndex++}`);
      params.push(errorCode);
    }

    if (failedField) {
      conditions.push(`er.failed_field = $${paramIndex++}`);
      params.push(failedField);
    }

    if (search) {
      conditions.push(`(
        er.msis_id ILIKE $${paramIndex} OR
        er.claim_id ILIKE $${paramIndex} OR
        er.provider_id ILIKE $${paramIndex} OR
        er.failed_value ILIKE $${paramIndex}
      )`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Get total count
    const countResult = await queryOne<{ count: string }>(`
      SELECT COUNT(*) as count
      FROM core.errant_records er
      WHERE ${whereClause}
    `, params);

    const total = parseInt(countResult?.count || '0');

    // Get errant records with pagination
    const errantRecords = await query(`
      SELECT
        er.id,
        er.line_number,
        er.segment_type,
        er.msis_id,
        er.claim_id,
        er.provider_id,
        er.service_date,
        er.error_code,
        er.failed_field,
        er.failed_value,
        er.expected_value,
        er.severity,
        er.context_fields,
        er.created_at
      FROM core.errant_records er
      WHERE ${whereClause}
      ORDER BY er.line_number ASC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `, [...params, size, offset]);

    // Get distinct error codes and failed fields for filter options
    const filterOptions = await queryOne<{ error_codes: string[]; failed_fields: string[]; severities: string[] }>(`
      SELECT
        ARRAY_AGG(DISTINCT er.error_code) FILTER (WHERE er.error_code IS NOT NULL) as error_codes,
        ARRAY_AGG(DISTINCT er.failed_field) FILTER (WHERE er.failed_field IS NOT NULL) as failed_fields,
        ARRAY_AGG(DISTINCT er.severity) FILTER (WHERE er.severity IS NOT NULL) as severities
      FROM core.errant_records er
      WHERE er.measure_result_id::text = $1
    `, [measureId]);

    res.json({
      success: true,
      data: {
        measure: {
          id: measure.id,
          rule_name: measure.rule_name,
          errant_count: measure.errant_count
        },
        records: errantRecords,
        pagination: {
          total,
          page: pageNum,
          pageSize: size,
          totalPages: Math.ceil(total / size)
        },
        filterOptions: {
          errorCodes: filterOptions?.error_codes || [],
          failedFields: filterOptions?.failed_fields || [],
          severities: filterOptions?.severities || []
        }
      }
    });
  } catch (error) {
    console.error('Get errant records error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

export default router;
