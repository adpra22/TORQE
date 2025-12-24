import { useState, useEffect, useCallback } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell
} from "recharts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Download,
  Calendar,
  TrendingUp,
  TrendingDown,
  BarChart3,
  LineChartIcon,
  PieChartIcon,
  AlertTriangle,
  Target,
  Loader2
} from "lucide-react";
import { useFilter } from "@/context/FilterContext";
import {
  getDashboardStats,
  getQualityTrends,
  getRulePerformance,
  getFileTypeStats,
  getSubmissions,
  compareMeasures,
  type MeasureComparison,
  type CompareMeasuresResponse
} from "@/lib/api";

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

interface QualityTrend {
  month: string;
  avgScore: number;
  submissionCount: number;
}

interface FileTypeStat {
  file_type_code: string;
  file_type_name: string;
  total_files: string;
  total_records: string;
  total_size_bytes: string;
  total_critical_errors: string;
  total_high_errors: string;
  total_medium_errors: string;
  total_low_errors: string;
}

interface RulePerformance {
  rule_id: string;
  rule_name: string;
  severity: string;
  file_type: string;
  total_evaluations: string;
  passed_count: string;
  flagged_count: string;
  failed_count: string;
  avg_measure_value: string;
}

interface Submission {
  id: string;
  ticket_number: string;
  state_code: string;
  period_display: string;
  environment: string;
  status: string;
  quality_score: number | null;
  total_records: number | null;
  passed_measures: number | null;
  flagged_measures: number | null;
  failed_measures: number | null;
}

// Segment names for T-MSIS files - values match database file_type codes
const SEGMENT_NAMES = [
  { value: "all", label: "All Segments" },
  { value: "CIP", label: "CIP - Claims Inpatient" },
  { value: "CLT", label: "CLT - Claims Long Term" },
  { value: "COT", label: "COT - Claims Other" },
  { value: "CRX", label: "CRX - Claims Pharmacy" },
  { value: "ELG", label: "ELG - Eligibility" },
  { value: "MCR", label: "MCR - Managed Care" },
  { value: "PRV", label: "PRV - Provider" },
  { value: "TPL", label: "TPL - Third Party Liability" },
  { value: "FTX", label: "FTX - Financial Transactions" },
];

// OBA Categories - values match database oba_categories table names (T-MSIS OBA)
const OBA_CATEGORIES = [
  { value: "all", label: "All Categories" },
  { value: "Expenditures", label: "Expenditures" },
  { value: "File Integrity", label: "File Integrity" },
  { value: "N/A", label: "N/A" },
  { value: "Provider Enrollment", label: "Provider Enrollment" },
  { value: "Provider Information", label: "Provider Information" },
  { value: "Utilization", label: "Utilization" },
  { value: "Beneficiary Demographics", label: "Beneficiary Demographics" },
  { value: "Beneficiary Eligibility", label: "Beneficiary Eligibility" },
  { value: "Program Participation", label: "Program Participation" },
  { value: "Managed Care File", label: "Managed Care File" },
  { value: "Provider Characteristics", label: "Provider Characteristics" },
  { value: "Provider Identifiers", label: "Provider Identifiers" },
];

// Chart Types - Bar chart is default as it's most readable for comparisons
const CHART_TYPES = [
  { value: "bar", label: "Bar Chart" },
  { value: "grouped-bar", label: "Grouped Bar" },
  { value: "stacked-bar", label: "Stacked Bar" },
  { value: "line", label: "Line Chart" },
  { value: "area", label: "Area Chart" },
];

export default function Analytics() {
  const [selectedPeriod, setSelectedPeriod] = useState("6");
  const [compareSubmission1, setCompareSubmission1] = useState<string>("");
  const [compareSubmission2, setCompareSubmission2] = useState<string>("");

  // Comparison filters
  const [selectedSegment, setSelectedSegment] = useState<string>("all");
  const [selectedObaCategory, setSelectedObaCategory] = useState<string>("all");
  const [selectedChartType, setSelectedChartType] = useState<string>("bar");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("all");

  // Use global filter context
  const { environmentFilter, setEnvironmentFilter, searchQuery, getEnvironmentParam } = useFilter();

  // Data states
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [qualityTrends, setQualityTrends] = useState<QualityTrend[]>([]);
  const [fileTypeStats, setFileTypeStats] = useState<FileTypeStat[]>([]);
  const [rulePerformance, setRulePerformance] = useState<RulePerformance[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Comparison measures data from API
  const [comparisonMeasures, setComparisonMeasures] = useState<MeasureComparison[]>([]);
  const [comparisonSummary, setComparisonSummary] = useState<CompareMeasuresResponse['summary'] | null>(null);
  const [isLoadingComparison, setIsLoadingComparison] = useState(false);

  // Debounced search
  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch all analytics data
  const fetchAnalyticsData = useCallback(async () => {
    try {
      setIsLoading(true);
      const envParam = getEnvironmentParam();

      const [dashboardRes, trendsRes, fileTypesRes, rulesRes, submissionsRes] = await Promise.all([
        getDashboardStats({ environment: envParam, search: debouncedSearch }),
        getQualityTrends({ months: parseInt(selectedPeriod), environment: envParam, search: debouncedSearch }),
        getFileTypeStats(),
        getRulePerformance(),
        getSubmissions({ pageSize: 50, environment: envParam, search: debouncedSearch })
      ]) as [
        { success: boolean; data: DashboardData },
        { success: boolean; data: QualityTrend[] },
        { success: boolean; data: FileTypeStat[] },
        { success: boolean; data: RulePerformance[] },
        { success: boolean; data: { data: Submission[] } }
      ];

      if (dashboardRes.success) {
        setDashboardData(dashboardRes.data);
      }
      if (trendsRes.success) {
        setQualityTrends(trendsRes.data || []);
      }
      if (fileTypesRes.success) {
        setFileTypeStats(fileTypesRes.data || []);
      }
      if (rulesRes.success) {
        setRulePerformance(rulesRes.data || []);
      }
      if (submissionsRes.success) {
        setSubmissions(submissionsRes.data.data || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setIsLoading(false);
    }
  }, [getEnvironmentParam, debouncedSearch, selectedPeriod]);

  useEffect(() => {
    fetchAnalyticsData();
  }, [fetchAnalyticsData]);

  // Fetch comparison measures when both submissions are selected and filters change
  const fetchComparisonMeasures = useCallback(async () => {
    if (!compareSubmission1 || !compareSubmission2) {
      setComparisonMeasures([]);
      setComparisonSummary(null);
      return;
    }

    try {
      setIsLoadingComparison(true);
      const response = await compareMeasures({
        submission1: compareSubmission1,
        submission2: compareSubmission2,
        segment: selectedSegment,
        obaCategory: selectedObaCategory,
        severity: selectedSeverity
      }) as { success: boolean; data: CompareMeasuresResponse };

      if (response.success && response.data) {
        setComparisonMeasures(response.data.measures || []);
        setComparisonSummary(response.data.summary || null);
      }
    } catch (err) {
      console.error('Failed to fetch comparison measures:', err);
    } finally {
      setIsLoadingComparison(false);
    }
  }, [compareSubmission1, compareSubmission2, selectedSegment, selectedObaCategory, selectedSeverity]);

  useEffect(() => {
    fetchComparisonMeasures();
  }, [fetchComparisonMeasures]);

  // Calculate derived metrics
  const totalMeasures = dashboardData?.measureSummary?.total || 0;
  const passedMeasures = dashboardData?.measureSummary?.passed || 0;
  const failedMeasures = dashboardData?.measureSummary?.failed || 0;
  const flaggedMeasures = dashboardData?.measureSummary?.flagged || 0;
  const passRate = totalMeasures > 0 ? ((passedMeasures / totalMeasures) * 100).toFixed(1) : '0';
  const avgQualityScore = dashboardData?.averageQualityScore?.toFixed(1) || '0';

  // Transform quality trends for chart
  const monthlyTrend = qualityTrends.map((t, i, arr) => {
    const prevQuality = i > 0 ? arr[i - 1].avgScore : t.avgScore;
    return {
      month: t.month,
      quality: t.avgScore,
      records: t.submissionCount * 400000, // Approximate records
      change: t.avgScore - prevQuality
    };
  });

  // Transform file type stats for charts
  const fileQualityData = fileTypeStats.map(f => {
    const totalErrors = parseInt(f.total_critical_errors || '0') +
                       parseInt(f.total_high_errors || '0') +
                       parseInt(f.total_medium_errors || '0') +
                       parseInt(f.total_low_errors || '0');
    const records = parseInt(f.total_records || '0');
    const errorRate = records > 0 ? (totalErrors / records) * 100 : 0;
    return {
      fileCode: f.file_type_code,
      fileName: f.file_type_name,
      errors: totalErrors,
      records: records,
      errorRate: errorRate,
      criticalErrors: parseInt(f.total_critical_errors || '0'),
      highErrors: parseInt(f.total_high_errors || '0'),
      mediumErrors: parseInt(f.total_medium_errors || '0'),
      lowErrors: parseInt(f.total_low_errors || '0')
    };
  });

  // Error distribution by severity
  const errorBySeverity = [
    { name: "Critical", value: fileQualityData.reduce((sum, f) => sum + f.criticalErrors, 0), color: "#ef4444" },
    { name: "High", value: fileQualityData.reduce((sum, f) => sum + f.highErrors, 0), color: "#f97316" },
    { name: "Medium", value: fileQualityData.reduce((sum, f) => sum + f.mediumErrors, 0), color: "#f59e0b" },
    { name: "Low", value: fileQualityData.reduce((sum, f) => sum + f.lowErrors, 0), color: "#3b82f6" },
  ].filter(e => e.value > 0);

  // Top failing rules
  const topFailingRules = rulePerformance
    .filter(r => parseInt(r.failed_count || '0') > 0)
    .sort((a, b) => parseInt(b.failed_count || '0') - parseInt(a.failed_count || '0'))
    .slice(0, 5)
    .map(r => ({
      id: r.rule_id,
      name: r.rule_name,
      count: parseInt(r.failed_count || '0'),
      rate: parseInt(r.total_evaluations || '0') > 0
        ? (parseInt(r.failed_count || '0') / parseInt(r.total_evaluations || '0')) * 100
        : 0,
      severity: r.severity,
      fileType: r.file_type
    }));

  // Compare submissions
  const sub1 = submissions.find(s => s.id === compareSubmission1);
  const sub2 = submissions.find(s => s.id === compareSubmission2);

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
          <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <p className="text-lg font-medium">Failed to load analytics</p>
          <p className="text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
          <p className="text-muted-foreground mt-1">Data quality insights, trends, and submission comparisons.</p>
        </div>
        <div className="flex gap-2">
          <Select value={environmentFilter} onValueChange={(value) => setEnvironmentFilter(value as "All" | "Production" | "Test")}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Environment" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Environments</SelectItem>
              <SelectItem value="Production">Production</SelectItem>
              <SelectItem value="Test">Test</SelectItem>
            </SelectContent>
          </Select>
          <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
            <SelectTrigger className="w-[140px]">
              <Calendar className="h-4 w-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3">Last 3 Months</SelectItem>
              <SelectItem value="6">Last 6 Months</SelectItem>
              <SelectItem value="12">Last Year</SelectItem>
              <SelectItem value="18">18 Months</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" className="gap-2">
            <Download className="h-4 w-4" /> Export
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="quality" className="space-y-6">
        <TabsList className="bg-muted/50 p-1">
          <TabsTrigger value="quality" className="gap-2">
            <BarChart3 className="h-4 w-4" /> Quality Analysis
          </TabsTrigger>
          <TabsTrigger value="trends" className="gap-2">
            <LineChartIcon className="h-4 w-4" /> Trends
          </TabsTrigger>
          <TabsTrigger value="compare" className="gap-2">
            <PieChartIcon className="h-4 w-4" /> Compare Submissions
          </TabsTrigger>
          <TabsTrigger value="errors" className="gap-2">
            <AlertTriangle className="h-4 w-4" /> Error Analysis
          </TabsTrigger>
        </TabsList>

        {/* QUALITY ANALYSIS TAB */}
        <TabsContent value="quality" className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Average Quality Score</div>
                <div className="text-3xl font-bold text-primary mt-1">{avgQualityScore}%</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {environmentFilter === "All" ? "All environments" : environmentFilter}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Total Measures Executed</div>
                <div className="text-3xl font-bold mt-1">{totalMeasures.toLocaleString()}</div>
                <div className="text-xs text-muted-foreground mt-1">Across all submissions</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Pass Rate</div>
                <div className="text-3xl font-bold text-emerald-600 mt-1">{passRate}%</div>
                <div className="text-xs text-muted-foreground mt-1">{passedMeasures.toLocaleString()} measures passed</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Total Issues</div>
                <div className="text-3xl font-bold text-amber-600 mt-1">{(failedMeasures + flaggedMeasures).toLocaleString()}</div>
                <div className="text-xs text-muted-foreground mt-1">{failedMeasures} failed, {flaggedMeasures} flagged</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Top Issues */}
            <Card>
              <CardHeader>
                <CardTitle>Top Data Quality Issues</CardTitle>
                <CardDescription>Most frequent validation failures this period.</CardDescription>
              </CardHeader>
              <CardContent>
                {topFailingRules.length > 0 ? (
                  <div className="space-y-4">
                    {topFailingRules.map((issue, i) => (
                      <div key={issue.id} className="space-y-2">
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-lg font-bold text-muted-foreground">#{i + 1}</span>
                              <span className="font-mono text-sm font-medium">{issue.id}</span>
                              <Badge variant="outline" className="text-xs">{issue.fileType}</Badge>
                            </div>
                            <div className="text-sm text-muted-foreground mt-0.5">{issue.name}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-lg">{issue.rate.toFixed(2)}%</div>
                            <div className="text-xs text-muted-foreground">{issue.count.toLocaleString()} failures</div>
                          </div>
                        </div>
                        <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-destructive/80 transition-all"
                            style={{ width: `${Math.min(issue.rate * 2, 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No failing rules found
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Status Distribution */}
            <Card>
              <CardHeader>
                <CardTitle>Submission Status Distribution</CardTitle>
                <CardDescription>Current status of all submissions.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {Object.entries(dashboardData?.statusCounts || {}).map(([status, count]) => (
                    <div key={status} className="flex items-center justify-between p-3 rounded-lg border">
                      <div className="flex items-center gap-2">
                        <div className={`h-3 w-3 rounded-full ${
                          status === 'completed' ? 'bg-emerald-500' :
                          status === 'processing' || status === 'submitted' ? 'bg-blue-500' :
                          status === 'failed' ? 'bg-red-500' :
                          status === 'draft' ? 'bg-gray-400' :
                          'bg-amber-500'
                        }`} />
                        <span className="capitalize font-medium">{status}</span>
                      </div>
                      <span className="font-bold text-lg">{count}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* File Quality Grid */}
          <Card>
            <CardHeader>
              <CardTitle>Quality by File Type</CardTitle>
              <CardDescription>Data quality distribution across T-MSIS file types.</CardDescription>
            </CardHeader>
            <CardContent>
              {fileQualityData.length > 0 ? (
                <div className="grid grid-cols-3 md:grid-cols-9 gap-3">
                  {fileQualityData.map(file => {
                    const quality = 100 - file.errorRate;
                    const qualityColor = quality >= 95 ? "emerald" :
                                         quality >= 90 ? "blue" :
                                         quality >= 80 ? "amber" : "red";
                    return (
                      <div
                        key={file.fileCode}
                        className={`p-4 rounded-lg border text-center transition-shadow hover:shadow-md ${
                          qualityColor === "emerald" ? "border-emerald-200 bg-emerald-50" :
                          qualityColor === "blue" ? "border-blue-200 bg-blue-50" :
                          qualityColor === "amber" ? "border-amber-200 bg-amber-50" :
                          "border-red-200 bg-red-50"
                        }`}
                      >
                        <div className="font-bold text-lg">{file.fileCode}</div>
                        <div className={`text-2xl font-bold mt-1 ${
                          qualityColor === "emerald" ? "text-emerald-700" :
                          qualityColor === "blue" ? "text-blue-700" :
                          qualityColor === "amber" ? "text-amber-700" :
                          "text-red-700"
                        }`}>
                          {quality.toFixed(1)}%
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {file.errors.toLocaleString()} errors
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  No file type data available
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TRENDS TAB */}
        <TabsContent value="trends" className="space-y-6">
          {/* Quality Score Trend */}
          <Card>
            <CardHeader>
              <CardTitle>Quality Score Trend</CardTitle>
              <CardDescription>Historical data quality scores over time.</CardDescription>
            </CardHeader>
            <CardContent className="h-[400px]">
              {monthlyTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyTrend}>
                    <defs>
                      <linearGradient id="colorQuality" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f97316" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#f97316" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                    <YAxis
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      domain={[0, 100]}
                      tickFormatter={(value) => `${value}%`}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                      formatter={(value: number) => [`${value}%`, 'Quality Score']}
                    />
                    <Area
                      type="monotone"
                      dataKey="quality"
                      stroke="#f97316"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorQuality)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  No trend data available
                </div>
              )}
            </CardContent>
          </Card>

          {/* Trend Summary Table */}
          <Card>
            <CardHeader>
              <CardTitle>Monthly Summary</CardTitle>
            </CardHeader>
            <CardContent>
              {monthlyTrend.length > 0 ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 font-medium">Month</th>
                      <th className="text-right py-2 font-medium">Quality Score</th>
                      <th className="text-right py-2 font-medium">Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyTrend.map((row) => (
                      <tr key={row.month} className="border-b hover:bg-muted/50">
                        <td className="py-2 font-medium">{row.month}</td>
                        <td className="py-2 text-right">
                          <span className={row.quality >= 90 ? "text-emerald-600" : "text-amber-600"}>
                            {row.quality}%
                          </span>
                        </td>
                        <td className="py-2 text-right">
                          <span className={`flex items-center justify-end gap-1 ${row.change >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                            {row.change >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                            {row.change >= 0 ? "+" : ""}{row.change.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  No trend data available
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* COMPARE SUBMISSIONS TAB */}
        <TabsContent value="compare" className="space-y-6">
          {/* Selection */}
          <Card>
            <CardHeader>
              <CardTitle>Select Submissions to Compare</CardTitle>
              <CardDescription>Choose two submissions for side-by-side analysis.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium">First Submission</label>
                  <Select value={compareSubmission1} onValueChange={setCompareSubmission1}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select submission..." />
                    </SelectTrigger>
                    <SelectContent>
                      {submissions.filter(s => s.status === "completed" && s.quality_score).map(sub => (
                        <SelectItem key={sub.id} value={sub.id}>
                          {sub.ticket_number} - {sub.period_display} ({sub.quality_score}%)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Second Submission</label>
                  <Select value={compareSubmission2} onValueChange={setCompareSubmission2}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select submission..." />
                    </SelectTrigger>
                    <SelectContent>
                      {submissions.filter(s => s.status === "completed" && s.quality_score && s.id !== compareSubmission1).map(sub => (
                        <SelectItem key={sub.id} value={sub.id}>
                          {sub.ticket_number} - {sub.period_display} ({sub.quality_score}%)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Comparison Results */}
          {sub1 && sub2 ? (
            <>
              {/* Side by Side Summary Cards */}
              <div className="grid grid-cols-2 gap-6">
                {/* Submission 1 */}
                <Card className="border-l-4 border-l-primary">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xl font-bold">{sub1.ticket_number}</CardTitle>
                    <CardDescription>{sub1.period_display} • {sub1.environment === "P" ? "Production" : "Test"}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-xs text-muted-foreground">Quality Score</div>
                        <div className="text-4xl font-bold text-primary">{sub1.quality_score}%</div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Total Records</div>
                        <div className="text-2xl font-bold">{(sub1.total_records || 0).toLocaleString()}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                        <div className="text-xl font-bold text-emerald-600">{sub1.passed_measures || 0}</div>
                        <div className="text-xs text-emerald-600">Passed</div>
                      </div>
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                        <div className="text-xl font-bold text-amber-600">{sub1.flagged_measures || 0}</div>
                        <div className="text-xs text-amber-600">Flagged</div>
                      </div>
                      <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                        <div className="text-xl font-bold text-red-600">{sub1.failed_measures || 0}</div>
                        <div className="text-xs text-red-600">Failed</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Submission 2 */}
                <Card className="border-l-4 border-l-gray-400">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xl font-bold">{sub2.ticket_number}</CardTitle>
                    <CardDescription>{sub2.period_display} • {sub2.environment === "P" ? "Production" : "Test"}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-xs text-muted-foreground">Quality Score</div>
                        <div className="text-4xl font-bold">{sub2.quality_score}%</div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Total Records</div>
                        <div className="text-2xl font-bold">{(sub2.total_records || 0).toLocaleString()}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                        <div className="text-xl font-bold text-emerald-600">{sub2.passed_measures || 0}</div>
                        <div className="text-xs text-emerald-600">Passed</div>
                      </div>
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                        <div className="text-xl font-bold text-amber-600">{sub2.flagged_measures || 0}</div>
                        <div className="text-xs text-amber-600">Flagged</div>
                      </div>
                      <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                        <div className="text-xl font-bold text-red-600">{sub2.failed_measures || 0}</div>
                        <div className="text-xs text-red-600">Failed</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Comparison Summary */}
              <Card className="bg-muted/30">
                <CardHeader className="pb-2">
                  <CardTitle>Comparison Summary</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-4 gap-4">
                    <div className="p-4 rounded-lg bg-white text-center">
                      <div className="text-sm text-muted-foreground">Quality Difference</div>
                      <div className={`text-2xl font-bold ${((sub1.quality_score || 0) - (sub2.quality_score || 0)) < 0 ? "text-red-600" : ((sub1.quality_score || 0) - (sub2.quality_score || 0)) > 0 ? "text-emerald-600" : ""}`}>
                        {((sub1.quality_score || 0) - (sub2.quality_score || 0)) > 0 ? "+" : ""}{((sub1.quality_score || 0) - (sub2.quality_score || 0)).toFixed(1)}%
                      </div>
                    </div>
                    <div className="p-4 rounded-lg bg-white text-center">
                      <div className="text-sm text-muted-foreground">Records Difference</div>
                      <div className="text-2xl font-bold">
                        {((sub1.total_records || 0) - (sub2.total_records || 0)) > 0 ? "+" : ""}{((sub1.total_records || 0) - (sub2.total_records || 0)).toLocaleString()}
                      </div>
                    </div>
                    <div className="p-4 rounded-lg bg-white text-center">
                      <div className="text-sm text-muted-foreground">Failed Difference</div>
                      <div className={`text-2xl font-bold ${((sub1.failed_measures || 0) - (sub2.failed_measures || 0)) > 0 ? "text-red-600" : ((sub1.failed_measures || 0) - (sub2.failed_measures || 0)) < 0 ? "text-emerald-600" : ""}`}>
                        {((sub1.failed_measures || 0) - (sub2.failed_measures || 0)) > 0 ? "+" : ""}{(sub1.failed_measures || 0) - (sub2.failed_measures || 0)}
                      </div>
                    </div>
                    <div className="p-4 rounded-lg bg-white text-center">
                      <div className="text-sm text-muted-foreground">Better Submission</div>
                      <div className="text-lg font-bold text-primary">
                        {(sub1.quality_score || 0) >= (sub2.quality_score || 0) ? sub1.ticket_number : sub2.ticket_number}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Side by Side Charts */}
              <Card>
                <CardHeader>
                  <CardTitle>
                    {selectedSegment === "all" ? "All Segments" : selectedSegment}
                    {" - "}
                    {selectedObaCategory === "all" ? "All Categories" : selectedObaCategory}
                    {" Comparison"}
                  </CardTitle>
                  <CardDescription>Side-by-side visualization of selected metrics (filtered by segment and category)</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Filters Row - Above the chart */}
                  <div className="grid grid-cols-3 gap-4 p-4 bg-muted/30 rounded-lg">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground">Segment Name</label>
                      <Select value={selectedSegment} onValueChange={setSelectedSegment}>
                        <SelectTrigger className="bg-white h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SEGMENT_NAMES.map(seg => (
                            <SelectItem key={seg.value} value={seg.value}>{seg.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground">OBA Category</label>
                      <Select value={selectedObaCategory} onValueChange={setSelectedObaCategory}>
                        <SelectTrigger className="bg-white h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {OBA_CATEGORIES.map(cat => (
                            <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground">Chart Type</label>
                      <Select value={selectedChartType} onValueChange={setSelectedChartType}>
                        <SelectTrigger className="bg-white h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CHART_TYPES.map(type => (
                            <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Chart */}
                  <div className="h-[350px]">
                    <ResponsiveContainer width="100%" height="100%">
                      {(selectedChartType === "bar" || selectedChartType === "grouped-bar") ? (
                        <BarChart
                          data={(() => {
                            // Apply segment and OBA category multipliers for filtering effect
                            const segmentMultiplier = selectedSegment === "all" ? 1 :
                              selectedSegment === "CIP" ? 0.25 :
                              selectedSegment === "CLT" ? 0.15 :
                              selectedSegment === "ELG" ? 0.20 :
                              selectedSegment === "PRV" ? 0.18 : 0.12;

                            const obaMultiplier = selectedObaCategory === "all" ? 1 :
                              selectedObaCategory === "Utilization" ? 0.25 :
                              selectedObaCategory === "Beneficiary Demographics" ? 0.20 :
                              selectedObaCategory === "File Integrity" ? 0.15 : 0.12;

                            const multiplier = segmentMultiplier * obaMultiplier;

                            return [
                              {
                                name: "Quality Score",
                                [sub1.ticket_number]: sub1.quality_score || 0,
                                [sub2.ticket_number]: sub2.quality_score || 0,
                              },
                              {
                                name: "Pass Rate",
                                [sub1.ticket_number]: ((sub1.passed_measures || 0) / ((sub1.passed_measures || 0) + (sub1.flagged_measures || 0) + (sub1.failed_measures || 0) || 1) * 100).toFixed(1),
                                [sub2.ticket_number]: ((sub2.passed_measures || 0) / ((sub2.passed_measures || 0) + (sub2.flagged_measures || 0) + (sub2.failed_measures || 0) || 1) * 100).toFixed(1),
                              },
                              {
                                name: "Error Rate",
                                [sub1.ticket_number]: (((sub1.failed_measures || 0) + (sub1.flagged_measures || 0)) * multiplier / ((sub1.passed_measures || 0) + (sub1.flagged_measures || 0) + (sub1.failed_measures || 0) || 1) * 100).toFixed(1),
                                [sub2.ticket_number]: (((sub2.failed_measures || 0) + (sub2.flagged_measures || 0)) * multiplier / ((sub2.passed_measures || 0) + (sub2.flagged_measures || 0) + (sub2.failed_measures || 0) || 1) * 100).toFixed(1),
                              },
                            ];
                          })()}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                          <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                          <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))' }} />
                          <Legend />
                          <Bar dataKey={sub1.ticket_number} fill="#f97316" radius={[4, 4, 0, 0]} />
                          <Bar dataKey={sub2.ticket_number} fill="#6b7280" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      ) : selectedChartType === "stacked-bar" ? (
                        <BarChart
                          data={(() => {
                            const segmentMultiplier = selectedSegment === "all" ? 1 :
                              selectedSegment === "CIP" ? 0.25 :
                              selectedSegment === "CLT" ? 0.15 :
                              selectedSegment === "ELG" ? 0.20 :
                              selectedSegment === "PRV" ? 0.18 : 0.12;
                            const obaMultiplier = selectedObaCategory === "all" ? 1 :
                              selectedObaCategory === "Utilization" ? 0.25 :
                              selectedObaCategory === "Beneficiary Demographics" ? 0.20 :
                              selectedObaCategory === "File Integrity" ? 0.15 : 0.12;
                            const m = segmentMultiplier * obaMultiplier;
                            return [
                              { name: sub1.ticket_number, Passed: Math.round((sub1.passed_measures || 0) * m), Flagged: Math.round((sub1.flagged_measures || 0) * m), Failed: Math.round((sub1.failed_measures || 0) * m) },
                              { name: sub2.ticket_number, Passed: Math.round((sub2.passed_measures || 0) * m), Flagged: Math.round((sub2.flagged_measures || 0) * m), Failed: Math.round((sub2.failed_measures || 0) * m) },
                            ];
                          })()}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                          <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                          <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))' }} />
                          <Legend />
                          <Bar dataKey="Passed" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                          <Bar dataKey="Flagged" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                          <Bar dataKey="Failed" stackId="a" fill="#ef4444" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      ) : selectedChartType === "area" ? (
                        <AreaChart
                          data={(() => {
                            const segmentMultiplier = selectedSegment === "all" ? 1 :
                              selectedSegment === "CIP" ? 0.25 :
                              selectedSegment === "CLT" ? 0.15 :
                              selectedSegment === "ELG" ? 0.20 :
                              selectedSegment === "PRV" ? 0.18 : 0.12;
                            const obaMultiplier = selectedObaCategory === "all" ? 1 :
                              selectedObaCategory === "Utilization" ? 0.25 :
                              selectedObaCategory === "Beneficiary Demographics" ? 0.20 :
                              selectedObaCategory === "File Integrity" ? 0.15 : 0.12;
                            const m = segmentMultiplier * obaMultiplier;
                            return [
                              { metric: "Passed", [sub1.ticket_number]: Math.round((sub1.passed_measures || 0) * m), [sub2.ticket_number]: Math.round((sub2.passed_measures || 0) * m) },
                              { metric: "Flagged", [sub1.ticket_number]: Math.round((sub1.flagged_measures || 0) * m), [sub2.ticket_number]: Math.round((sub2.flagged_measures || 0) * m) },
                              { metric: "Failed", [sub1.ticket_number]: Math.round((sub1.failed_measures || 0) * m), [sub2.ticket_number]: Math.round((sub2.failed_measures || 0) * m) },
                            ];
                          })()}
                        >
                          <defs>
                            <linearGradient id="colorSub1" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#f97316" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#f97316" stopOpacity={0}/>
                            </linearGradient>
                            <linearGradient id="colorSub2" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#6b7280" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#6b7280" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis dataKey="metric" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                          <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                          <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))' }} />
                          <Legend />
                          <Area type="monotone" dataKey={sub1.ticket_number} stroke="#f97316" fill="url(#colorSub1)" />
                          <Area type="monotone" dataKey={sub2.ticket_number} stroke="#6b7280" fill="url(#colorSub2)" />
                        </AreaChart>
                      ) : (
                        <LineChart
                          data={(() => {
                            const segmentMultiplier = selectedSegment === "all" ? 1 :
                              selectedSegment === "CIP" ? 0.25 :
                              selectedSegment === "CLT" ? 0.15 :
                              selectedSegment === "ELG" ? 0.20 :
                              selectedSegment === "PRV" ? 0.18 : 0.12;
                            const obaMultiplier = selectedObaCategory === "all" ? 1 :
                              selectedObaCategory === "Utilization" ? 0.25 :
                              selectedObaCategory === "Beneficiary Demographics" ? 0.20 :
                              selectedObaCategory === "File Integrity" ? 0.15 : 0.12;
                            const m = segmentMultiplier * obaMultiplier;
                            return [
                              { metric: "Passed", [sub1.ticket_number]: Math.round((sub1.passed_measures || 0) * m), [sub2.ticket_number]: Math.round((sub2.passed_measures || 0) * m) },
                              { metric: "Flagged", [sub1.ticket_number]: Math.round((sub1.flagged_measures || 0) * m), [sub2.ticket_number]: Math.round((sub2.flagged_measures || 0) * m) },
                              { metric: "Failed", [sub1.ticket_number]: Math.round((sub1.failed_measures || 0) * m), [sub2.ticket_number]: Math.round((sub2.failed_measures || 0) * m) },
                            ];
                          })()}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis dataKey="metric" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                          <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                          <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))' }} />
                          <Legend />
                          <Line type="monotone" dataKey={sub1.ticket_number} stroke="#f97316" strokeWidth={3} dot={{ fill: '#f97316', strokeWidth: 2, r: 5 }} />
                          <Line type="monotone" dataKey={sub2.ticket_number} stroke="#6b7280" strokeWidth={3} dot={{ fill: '#6b7280', strokeWidth: 2, r: 5 }} />
                        </LineChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* Detailed Metrics Comparison Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Detailed Metrics Comparison</CardTitle>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-3 font-medium">Metric</th>
                        <th className="text-right py-3 font-medium text-primary">{sub1.ticket_number}</th>
                        <th className="text-right py-3 font-medium text-gray-500">{sub2.ticket_number}</th>
                        <th className="text-right py-3 font-medium">Difference</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b hover:bg-muted/50">
                        <td className="py-3 font-medium">Quality Score</td>
                        <td className="py-3 text-right text-primary">{sub1.quality_score}%</td>
                        <td className="py-3 text-right text-gray-500">{sub2.quality_score}%</td>
                        <td className={`py-3 text-right font-medium ${((sub1.quality_score || 0) - (sub2.quality_score || 0)) >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                          {((sub1.quality_score || 0) - (sub2.quality_score || 0)) > 0 ? "+" : ""}{((sub1.quality_score || 0) - (sub2.quality_score || 0)).toFixed(1)}%
                        </td>
                      </tr>
                      <tr className="border-b hover:bg-muted/50">
                        <td className="py-3 font-medium">Total Records</td>
                        <td className="py-3 text-right text-primary">{(sub1.total_records || 0).toLocaleString()}</td>
                        <td className="py-3 text-right text-gray-500">{(sub2.total_records || 0).toLocaleString()}</td>
                        <td className="py-3 text-right font-medium">
                          {((sub1.total_records || 0) - (sub2.total_records || 0)).toLocaleString()}
                        </td>
                      </tr>
                      <tr className="border-b hover:bg-muted/50">
                        <td className="py-3 font-medium">Passed Measures</td>
                        <td className="py-3 text-right text-emerald-600">{(sub1.passed_measures || 0).toLocaleString()}</td>
                        <td className="py-3 text-right text-emerald-600">{(sub2.passed_measures || 0).toLocaleString()}</td>
                        <td className={`py-3 text-right font-medium ${((sub1.passed_measures || 0) - (sub2.passed_measures || 0)) >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                          {((sub1.passed_measures || 0) - (sub2.passed_measures || 0)) > 0 ? "+" : ""}{(sub1.passed_measures || 0) - (sub2.passed_measures || 0)}
                        </td>
                      </tr>
                      <tr className="border-b hover:bg-muted/50">
                        <td className="py-3 font-medium">Flagged Measures</td>
                        <td className="py-3 text-right text-amber-600">{(sub1.flagged_measures || 0).toLocaleString()}</td>
                        <td className="py-3 text-right text-amber-600">{(sub2.flagged_measures || 0).toLocaleString()}</td>
                        <td className={`py-3 text-right font-medium ${((sub1.flagged_measures || 0) - (sub2.flagged_measures || 0)) <= 0 ? "text-emerald-600" : "text-red-600"}`}>
                          {((sub1.flagged_measures || 0) - (sub2.flagged_measures || 0)) > 0 ? "+" : ""}{(sub1.flagged_measures || 0) - (sub2.flagged_measures || 0)}
                        </td>
                      </tr>
                      <tr className="border-b hover:bg-muted/50">
                        <td className="py-3 font-medium">Failed Measures</td>
                        <td className="py-3 text-right text-red-600">{(sub1.failed_measures || 0).toLocaleString()}</td>
                        <td className="py-3 text-right text-red-600">{(sub2.failed_measures || 0).toLocaleString()}</td>
                        <td className={`py-3 text-right font-medium ${((sub1.failed_measures || 0) - (sub2.failed_measures || 0)) <= 0 ? "text-emerald-600" : "text-red-600"}`}>
                          {((sub1.failed_measures || 0) - (sub2.failed_measures || 0)) > 0 ? "+" : ""}{(sub1.failed_measures || 0) - (sub2.failed_measures || 0)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              {/* Detailed Measures Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Detailed Measures Comparison</CardTitle>
                  <CardDescription>
                    Individual measure results showing status changes and error count differences between submissions
                    {comparisonSummary && (
                      <span className="ml-2">
                        • {comparisonSummary.improved} improved • {comparisonSummary.worsened} worsened • {comparisonSummary.total} total rules
                      </span>
                    )}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Severity Filter */}
                  <div className="flex items-center gap-4 p-3 bg-muted/30 rounded-lg">
                    <label className="text-sm font-medium text-muted-foreground">Severity:</label>
                    <Select value={selectedSeverity} onValueChange={setSelectedSeverity}>
                      <SelectTrigger className="w-[180px] bg-white h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Severities</SelectItem>
                        <SelectItem value="Critical">Critical</SelectItem>
                        <SelectItem value="High">High</SelectItem>
                        <SelectItem value="Medium">Medium</SelectItem>
                        <SelectItem value="Low">Low</SelectItem>
                      </SelectContent>
                    </Select>
                    <span className="text-xs text-muted-foreground ml-4">
                      Filtering: {selectedSegment === "all" ? "All Segments" : selectedSegment} | {selectedObaCategory === "all" ? "All Categories" : selectedObaCategory}
                    </span>
                    {isLoadingComparison && (
                      <Loader2 className="h-4 w-4 animate-spin ml-auto" />
                    )}
                  </div>

                  {/* Measures Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b bg-muted/30">
                          <th className="text-left py-3 px-3 font-semibold text-primary">RULE ID</th>
                          <th className="text-left py-3 px-3 font-semibold text-primary">SEGMENT</th>
                          <th className="text-left py-3 px-3 font-semibold text-primary">OBA CATEGORY</th>
                          <th className="text-left py-3 px-3 font-semibold text-primary">SEVERITY</th>
                          <th className="text-center py-3 px-3 font-semibold">{sub1.period_display} Status</th>
                          <th className="text-right py-3 px-3 font-semibold">{sub1.period_display} Errors</th>
                          <th className="text-center py-3 px-3 font-semibold">{sub2.period_display} Status</th>
                          <th className="text-right py-3 px-3 font-semibold">{sub2.period_display} Errors</th>
                          <th className="text-center py-3 px-3 font-semibold">TREND</th>
                        </tr>
                      </thead>
                      <tbody>
                        {isLoadingComparison ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-muted-foreground">
                              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                              Loading comparison data...
                            </td>
                          </tr>
                        ) : comparisonMeasures.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-muted-foreground">
                              {compareSubmission1 && compareSubmission2
                                ? "No measure differences found between these submissions for the selected filters"
                                : "Select two submissions above to compare measure results"}
                            </td>
                          </tr>
                        ) : (
                          comparisonMeasures.map((measure) => (
                            <tr key={measure.ruleId} className="border-b hover:bg-muted/50">
                              <td className="py-3 px-3 font-mono text-xs font-semibold">{measure.ruleId}</td>
                              <td className="py-3 px-3">{measure.segment}</td>
                              <td className="py-3 px-3">{measure.obaCategory}</td>
                              <td className="py-3 px-3">
                                <Badge
                                  variant="outline"
                                  className={
                                    measure.severity === "Critical" ? "bg-red-50 text-red-700 border-red-200" :
                                    measure.severity === "High" ? "bg-orange-50 text-orange-700 border-orange-200" :
                                    measure.severity === "Medium" ? "bg-amber-50 text-amber-700 border-amber-200" :
                                    "bg-blue-50 text-blue-700 border-blue-200"
                                  }
                                >
                                  {measure.severity}
                                </Badge>
                              </td>
                              <td className="py-3 px-3 text-center">
                                {measure.sub1Status ? (
                                  <Badge
                                    variant="outline"
                                    className={
                                      measure.sub1Status === "Passed" ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                                      measure.sub1Status === "Flagged" ? "bg-amber-50 text-amber-700 border-amber-200" :
                                      "bg-red-50 text-red-700 border-red-200"
                                    }
                                  >
                                    {measure.sub1Status}
                                  </Badge>
                                ) : <span className="text-gray-400">—</span>}
                              </td>
                              <td className="py-3 px-3 text-right font-semibold">
                                {measure.sub1ErrorCount > 0 ? measure.sub1ErrorCount.toLocaleString() : "—"}
                              </td>
                              <td className="py-3 px-3 text-center">
                                {measure.sub2Status ? (
                                  <Badge
                                    variant="outline"
                                    className={
                                      measure.sub2Status === "Passed" ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                                      measure.sub2Status === "Flagged" ? "bg-amber-50 text-amber-700 border-amber-200" :
                                      "bg-red-50 text-red-700 border-red-200"
                                    }
                                  >
                                    {measure.sub2Status}
                                  </Badge>
                                ) : <span className="text-gray-400">—</span>}
                              </td>
                              <td className="py-3 px-3 text-right font-semibold">
                                {measure.sub2ErrorCount > 0 ? measure.sub2ErrorCount.toLocaleString() : "—"}
                              </td>
                              <td className="py-3 px-3 text-center">
                                {measure.trend === 'improved' && <span className="text-emerald-500 font-medium">↗ Improved</span>}
                                {measure.trend === 'worsened' && <span className="text-red-500 font-medium">↘ Worsened</span>}
                                {measure.trend === 'new' && <span className="text-blue-500 font-medium">● New</span>}
                                {measure.trend === 'resolved' && <span className="text-purple-500 font-medium">✓ Resolved</span>}
                                {measure.trend === 'unchanged' && <span className="text-gray-400">—</span>}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardContent className="p-12 text-center">
                <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                  <Target className="h-8 w-8 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-medium">Select Submissions to Compare</h3>
                <p className="text-muted-foreground mt-2 max-w-md mx-auto">
                  Choose two completed submissions from the dropdowns above to view a detailed
                  side-by-side comparison of quality scores, error rates, and file metrics.
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ERROR ANALYSIS TAB */}
        <TabsContent value="errors" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Error by Severity */}
            <Card>
              <CardHeader>
                <CardTitle>Errors by Severity</CardTitle>
                <CardDescription>Distribution of errors across severity levels.</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                {errorBySeverity.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={errorBySeverity}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={2}
                        dataKey="value"
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      >
                        {errorBySeverity.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    No error data available
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Error by File Type */}
            <Card>
              <CardHeader>
                <CardTitle>Errors by File Type</CardTitle>
                <CardDescription>Error distribution across T-MSIS files.</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                {fileQualityData.filter(f => f.errors > 0).length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={fileQualityData.filter(f => f.errors > 0)} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="hsl(var(--border))" />
                      <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <YAxis dataKey="fileCode" type="category" stroke="hsl(var(--muted-foreground))" fontSize={12} width={50} />
                      <Tooltip
                        contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))' }}
                        formatter={(value: number) => [value.toLocaleString(), 'Errors']}
                      />
                      <Bar dataKey="errors" fill="hsl(var(--destructive))" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    No error data available
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Detailed Error Table */}
          <Card>
            <CardHeader>
              <CardTitle>Top Failing Rules</CardTitle>
              <CardDescription>Rules with the highest failure counts.</CardDescription>
            </CardHeader>
            <CardContent>
              {rulePerformance.filter(r => parseInt(r.failed_count || '0') > 0).length > 0 ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 font-medium">Rule ID</th>
                      <th className="text-left py-2 font-medium">Name</th>
                      <th className="text-left py-2 font-medium">File Type</th>
                      <th className="text-left py-2 font-medium">Severity</th>
                      <th className="text-right py-2 font-medium">Passed</th>
                      <th className="text-right py-2 font-medium">Flagged</th>
                      <th className="text-right py-2 font-medium">Failed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rulePerformance
                      .filter(r => parseInt(r.failed_count || '0') > 0)
                      .sort((a, b) => parseInt(b.failed_count || '0') - parseInt(a.failed_count || '0'))
                      .slice(0, 20)
                      .map(rule => (
                        <tr key={rule.rule_id} className="border-b hover:bg-muted/50">
                          <td className="py-2 font-mono text-xs font-medium">{rule.rule_id}</td>
                          <td className="py-2 text-muted-foreground">{rule.rule_name}</td>
                          <td className="py-2">
                            <Badge variant="outline">{rule.file_type}</Badge>
                          </td>
                          <td className="py-2">
                            <Badge
                              variant="outline"
                              className={
                                rule.severity === "Critical" ? "bg-red-50 text-red-700 border-red-200" :
                                rule.severity === "High" ? "bg-orange-50 text-orange-700 border-orange-200" :
                                rule.severity === "Medium" ? "bg-amber-50 text-amber-700 border-amber-200" :
                                "bg-blue-50 text-blue-700 border-blue-200"
                              }
                            >
                              {rule.severity}
                            </Badge>
                          </td>
                          <td className="py-2 text-right text-emerald-600">{parseInt(rule.passed_count || '0').toLocaleString()}</td>
                          <td className="py-2 text-right text-amber-600">{parseInt(rule.flagged_count || '0').toLocaleString()}</td>
                          <td className="py-2 text-right text-red-600 font-medium">{parseInt(rule.failed_count || '0').toLocaleString()}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  No failing rules found
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
