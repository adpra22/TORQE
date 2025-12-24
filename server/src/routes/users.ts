import { Router, Request, Response } from 'express';
import { query, queryOne } from '../db/client.js';
import { authenticateToken, requirePageAccess, requireActionAccess } from '../middleware/auth.js';
import type { User, ApiResponse, PaginatedResponse } from '../types/index.js';

const router = Router();

/**
 * GET /api/users
 * Get list of users (admin only)
 */
router.get('/', authenticateToken, requirePageAccess('admin.users'), async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      pageSize = '20',
      role,
      status,
      search
    } = req.query;

    const pageNum = parseInt(page as string);
    const size = Math.min(parseInt(pageSize as string), 100);
    const offset = (pageNum - 1) * size;

    // Build WHERE clause
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    let paramIndex = 1;

    if (role) {
      conditions.push(`r.name = $${paramIndex++}`);
      params.push(role);
    }

    if (status) {
      conditions.push(`u.is_active = $${paramIndex++}`);
      params.push(status === 'active');
    }

    if (search) {
      conditions.push(`(u.full_name ILIKE $${paramIndex} OR u.email ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Get total count
    const countResult = await queryOne<{ count: string }>(`
      SELECT COUNT(*) as count
      FROM core.users u
      LEFT JOIN core.roles r ON r.id = u.role_id
      WHERE ${whereClause}
    `, params);

    const total = parseInt(countResult?.count || '0');

    // Get users
    const users = await query<Omit<User, 'password_hash'>>(`
      SELECT
        u.id, u.email, u.full_name, u.auth_provider,
        u.entra_oid, u.last_login_at, u.is_active,
        u.role_id, r.name as role_name, r.is_super_user,
        u.created_at, u.updated_at
      FROM core.users u
      LEFT JOIN core.roles r ON r.id = u.role_id
      WHERE ${whereClause}
      ORDER BY u.full_name
      LIMIT $${paramIndex++} OFFSET $${paramIndex}
    `, [...params, size, offset]);

    res.json({
      success: true,
      data: {
        data: users,
        total,
        page: pageNum,
        pageSize: size,
        totalPages: Math.ceil(total / size)
      }
    } as ApiResponse<PaginatedResponse<Omit<User, 'password_hash'>>>);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/users/:id
 * Get user detail
 */
router.get('/:id', authenticateToken, requirePageAccess('admin.users'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const user = await queryOne<Omit<User, 'password_hash'>>(`
      SELECT
        u.id, u.email, u.full_name, u.auth_provider,
        u.entra_oid, u.last_login_at, u.is_active,
        u.role_id, r.name as role_name, r.is_super_user,
        u.created_at, u.updated_at
      FROM core.users u
      LEFT JOIN core.roles r ON r.id = u.role_id
      WHERE u.id = $1
    `, [id]);

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found'
      } as ApiResponse<null>);
      return;
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/users/roles
 * Get all roles
 */
router.get('/meta/roles', authenticateToken, async (req: Request, res: Response) => {
  try {
    const roles = await query(`
      SELECT id, name, description, is_super_user
      FROM core.roles
      ORDER BY name
    `);

    res.json({
      success: true,
      data: roles
    });
  } catch (error) {
    console.error('Get roles error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * PATCH /api/users/:id
 * Update user role (admin only)
 */
router.patch('/:id', authenticateToken, requireActionAccess('user.edit'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { role_id, is_active } = req.body;

    const updates: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (role_id !== undefined) {
      updates.push(`role_id = $${paramIndex++}`);
      params.push(role_id);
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

    const user = await queryOne<Omit<User, 'password_hash'>>(`
      UPDATE core.users
      SET ${updates.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING id, email, full_name, role_id, is_active, updated_at
    `, [...params, id]);

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found'
      } as ApiResponse<null>);
      return;
    }

    // Log action
    await query(`
      INSERT INTO audit.action_execution_log (
        user_id, action_code, page_code, execution_granted,
        target_entity_type, target_entity_id, response_status, ip_address
      )
      VALUES ($1, 'user.edit', 'admin.users', TRUE, 'user', $2, 'success', $3)
    `, [req.user?.userId, id, req.ip]);

    res.json({
      success: true,
      data: user,
      message: 'User updated successfully'
    });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * DELETE /api/users/:id
 * Deactivate user (admin only)
 */
router.delete('/:id', authenticateToken, requireActionAccess('user.delete'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Prevent self-deletion
    if (id === req.user?.userId) {
      res.status(400).json({
        success: false,
        error: 'Cannot deactivate your own account'
      } as ApiResponse<null>);
      return;
    }

    const user = await queryOne(`
      UPDATE core.users
      SET is_active = FALSE, updated_at = NOW()
      WHERE id = $1
      RETURNING id
    `, [id]);

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found'
      } as ApiResponse<null>);
      return;
    }

    // Log action
    await query(`
      INSERT INTO audit.action_execution_log (
        user_id, action_code, page_code, execution_granted,
        target_entity_type, target_entity_id, response_status, ip_address
      )
      VALUES ($1, 'user.delete', 'admin.users', TRUE, 'user', $2, 'success', $3)
    `, [req.user?.userId, id, req.ip]);

    res.json({
      success: true,
      message: 'User deactivated successfully'
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

export default router;
