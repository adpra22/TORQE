import { Router, Request, Response } from 'express';
import { query, queryOne } from '../db/client.js';
import { authenticateToken, requirePageAccess, requireActionAccess } from '../middleware/auth.js';
import type { DQRule, ApiResponse, PaginatedResponse } from '../types/index.js';

const router = Router();

/**
 * GET /api/rules
 * Get list of DQ rules with pagination and filtering
 */
router.get('/', authenticateToken, async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      pageSize = '50',
      severity,
      fileType,
      category,
      search
    } = req.query;

    const pageNum = parseInt(page as string);
    const size = Math.min(parseInt(pageSize as string), 100);
    const offset = (pageNum - 1) * size;

    // Build WHERE clause
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    let paramIndex = 1;

    if (severity) {
      conditions.push(`r.severity = $${paramIndex++}`);
      params.push(severity);
    }

    if (fileType) {
      conditions.push(`ft.code = $${paramIndex++}`);
      params.push(fileType);
    }

    if (category) {
      conditions.push(`oba.code = $${paramIndex++}`);
      params.push(category);
    }

    if (search) {
      conditions.push(`(r.rule_id ILIKE $${paramIndex} OR r.name ILIKE $${paramIndex} OR r.description ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Get total count
    const countResult = await queryOne<{ count: string }>(`
      SELECT COUNT(*) as count
      FROM core.dq_rules r
      LEFT JOIN core.file_types ft ON ft.id = r.file_type_id
      LEFT JOIN core.oba_categories oba ON oba.id = r.oba_category_id
      WHERE ${whereClause}
    `, params);

    const total = parseInt(countResult?.count || '0');

    // Get rules
    const rules = await query<DQRule>(`
      SELECT
        r.id, r.rule_id, r.name, r.description, r.severity,
        r.measure_type, r.threshold_min, r.threshold_max,
        ft.id as file_type_id, ft.code as file_type_code, ft.name as file_type_name,
        oba.id as oba_category_id, oba.code as oba_category_code, oba.name as oba_category,
        r.is_active, r.created_at, r.updated_at
      FROM core.dq_rules r
      LEFT JOIN core.file_types ft ON ft.id = r.file_type_id
      LEFT JOIN core.oba_categories oba ON oba.id = r.oba_category_id
      WHERE ${whereClause}
      ORDER BY r.rule_id
      LIMIT $${paramIndex++} OFFSET $${paramIndex}
    `, [...params, size, offset]);

    res.json({
      success: true,
      data: {
        data: rules,
        total,
        page: pageNum,
        pageSize: size,
        totalPages: Math.ceil(total / size)
      }
    } as ApiResponse<PaginatedResponse<DQRule>>);
  } catch (error) {
    console.error('Get rules error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/rules/:id
 * Get rule detail
 */
router.get('/:id', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const rule = await queryOne<DQRule>(`
      SELECT
        r.id, r.rule_id, r.name, r.description, r.severity,
        r.measure_type, r.threshold_min, r.threshold_max,
        ft.id as file_type_id, ft.code as file_type_code, ft.name as file_type_name,
        oba.id as oba_category_id, oba.code as oba_category_code, oba.name as oba_category,
        r.is_active, r.created_at, r.updated_at
      FROM core.dq_rules r
      LEFT JOIN core.file_types ft ON ft.id = r.file_type_id
      LEFT JOIN core.oba_categories oba ON oba.id = r.oba_category_id
      WHERE r.id::text = $1 OR r.rule_id = $1
    `, [id]);

    if (!rule) {
      res.status(404).json({
        success: false,
        error: 'Rule not found'
      } as ApiResponse<null>);
      return;
    }

    res.json({
      success: true,
      data: rule
    } as ApiResponse<DQRule>);
  } catch (error) {
    console.error('Get rule error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/rules/file-types
 * Get all file types
 */
router.get('/meta/file-types', authenticateToken, async (req: Request, res: Response) => {
  try {
    const fileTypes = await query(`
      SELECT id, code, name, full_name, display_order
      FROM core.file_types
      WHERE is_active = TRUE
      ORDER BY display_order
    `);

    res.json({
      success: true,
      data: fileTypes
    });
  } catch (error) {
    console.error('Get file types error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/rules/meta/categories
 * Get all OBA categories
 */
router.get('/meta/categories', authenticateToken, async (req: Request, res: Response) => {
  try {
    const categories = await query(`
      SELECT id, code, name, description
      FROM core.oba_categories
      ORDER BY name
    `);

    res.json({
      success: true,
      data: categories
    });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * PATCH /api/rules/:id
 * Update rule thresholds (admin only)
 */
router.patch('/:id', authenticateToken, requireActionAccess('rule.edit'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { threshold_min, threshold_max, is_active } = req.body;

    const updates: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (threshold_min !== undefined) {
      updates.push(`threshold_min = $${paramIndex++}`);
      params.push(threshold_min);
    }

    if (threshold_max !== undefined) {
      updates.push(`threshold_max = $${paramIndex++}`);
      params.push(threshold_max);
    }

    if (is_active !== undefined) {
      updates.push(`is_active = $${paramIndex++}`);
      params.push(is_active);
    }

    if (updates.length === 0) {
      res.status(400).json({
        success: false,
        error: 'No valid fields to update'
      } as ApiResponse<null>);
      return;
    }

    updates.push('updated_at = NOW()');

    const rule = await queryOne<DQRule>(`
      UPDATE core.dq_rules
      SET ${updates.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `, [...params, id]);

    if (!rule) {
      res.status(404).json({
        success: false,
        error: 'Rule not found'
      } as ApiResponse<null>);
      return;
    }

    // Log action
    await query(`
      INSERT INTO audit.action_execution_log (
        user_id, action_code, page_code, execution_granted,
        target_entity_type, target_entity_id, response_status, ip_address
      )
      VALUES ($1, 'rule.edit', 'rules.list', TRUE, 'dq_rule', $2, 'success', $3)
    `, [req.user?.userId, id, req.ip]);

    res.json({
      success: true,
      data: rule,
      message: 'Rule updated successfully'
    } as ApiResponse<DQRule>);
  } catch (error) {
    console.error('Update rule error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

export default router;
