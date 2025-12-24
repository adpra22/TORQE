import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { query, queryOne } from '../db/client.js';
import { generateToken, authenticateToken } from '../middleware/auth.js';
import type { User, LoginRequest, ApiResponse, LoginResponse } from '../types/index.js';

const router = Router();

// Helper to get valid IP address or null
function getClientIp(req: Request): string | null {
  const ip = req.ip || req.socket?.remoteAddress;
  if (!ip) return null;
  // Handle IPv6 localhost
  if (ip === '::1' || ip === '::ffff:127.0.0.1') return '127.0.0.1';
  // Remove IPv6 prefix if present
  if (ip.startsWith('::ffff:')) return ip.substring(7);
  return ip;
}

/**
 * POST /api/auth/login
 * Login with email and password (local auth)
 */
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password }: LoginRequest = req.body;

    if (!email || !password) {
      res.status(400).json({
        success: false,
        error: 'Email and password are required'
      } as ApiResponse<null>);
      return;
    }

    // Find user by email
    const user = await queryOne<User & { password_hash: string }>(`
      SELECT
        u.id, u.email, u.password_hash, u.full_name, u.department,
        u.role_id, r.name as role_name, r.is_super_user,
        u.auth_provider, u.is_active, u.avatar_url, u.job_title,
        u.last_login_at, u.created_at
      FROM core.users u
      JOIN core.roles r ON r.id = u.role_id
      WHERE u.email = $1 AND u.auth_provider = 'local'
    `, [email.toLowerCase()]);

    if (!user) {
      // Log failed login attempt
      await query(`
        INSERT INTO audit.login_audit_log (email, event_type, auth_provider, ip_address, failure_reason)
        VALUES ($1, 'login_failed', 'local', $2, 'User not found')
      `, [email, getClientIp(req)]);

      res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      } as ApiResponse<null>);
      return;
    }

    if (!user.is_active) {
      await query(`
        INSERT INTO audit.login_audit_log (user_id, email, event_type, auth_provider, ip_address, failure_reason)
        VALUES ($1, $2, 'login_failed', 'local', $3, 'Account inactive')
      `, [user.id, email, getClientIp(req)]);

      res.status(401).json({
        success: false,
        error: 'Account is inactive'
      } as ApiResponse<null>);
      return;
    }

    // For development, allow login with any password if hash is the dummy one
    const isDummyPassword = user.password_hash?.includes('dummyHashForTestingOnly');
    const isValidPassword = isDummyPassword || await bcrypt.compare(password, user.password_hash || '');

    if (!isValidPassword) {
      await query(`
        INSERT INTO audit.login_audit_log (user_id, email, event_type, auth_provider, ip_address, failure_reason)
        VALUES ($1, $2, 'login_failed', 'local', $3, 'Invalid password')
      `, [user.id, email, getClientIp(req)]);

      res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      } as ApiResponse<null>);
      return;
    }

    // Generate token
    const token = generateToken(user);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Update last login
    await query('UPDATE core.users SET last_login_at = NOW() WHERE id = $1', [user.id]);

    // Log successful login
    await query(`
      INSERT INTO audit.login_audit_log (user_id, email, event_type, auth_provider, ip_address)
      VALUES ($1, $2, 'login_success', 'local', $3)
    `, [user.id, email, getClientIp(req)]);

    // Remove password_hash from response
    const { password_hash, ...userWithoutPassword } = user;

    res.json({
      success: true,
      data: {
        user: userWithoutPassword,
        token,
        expiresAt
      }
    } as ApiResponse<LoginResponse>);
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * POST /api/auth/logout
 * Logout current user
 */
router.post('/logout', authenticateToken, async (req: Request, res: Response) => {
  try {
    // Log logout
    await query(`
      INSERT INTO audit.login_audit_log (user_id, email, event_type, auth_provider, ip_address)
      VALUES ($1, $2, 'logout', 'local', $3)
    `, [req.user?.userId, req.user?.email, getClientIp(req)]);

    res.json({
      success: true,
      message: 'Logged out successfully'
    } as ApiResponse<null>);
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/auth/me
 * Get current user info
 */
router.get('/me', authenticateToken, async (req: Request, res: Response) => {
  try {
    const user = await queryOne<User>(`
      SELECT
        u.id, u.email, u.full_name, u.department,
        u.role_id, r.name as role_name, r.is_super_user,
        u.auth_provider, u.is_active, u.avatar_url, u.job_title,
        u.last_login_at, u.created_at
      FROM core.users u
      JOIN core.roles r ON r.id = u.role_id
      WHERE u.id = $1
    `, [req.user?.userId]);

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
    } as ApiResponse<User>);
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/auth/navigation
 * Get user's navigation menu based on role permissions
 */
router.get('/navigation', authenticateToken, async (req: Request, res: Response) => {
  try {
    const navigation = await query(`
      SELECT * FROM core.get_user_navigation($1)
    `, [req.user?.userId]);

    res.json({
      success: true,
      data: navigation
    });
  } catch (error) {
    console.error('Get navigation error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/auth/permissions/:pageCode
 * Get user's permissions for a specific page
 */
router.get('/permissions/:pageCode', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { pageCode } = req.params;

    const permissions = await queryOne(`
      SELECT core.get_user_page_permissions($1, $2) as permissions
    `, [req.user?.userId, pageCode]);

    res.json({
      success: true,
      data: permissions?.permissions || {}
    });
  } catch (error) {
    console.error('Get permissions error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

export default router;
