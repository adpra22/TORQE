import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { query } from '../db/client.js';
import type { JWTPayload, User } from '../types/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: JWTPayload;
      userId?: string;
    }
  }
}

/**
 * Middleware to verify JWT token
 */
export async function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    res.status(401).json({ success: false, error: 'Access token required' });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
    req.user = decoded;
    req.userId = decoded.userId;
    next();
  } catch (error) {
    res.status(403).json({ success: false, error: 'Invalid or expired token' });
  }
}

/**
 * Middleware to check if user can access a specific page
 */
export function requirePageAccess(pageCode: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    // Super users can access everything
    if (req.user.isSuperUser) {
      next();
      return;
    }

    try {
      const result = await query<{ can_access: boolean }>(
        'SELECT core.can_user_access_page($1, $2) as can_access',
        [req.user.userId, pageCode]
      );

      if (result[0]?.can_access) {
        next();
      } else {
        res.status(403).json({
          success: false,
          error: 'Access denied to this page'
        });
      }
    } catch (error) {
      console.error('Error checking page access:', error);
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  };
}

/**
 * Middleware to check if user can execute a specific action
 */
export function requireActionAccess(actionCode: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    // Super users can execute everything
    if (req.user.isSuperUser) {
      next();
      return;
    }

    try {
      const result = await query<{ can_execute: boolean }>(
        'SELECT core.can_user_execute_action($1, $2) as can_execute',
        [req.user.userId, actionCode]
      );

      if (result[0]?.can_execute) {
        next();
      } else {
        res.status(403).json({
          success: false,
          error: 'Access denied to this action'
        });
      }
    } catch (error) {
      console.error('Error checking action access:', error);
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  };
}

/**
 * Generate JWT token for user
 */
export function generateToken(user: User): string {
  const payload: JWTPayload = {
    userId: user.id,
    email: user.email,
    roleId: user.role_id,
    roleName: user.role_name,
    isSuperUser: user.is_super_user
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '24h'
  });
}

/**
 * Optional authentication - doesn't fail if no token
 */
export async function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
      req.user = decoded;
      req.userId = decoded.userId;
    } catch (error) {
      // Token invalid, but we continue without auth
    }
  }

  next();
}
