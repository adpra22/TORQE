import { Router, Request, Response } from 'express';
import { query, queryOne } from '../db/client.js';
import { authenticateToken, requirePageAccess } from '../middleware/auth.js';
import type { ApiResponse } from '../types/index.js';

const router = Router();

/**
 * GET /api/analytics/dashboard
 * Get dashboard summary statistics
 * Supports optional filters: environment (P/T), search (ticket_number, state_code)
 */
router.get('/dashboard', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { environment, search } = req.query;

    // Build dynamic WHERE clause for filters
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    let paramIndex = 1;

    if (environment) {
      conditions.push(`environment = $${paramIndex++}`);
      params.push(environment);
    }

    if (search) {
      conditions.push(`(ticket_number ILIKE $${paramIndex} OR state_code ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Get total submissions by status
    const statusCounts = await query<{ status: string; count: string }>(`
      SELECT status, COUNT(*) as count
      FROM core.tickets
      WHERE ${whereClause}
      GROUP BY status
    `, params);

    // Get submissions by environment (always show both for context)
    const envCounts = await query<{ environment: string; count: string }>(`
      SELECT environment, COUNT(*) as count
      FROM core.tickets
      WHERE ${whereClause}
      GROUP BY environment
    `, params);

    // Get recent submissions (last 30 days)
    const recentSubmissions = await queryOne<{ count: string }>(`
      SELECT COUNT(*) as count
      FROM core.tickets
      WHERE ${whereClause}
        AND created_at >= NOW() - INTERVAL '30 days'
    `, params);

    // Get average quality score
    const avgQuality = await queryOne<{ avg_score: string }>(`
      SELECT ROUND(AVG(quality_score), 2) as avg_score
      FROM core.tickets
      WHERE ${whereClause}
        AND quality_score IS NOT NULL
    `, params);

    // Get DQ measure summary
    const measureSummary = await queryOne<{ total: string; passed: string; flagged: string; failed: string }>(`
      SELECT
        COALESCE(SUM(total_measures), 0) as total,
        COALESCE(SUM(passed_measures), 0) as passed,
        COALESCE(SUM(flagged_measures), 0) as flagged,
        COALESCE(SUM(failed_measures), 0) as failed
      FROM core.tickets
      WHERE ${whereClause}
    `, params);

    // Get submissions trend (last 12 months)
    const submissionsTrend = await query<{ month: string; count: string }>(`
      SELECT
        TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') as month,
        COUNT(*) as count
      FROM core.tickets
      WHERE ${whereClause}
        AND created_at >= NOW() - INTERVAL '12 months'
      GROUP BY DATE_TRUNC('month', created_at)
      ORDER BY month
    `, params);

    // Get state distribution
    const stateDistribution = await query<{ state_code: string; count: string }>(`
      SELECT state_code, COUNT(*) as count
      FROM core.tickets
      WHERE ${whereClause}
      GROUP BY state_code
      ORDER BY count DESC
      LIMIT 10
    `, params);

    res.json({
      success: true,
      data: {
        statusCounts: statusCounts.reduce((acc, row) => {
          acc[row.status] = parseInt(row.count);
          return acc;
        }, {} as Record<string, number>),
        environmentCounts: envCounts.reduce((acc, row) => {
          acc[row.environment] = parseInt(row.count);
          return acc;
        }, {} as Record<string, number>),
        recentSubmissions: parseInt(recentSubmissions?.count || '0'),
        averageQualityScore: parseFloat(avgQuality?.avg_score || '0'),
        measureSummary: {
          total: parseInt(measureSummary?.total || '0'),
          passed: parseInt(measureSummary?.passed || '0'),
          flagged: parseInt(measureSummary?.flagged || '0'),
          failed: parseInt(measureSummary?.failed || '0')
        },
        submissionsTrend: submissionsTrend.map(row => ({
          month: row.month,
          count: parseInt(row.count)
        })),
        stateDistribution: stateDistribution.map(row => ({
          stateCode: row.state_code,
          count: parseInt(row.count)
        }))
      }
    });
  } catch (error) {
    console.error('Get dashboard error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/analytics/quality-trends
 * Get quality score trends over time
 * Supports optional filters: environment (P/T), stateCode, search
 * When no environment filter is provided, returns data grouped by environment
 */
router.get('/quality-trends', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { stateCode, months = '12', environment, search } = req.query;
    const monthsNum = parseInt(months as string);

    const conditions: string[] = ['quality_score IS NOT NULL'];
    const params: any[] = [];
    let paramIndex = 1;

    if (stateCode) {
      conditions.push(`state_code = $${paramIndex++}`);
      params.push(stateCode);
    }

    if (environment) {
      conditions.push(`environment = $${paramIndex++}`);
      params.push(environment);
    }

    if (search) {
      conditions.push(`(ticket_number ILIKE $${paramIndex} OR state_code ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    // When no environment filter, return data grouped by environment for multi-line chart
    if (!environment) {
      const trendsByEnv = await query<{ month: string; environment: string; avg_score: string; submission_count: string }>(`
        SELECT
          TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') as month,
          environment,
          ROUND(AVG(quality_score), 2) as avg_score,
          COUNT(*) as submission_count
        FROM core.tickets
        WHERE ${conditions.join(' AND ')}
          AND created_at >= NOW() - INTERVAL '${monthsNum} months'
        GROUP BY DATE_TRUNC('month', created_at), environment
        ORDER BY month, environment
      `, params);

      // Also get combined average for "All" view
      const trendsAll = await query<{ month: string; avg_score: string; submission_count: string }>(`
        SELECT
          TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') as month,
          ROUND(AVG(quality_score), 2) as avg_score,
          COUNT(*) as submission_count
        FROM core.tickets
        WHERE ${conditions.join(' AND ')}
          AND created_at >= NOW() - INTERVAL '${monthsNum} months'
        GROUP BY DATE_TRUNC('month', created_at)
        ORDER BY month
      `, params);

      res.json({
        success: true,
        data: trendsAll.map(row => ({
          month: row.month,
          avgScore: parseFloat(row.avg_score),
          submissionCount: parseInt(row.submission_count)
        })),
        dataByEnvironment: trendsByEnv.map(row => ({
          month: row.month,
          environment: row.environment,
          avgScore: parseFloat(row.avg_score),
          submissionCount: parseInt(row.submission_count)
        }))
      });
    } else {
      // Single environment filter - return simple data
      const trends = await query<{ month: string; avg_score: string; submission_count: string }>(`
        SELECT
          TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') as month,
          ROUND(AVG(quality_score), 2) as avg_score,
          COUNT(*) as submission_count
        FROM core.tickets
        WHERE ${conditions.join(' AND ')}
          AND created_at >= NOW() - INTERVAL '${monthsNum} months'
        GROUP BY DATE_TRUNC('month', created_at)
        ORDER BY month
      `, params);

      res.json({
        success: true,
        data: trends.map(row => ({
          month: row.month,
          avgScore: parseFloat(row.avg_score),
          submissionCount: parseInt(row.submission_count)
        }))
      });
    }
  } catch (error) {
    console.error('Get quality trends error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/analytics/rule-performance
 * Get DQ rule performance statistics
 */
router.get('/rule-performance', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { fileType, severity } = req.query;

    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    let paramIndex = 1;

    if (fileType) {
      conditions.push(`ft.code = $${paramIndex++}`);
      params.push(fileType);
    }

    if (severity) {
      conditions.push(`r.severity = $${paramIndex++}`);
      params.push(severity);
    }

    const rulePerformance = await query(`
      SELECT
        r.rule_id,
        r.name as rule_name,
        r.severity,
        ft.code as file_type,
        COUNT(mr.id) as total_evaluations,
        SUM(CASE WHEN mr.status = 'Passed' THEN 1 ELSE 0 END) as passed_count,
        SUM(CASE WHEN mr.status = 'Flagged' THEN 1 ELSE 0 END) as flagged_count,
        SUM(CASE WHEN mr.status = 'Failed' THEN 1 ELSE 0 END) as failed_count,
        ROUND(AVG(mr.measure_value), 4) as avg_measure_value
      FROM core.dq_rules r
      LEFT JOIN core.dq_measure_results mr ON mr.rule_id = r.id
      LEFT JOIN core.file_types ft ON ft.id = r.file_type_id
      WHERE ${conditions.join(' AND ')}
      GROUP BY r.id, r.rule_id, r.name, r.severity, ft.code
      HAVING COUNT(mr.id) > 0
      ORDER BY failed_count DESC, flagged_count DESC
      LIMIT 50
    `, params);

    res.json({
      success: true,
      data: rulePerformance
    });
  } catch (error) {
    console.error('Get rule performance error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/analytics/state-comparison
 * Compare quality scores across states
 */
router.get('/state-comparison', authenticateToken, async (req: Request, res: Response) => {
  try {
    const stateComparison = await query(`
      SELECT
        state_code,
        COUNT(*) as total_submissions,
        ROUND(AVG(quality_score), 2) as avg_quality_score,
        ROUND(AVG(passed_measures::float / NULLIF(total_measures, 0) * 100), 2) as avg_pass_rate,
        SUM(total_records) as total_records_processed
      FROM core.tickets
      WHERE quality_score IS NOT NULL
      GROUP BY state_code
      ORDER BY avg_quality_score DESC
    `);

    res.json({
      success: true,
      data: stateComparison
    });
  } catch (error) {
    console.error('Get state comparison error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/analytics/file-type-stats
 * Get statistics by file type
 */
router.get('/file-type-stats', authenticateToken, async (req: Request, res: Response) => {
  try {
    const fileTypeStats = await query(`
      SELECT
        ft.code as file_type_code,
        ft.name as file_type_name,
        COUNT(f.id) as total_files,
        COALESCE(SUM(f.record_count), 0) as total_records,
        COALESCE(SUM(f.file_size), 0) as total_size_bytes,
        COALESCE(SUM(f.errors_critical), 0) as total_critical_errors,
        COALESCE(SUM(f.errors_high), 0) as total_high_errors,
        COALESCE(SUM(f.errors_medium), 0) as total_medium_errors,
        COALESCE(SUM(f.errors_low), 0) as total_low_errors
      FROM core.file_types ft
      LEFT JOIN core.files f ON f.file_type_id = ft.id
      GROUP BY ft.id, ft.code, ft.name, ft.display_order
      ORDER BY ft.display_order
    `);

    res.json({
      success: true,
      data: fileTypeStats
    });
  } catch (error) {
    console.error('Get file type stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/analytics/recent-activity
 * Get recent activity feed
 */
router.get('/recent-activity', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { limit = '20' } = req.query;
    const limitNum = Math.min(parseInt(limit as string), 100);

    // Get recent submissions
    const recentSubmissions = await query(`
      SELECT
        t.id,
        'submission' as activity_type,
        t.ticket_number as reference,
        t.status,
        t.state_code,
        u.full_name as user_name,
        t.created_at as activity_time
      FROM core.tickets t
      LEFT JOIN core.users u ON u.id = t.submitted_by
      ORDER BY t.created_at DESC
      LIMIT $1
    `, [limitNum]);

    // Get recent alerts
    const recentAlerts = await query(`
      SELECT
        a.id,
        'alert' as activity_type,
        t.ticket_number as reference,
        a.severity as status,
        a.title as state_code,
        NULL as user_name,
        a.created_at as activity_time
      FROM core.alerts a
      JOIN core.tickets t ON t.id = a.ticket_id
      ORDER BY a.created_at DESC
      LIMIT $1
    `, [limitNum]);

    // Combine and sort
    const allActivity = [...recentSubmissions, ...recentAlerts]
      .sort((a, b) => new Date(b.activity_time).getTime() - new Date(a.activity_time).getTime())
      .slice(0, limitNum);

    res.json({
      success: true,
      data: allActivity
    });
  } catch (error) {
    console.error('Get recent activity error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

/**
 * GET /api/analytics/compare-measures
 * Compare DQ measure results between two submissions
 * Shows rules that changed status or had error count changes
 */
router.get('/compare-measures', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { submission1, submission2, segment, obaCategory, severity } = req.query;

    if (!submission1 || !submission2) {
      res.status(400).json({
        success: false,
        error: 'Both submission1 and submission2 IDs are required'
      } as ApiResponse<null>);
      return;
    }

    // Build filter conditions
    const conditions: string[] = [];
    const params: (string | undefined)[] = [submission1 as string, submission2 as string];
    let paramIndex = 3;

    // Filter by file type (segment)
    if (segment && segment !== 'all') {
      conditions.push(`ft.code = $${paramIndex++}`);
      params.push(segment as string);
    }

    // Filter by OBA category
    if (obaCategory && obaCategory !== 'all') {
      conditions.push(`oba.name = $${paramIndex++}`);
      params.push(obaCategory as string);
    }

    // Filter by severity
    if (severity && severity !== 'all') {
      conditions.push(`r.severity = $${paramIndex++}`);
      params.push(severity as string);
    }

    const filterClause = conditions.length > 0 ? 'AND ' + conditions.join(' AND ') : '';

    // Query to compare measure results between two submissions
    // This query gets all rules that have results in either submission
    const comparisonData = await query<{
      rule_id: string;
      rule_name: string;
      segment: string;
      oba_category: string;
      severity: string;
      sub1_status: string | null;
      sub1_errant_count: string | null;
      sub1_measure_value: string | null;
      sub2_status: string | null;
      sub2_errant_count: string | null;
      sub2_measure_value: string | null;
    }>(`
      WITH sub1_results AS (
        SELECT
          r.rule_id,
          mr.status,
          mr.errant_count,
          mr.measure_value
        FROM core.dq_measure_results mr
        JOIN core.job_runs jr ON jr.id = mr.job_run_id
        JOIN core.dq_rules r ON r.id = mr.rule_id
        WHERE jr.ticket_id = $1
      ),
      sub2_results AS (
        SELECT
          r.rule_id,
          mr.status,
          mr.errant_count,
          mr.measure_value
        FROM core.dq_measure_results mr
        JOIN core.job_runs jr ON jr.id = mr.job_run_id
        JOIN core.dq_rules r ON r.id = mr.rule_id
        WHERE jr.ticket_id = $2
      )
      SELECT
        r.rule_id,
        r.name as rule_name,
        COALESCE(ft.code, 'N/A') as segment,
        COALESCE(oba.name, 'N/A') as oba_category,
        r.severity,
        s1.status as sub1_status,
        s1.errant_count as sub1_errant_count,
        s1.measure_value as sub1_measure_value,
        s2.status as sub2_status,
        s2.errant_count as sub2_errant_count,
        s2.measure_value as sub2_measure_value
      FROM core.dq_rules r
      LEFT JOIN core.file_types ft ON ft.id = r.file_type_id
      LEFT JOIN core.oba_categories oba ON oba.id = r.oba_category_id
      LEFT JOIN sub1_results s1 ON s1.rule_id = r.rule_id
      LEFT JOIN sub2_results s2 ON s2.rule_id = r.rule_id
      WHERE (s1.status IS NOT NULL OR s2.status IS NOT NULL)
        ${filterClause}
      ORDER BY
        CASE r.severity
          WHEN 'Critical' THEN 1
          WHEN 'High' THEN 2
          WHEN 'Medium' THEN 3
          WHEN 'Low' THEN 4
          ELSE 5
        END,
        r.rule_id
    `, params);

    // Transform and calculate trend
    const measures = comparisonData.map(row => {
      const sub1Count = parseInt(row.sub1_errant_count || '0');
      const sub2Count = parseInt(row.sub2_errant_count || '0');

      // Determine trend based on error counts and status changes
      let trend: 'improved' | 'worsened' | 'unchanged' | 'new' | 'resolved' = 'unchanged';

      if (!row.sub1_status && row.sub2_status) {
        // New in submission 2
        trend = row.sub2_status === 'Passed' ? 'improved' : 'new';
      } else if (row.sub1_status && !row.sub2_status) {
        // Was in submission 1, not in 2
        trend = 'resolved';
      } else if (row.sub1_status && row.sub2_status) {
        // Both have results - compare
        if (row.sub1_status !== row.sub2_status) {
          // Status changed
          const statusRank = { 'Passed': 1, 'Flagged': 2, 'Failed': 3 };
          const rank1 = statusRank[row.sub1_status as keyof typeof statusRank] || 0;
          const rank2 = statusRank[row.sub2_status as keyof typeof statusRank] || 0;
          trend = rank2 < rank1 ? 'improved' : 'worsened';
        } else if (sub1Count !== sub2Count) {
          // Same status but error count changed
          trend = sub2Count < sub1Count ? 'improved' : 'worsened';
        }
      }

      return {
        ruleId: row.rule_id,
        ruleName: row.rule_name,
        segment: row.segment,
        obaCategory: row.oba_category,
        severity: row.severity,
        sub1Status: row.sub1_status,
        sub1ErrorCount: sub1Count,
        sub1MeasureValue: parseFloat(row.sub1_measure_value || '0'),
        sub2Status: row.sub2_status,
        sub2ErrorCount: sub2Count,
        sub2MeasureValue: parseFloat(row.sub2_measure_value || '0'),
        trend
      };
    });

    // Filter to show only meaningful comparisons (status changed or error count changed)
    const meaningfulComparisons = measures.filter(m =>
      m.trend !== 'unchanged' ||
      m.sub1Status !== m.sub2Status ||
      m.sub1ErrorCount !== m.sub2ErrorCount
    );

    res.json({
      success: true,
      data: {
        measures: meaningfulComparisons,
        summary: {
          total: measures.length,
          improved: measures.filter(m => m.trend === 'improved').length,
          worsened: measures.filter(m => m.trend === 'worsened').length,
          unchanged: measures.filter(m => m.trend === 'unchanged').length,
          new: measures.filter(m => m.trend === 'new').length,
          resolved: measures.filter(m => m.trend === 'resolved').length
        }
      }
    });
  } catch (error) {
    console.error('Compare measures error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    } as ApiResponse<null>);
  }
});

export default router;
