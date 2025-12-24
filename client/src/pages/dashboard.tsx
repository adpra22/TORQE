import { useState, useEffect, useCallback, useMemo } from "react";
import { useFilter } from "@/context/FilterContext";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  AlertTriangle,
  Bell,
  Activity,
  Loader2,
  Calendar
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from "recharts";
import { Link } from "wouter";
import { differenceInDays } from "date-fns";
import { getDashboardStats, getSubmissions, getQualityTrends } from "@/lib/api";

interface DashboardData {
  statusCounts: Record<string, number>;
  environmentCounts: Record<string, number>;
  recentSubmissions: number;
  averageQualityScore: number;
  measureSummary: {
    total: number;
    passed: number;
    flagged: number;
    failed: number;
  };
  submissionsTrend: Array<{ month: string; count: number }>;
  stateDistribution: Array<{ stateCode: string; count: number }>;
}

interface Submission {
  id: string;
  ticket_number: string;
  state_code: string;
  period_display: string;
  environment: string;
  status: string;
  quality_score: number | null;
  created_at: string;
}

interface QualityTrend {
  month: string;
  avgScore: number;
  submissionCount: number;
}

interface QualityTrendByEnv {
  month: string;
  environment: string;
  avgScore: number;
  submissionCount: number;
}

export default function Dashboard() {
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [qualityTrends, setQualityTrends] = useState<QualityTrend[]>([]);
  const [qualityTrendsByEnv, setQualityTrendsByEnv] = useState<QualityTrendByEnv[]>([]);
  const [trendMonths, setTrendMonths] = useState<number>(6);
  const [isLoading, setIsLoading] = useState(true);
  const [isTrendsLoading, setIsTrendsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get global filters from context
  const { getEnvironmentParam, searchQuery, environmentFilter } = useFilter();

  // Debounced search to avoid too many API calls
  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch dashboard data when filters change
  const fetchDashboardData = useCallback(async () => {
    try {
      setIsLoading(true);
      const envParam = getEnvironmentParam();

      const [dashboardRes, submissionsRes, trendsRes] = await Promise.all([
        getDashboardStats({ environment: envParam, search: debouncedSearch }),
        getSubmissions({ pageSize: 5, environment: envParam, search: debouncedSearch }),
        getQualityTrends({ months: trendMonths, environment: envParam, search: debouncedSearch })
      ]);

      if (dashboardRes.success) {
        setDashboardData(dashboardRes.data);
      }
      if (submissionsRes.success) {
        setSubmissions(submissionsRes.data.data || []);
      }
      if (trendsRes.success) {
        setQualityTrends(trendsRes.data || []);
        // Store environment-specific data if available (when no filter is applied)
        setQualityTrendsByEnv(trendsRes.dataByEnvironment || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setIsLoading(false);
    }
  }, [getEnvironmentParam, debouncedSearch, trendMonths, environmentFilter]);

  // Fetch initial dashboard data and when filters change
  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Fetch trends when trend months filter changes (separate effect for just trends)
  useEffect(() => {
    async function fetchTrends() {
      if (isLoading) return; // Skip if initial load is still in progress
      try {
        setIsTrendsLoading(true);
        const envParam = getEnvironmentParam();
        const trendsRes = await getQualityTrends({ months: trendMonths, environment: envParam, search: debouncedSearch });
        if (trendsRes.success) {
          setQualityTrends(trendsRes.data || []);
          setQualityTrendsByEnv(trendsRes.dataByEnvironment || []);
        }
      } catch (err) {
        console.error('Failed to fetch trends:', err);
      } finally {
        setIsTrendsLoading(false);
      }
    }

    fetchTrends();
  }, [trendMonths, isLoading, getEnvironmentParam, debouncedSearch]);

  // Calculate days until submission deadline (10th of next month)
  const today = new Date();
  const nextDeadline = new Date(today.getFullYear(), today.getMonth() + 1, 10);
  const daysUntilDeadline = differenceInDays(nextDeadline, today);
  const deadlineUrgency = daysUntilDeadline <= 3 ? "critical" : daysUntilDeadline <= 7 ? "warning" : "normal";

  const processingCount = dashboardData?.statusCounts?.['processing'] || dashboardData?.statusCounts?.['submitted'] || 0;
  const failedMeasures = dashboardData?.measureSummary?.failed || 0;

  // Transform quality trends for chart
  // When showing "All" environments and we have env-specific data, create combined data with both Production and Test scores
  const { chartData, isMultiEnvChart } = useMemo(() => {
    const hasEnvData = qualityTrendsByEnv.length > 0;
    const shouldShowMultiEnv = environmentFilter === "All" && hasEnvData;

    if (shouldShowMultiEnv) {
      // Group by month and create combined objects
      const monthMap = new Map<string, { month: string; production?: number; test?: number }>();

      qualityTrendsByEnv.forEach(t => {
        const existing = monthMap.get(t.month) || { month: t.month };
        if (t.environment === 'P') {
          existing.production = t.avgScore;
        } else if (t.environment === 'T') {
          existing.test = t.avgScore;
        }
        monthMap.set(t.month, existing);
      });

      return {
        chartData: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
        isMultiEnvChart: true
      };
    }

    return {
      chartData: qualityTrends.map(t => ({
        month: t.month,
        score: t.avgScore
      })),
      isMultiEnvChart: false
    };
  }, [environmentFilter, qualityTrendsByEnv, qualityTrends]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <p className="text-lg font-medium">Failed to load dashboard</p>
          <p className="text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          <span className="font-semibold text-orange-500">TORQE</span> — T-MSIS Outcome Review Quality Engine
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Submission Deadline */}
        <Card className={`shadow-sm border-l-4 ${
          deadlineUrgency === "critical" ? "border-l-red-500" :
          deadlineUrgency === "warning" ? "border-l-amber-500" :
          "border-l-emerald-500"
        }`}>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Submission Deadline
            </CardDescription>
            <CardTitle className={`text-4xl font-bold ${
              deadlineUrgency === "critical" ? "text-red-500" :
              deadlineUrgency === "warning" ? "text-amber-500" :
              "text-emerald-500"
            }`}>
              {daysUntilDeadline} days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-muted-foreground">
              Official submissions due by 10th
            </div>
          </CardContent>
        </Card>

        {/* In Progress */}
        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <Loader2 className={`h-4 w-4 ${processingCount > 0 ? "animate-spin text-orange-500" : ""}`} />
              In Progress
            </CardDescription>
            <CardTitle className="text-4xl font-bold">
              {processingCount}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-muted-foreground">
              {processingCount > 0
                ? "Submissions processing..."
                : "No active processing"}
            </div>
          </CardContent>
        </Card>

        {/* Failed Measures */}
        <Card className={`shadow-sm ${failedMeasures > 0 ? "border-red-200" : ""}`}>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <AlertCircle className={`h-4 w-4 ${failedMeasures > 0 ? "text-red-500" : ""}`} />
              Failed Measures
            </CardDescription>
            <CardTitle className={`text-4xl font-bold ${failedMeasures > 0 ? "text-red-500" : ""}`}>
              {failedMeasures}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-muted-foreground">
              {dashboardData?.measureSummary?.flagged || 0} flagged measures
            </div>
          </CardContent>
        </Card>

        {/* Average Quality Score */}
        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <Activity className="h-4 w-4" />
              Avg Quality Score
            </CardDescription>
            <CardTitle className="text-4xl font-bold">
              {dashboardData?.averageQualityScore?.toFixed(1) || 0}%
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-muted-foreground">
              {dashboardData?.measureSummary?.total || 0} total measures
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quality Trends Chart - 2 cols */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle>Quality Score Trends</CardTitle>
              <CardDescription>Historical view of data quality performance</CardDescription>
            </div>
            <Select
              value={String(trendMonths)}
              onValueChange={(value) => setTrendMonths(Number(value))}
            >
              <SelectTrigger className="w-[120px]">
                <SelectValue placeholder="Select period" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3">3 Months</SelectItem>
                <SelectItem value="6">6 Months</SelectItem>
                <SelectItem value="12">1 Year</SelectItem>
                <SelectItem value="18">18 Months</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="h-[280px]">
            {isTrendsLoading ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              </div>
            ) : chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorProduction" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorTest" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tickMargin={10}
                    fontSize={12}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    fontSize={12}
                    stroke="hsl(var(--muted-foreground))"
                    domain={[0, 100]}
                    tickFormatter={(value) => `${value}%`}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid hsl(var(--border))',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                      backgroundColor: 'hsl(var(--card))'
                    }}
                    formatter={(value: number, name: string) => [
                      `${value}%`,
                      isMultiEnvChart
                        ? (name === 'production' ? 'Production' : name === 'test' ? 'Test' : 'Quality Score')
                        : 'Quality Score'
                    ]}
                  />
                  {isMultiEnvChart && (
                    <Legend
                      verticalAlign="top"
                      align="right"
                      height={36}
                      formatter={(value: string) => (
                        <span style={{ color: 'hsl(var(--foreground))', fontSize: '12px' }}>
                          {value === 'production' ? 'Production' : value === 'test' ? 'Test' : value}
                        </span>
                      )}
                    />
                  )}
                  {isMultiEnvChart && (
                    <Area
                      type="monotone"
                      dataKey="production"
                      name="production"
                      stroke="#10b981"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorProduction)"
                      connectNulls
                      isAnimationActive={false}
                    />
                  )}
                  {isMultiEnvChart && (
                    <Area
                      type="monotone"
                      dataKey="test"
                      name="test"
                      stroke="#f59e0b"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorTest)"
                      connectNulls
                      isAnimationActive={false}
                    />
                  )}
                  {!isMultiEnvChart && (
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke="#f97316"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorScore)"
                      connectNulls
                      isAnimationActive={false}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                No trend data available
              </div>
            )}
          </CardContent>
        </Card>

        {/* Status Summary - 1 col */}
        <Card className="flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Status Summary
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {Object.entries(dashboardData?.statusCounts || {}).map(([status, count]) => (
              <div key={status} className="flex items-center justify-between p-2 rounded-lg border">
                <div className="flex items-center gap-2">
                  <div className={`h-2 w-2 rounded-full ${
                    status === 'completed' ? 'bg-emerald-500' :
                    status === 'processing' || status === 'submitted' ? 'bg-blue-500' :
                    status === 'failed' ? 'bg-red-500' :
                    status === 'draft' ? 'bg-gray-400' :
                    'bg-amber-500'
                  }`} />
                  <span className="text-sm capitalize">{status}</span>
                </div>
                <span className="font-bold">{count}</span>
              </div>
            ))}
            {Object.keys(dashboardData?.statusCounts || {}).length === 0 && (
              <div className="text-center text-muted-foreground py-4">
                No submissions yet
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Submissions - 2 cols */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle>Recent Submissions</CardTitle>
            <CardDescription>Latest submission activity</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {submissions.length > 0 ? submissions.map(sub => (
                <Link key={sub.id} href={`/submissions/${sub.ticket_number}`}>
                  <div className="px-4 py-3 hover:bg-muted/50 cursor-pointer transition-colors flex justify-between items-center group">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm group-hover:text-primary transition-colors">
                          {sub.ticket_number}
                        </span>
                        <div className={`h-1.5 w-1.5 rounded-full ${
                          sub.environment === "P" || sub.environment === "Production" ? "bg-emerald-500" : "bg-amber-500"
                        }`} />
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {sub.state_code} • {sub.period_display} • {sub.environment === "P" || sub.environment === "Production" ? "P" : "T"}
                      </div>
                    </div>
                    <Badge
                      variant="secondary"
                      className={`text-xs ${
                        sub.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
                        sub.status === 'processing' || sub.status === 'submitted' ? 'bg-blue-100 text-blue-700' :
                        sub.status === 'failed' ? 'bg-red-100 text-red-700' :
                        sub.status === 'draft' ? 'bg-gray-100 text-gray-700' :
                        'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {sub.quality_score ? `${sub.quality_score}%` : sub.status}
                    </Badge>
                  </div>
                </Link>
              )) : (
                <div className="px-4 py-8 text-center text-muted-foreground">
                  No submissions found
                </div>
              )}
            </div>
          </CardContent>
          <CardFooter className="pt-2 border-t">
            <Link href="/submissions" className="w-full">
              <Button variant="ghost" size="sm" className="w-full text-xs">View All Submissions</Button>
            </Link>
          </CardFooter>
        </Card>

        {/* Environment Distribution - 1 col */}
        <Card className="flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">By Environment</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {Object.entries(dashboardData?.environmentCounts || {}).map(([env, count]) => {
              const isProduction = env === 'P' || env === 'Production';
              const displayName = isProduction ? 'Production' : 'Test';
              return (
                <div key={env} className="flex items-center justify-between p-2 rounded-lg border">
                  <div className="flex items-center gap-2">
                    <div className={`h-2 w-2 rounded-full ${
                      isProduction ? 'bg-emerald-500' : 'bg-amber-500'
                    }`} />
                    <span className="text-sm">{displayName}</span>
                  </div>
                  <span className="font-bold">{count}</span>
                </div>
              );
            })}
            {Object.keys(dashboardData?.environmentCounts || {}).length === 0 && (
              <div className="text-center text-muted-foreground py-4">
                No data available
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
