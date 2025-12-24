import { useState, useEffect } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MoreHorizontal,
  Download,
  Eye,
  RefreshCw,
  FileDiff,
  Search,
  Plus,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  FileText,
  Clock,
  X
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { Link } from "wouter";
import { getSubmissions } from "@/lib/api";
import { useFilter } from "@/context/FilterContext";

interface Submission {
  id: string;
  ticket_number: string;
  state_code: string;
  reporting_period_from: string;
  reporting_period_to: string | null;
  period_display: string;
  environment: string;
  submission_type: string;
  sequence_number: number;
  status: string;
  total_records: number | null;
  quality_score: number | null;
  submitted_at: string | null;
  created_at: string;
  submitted_by_name: string | null;
  notes: string | null;
}

interface PaginatedResponse {
  data: Submission[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export default function SubmissionsList() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pageSize: 20, totalPages: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Use global filter context
  const { environmentFilter, setEnvironmentFilter, searchQuery, setSearchQuery, getEnvironmentParam } = useFilter();
  const [statusFilter, setStatusFilter] = useState<string>("All");

  // Fetch submissions
  useEffect(() => {
    async function fetchSubmissions() {
      try {
        setIsLoading(true);
        const envParam = getEnvironmentParam();
        const params: any = {
          page: pagination.page,
          pageSize: pagination.pageSize,
        };

        if (envParam) params.environment = envParam;
        if (statusFilter !== "All") params.status = statusFilter.toLowerCase();
        if (searchQuery) params.search = searchQuery;

        const response = await getSubmissions(params);

        if (response.success) {
          const data = response.data as PaginatedResponse;
          setSubmissions(data.data || []);
          setPagination(prev => ({
            ...prev,
            total: data.total,
            totalPages: data.totalPages,
          }));
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load submissions');
      } finally {
        setIsLoading(false);
      }
    }

    fetchSubmissions();
  }, [pagination.page, environmentFilter, statusFilter, searchQuery, getEnvironmentParam]);

  // Calculate stats from current data
  const stats = {
    total: pagination.total,
    completed: submissions.filter(s => s.status === "completed").length,
    processing: submissions.filter(s => s.status === "processing" || s.status === "submitted").length,
    draft: submissions.filter(s => s.status === "draft").length,
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
      case "processing":
      case "submitted":
        return <Loader2 className="h-4 w-4 text-orange-500 animate-spin" />;
      case "validating":
        return <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />;
      case "validation_failed":
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      case "failed":
        return <AlertCircle className="h-4 w-4 text-destructive" />;
      case "draft":
        return <Clock className="h-4 w-4 text-muted-foreground" />;
      default:
        return <AlertTriangle className="h-4 w-4 text-amber-500" />;
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "completed":
        return "border-emerald-200 bg-emerald-50 text-emerald-700";
      case "processing":
      case "submitted":
        return "border-orange-200 bg-orange-50 text-orange-700";
      case "validating":
        return "border-blue-200 bg-blue-50 text-blue-700";
      case "validation_failed":
        return "border-red-200 bg-red-50 text-red-700";
      case "failed":
        return "border-destructive/20 bg-destructive/10 text-destructive";
      case "draft":
        return "border-gray-200 bg-gray-50 text-gray-700";
      default:
        return "border-amber-200 bg-amber-50 text-amber-700";
    }
  };

  const getStatusDisplayName = (status: string) => {
    switch (status) {
      case "validation_failed":
        return "Validation Failed";
      case "validating":
        return "Validating";
      default:
        return status;
    }
  };

  const clearFilters = () => {
    setSearchQuery("");
    setEnvironmentFilter("All");
    setStatusFilter("All");
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  const hasActiveFilters = searchQuery !== "" || environmentFilter !== "All" || statusFilter !== "All";

  if (error) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <p className="text-lg font-medium">Failed to load submissions</p>
          <p className="text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Submissions</h1>
          <p className="text-muted-foreground mt-1">Manage and track T-MSIS data file submissions.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2">
            <Download className="h-4 w-4" /> Export
          </Button>
          <Link href="/submissions/new">
            <Button className="gap-2">
              <Plus className="h-4 w-4" /> New Submission
            </Button>
          </Link>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => clearFilters()}>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">{stats.total}</div>
            <div className="text-xs text-muted-foreground">Total Submissions</div>
          </CardContent>
        </Card>
        <Card
          className={`cursor-pointer transition-colors ${statusFilter === "completed" ? "border-primary" : "hover:border-primary/50"}`}
          onClick={() => setStatusFilter(statusFilter === "completed" ? "All" : "completed")}
        >
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              <div className="text-2xl font-bold">{stats.completed}</div>
            </div>
            <div className="text-xs text-muted-foreground">Completed</div>
          </CardContent>
        </Card>
        <Card
          className={`cursor-pointer transition-colors ${statusFilter === "submitted" ? "border-primary" : "hover:border-primary/50"}`}
          onClick={() => setStatusFilter(statusFilter === "submitted" ? "All" : "submitted")}
        >
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 text-orange-500 animate-spin" />
              <div className="text-2xl font-bold">{stats.processing}</div>
            </div>
            <div className="text-xs text-muted-foreground">Processing</div>
          </CardContent>
        </Card>
        <Card
          className={`cursor-pointer transition-colors ${statusFilter === "draft" ? "border-primary" : "hover:border-primary/50"}`}
          onClick={() => setStatusFilter(statusFilter === "draft" ? "All" : "draft")}
        >
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-gray-500" />
              <div className="text-2xl font-bold">{stats.draft}</div>
            </div>
            <div className="text-xs text-muted-foreground">Draft</div>
          </CardContent>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card>
        {/* Filters Bar */}
        <div className="p-4 border-b">
          <div className="flex flex-col md:flex-row gap-4 items-start md:items-center">
            {/* Search */}
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by ticket number or period..."
                className="pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Filter Dropdowns */}
            <div className="flex flex-wrap gap-2">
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

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Statuses</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="processing">Processing</SelectItem>
                  <SelectItem value="validating">Validating</SelectItem>
                  <SelectItem value="validation_failed">Validation Failed</SelectItem>
                  <SelectItem value="submitted">Submitted</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>

              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1">
                  <X className="h-4 w-4" /> Clear
                </Button>
              )}
            </div>
          </div>

          {/* Active Filters Display */}
          {hasActiveFilters && (
            <div className="flex gap-2 mt-3 flex-wrap">
              {searchQuery && (
                <Badge variant="secondary" className="gap-1">
                  Search: "{searchQuery}"
                  <X className="h-3 w-3 cursor-pointer" onClick={() => setSearchQuery("")} />
                </Badge>
              )}
              {environmentFilter !== "All" && (
                <Badge variant="secondary" className="gap-1">
                  {environmentFilter}
                  <X className="h-3 w-3 cursor-pointer" onClick={() => setEnvironmentFilter("All")} />
                </Badge>
              )}
              {statusFilter !== "All" && (
                <Badge variant="secondary" className="gap-1 capitalize">
                  {statusFilter}
                  <X className="h-3 w-3 cursor-pointer" onClick={() => setStatusFilter("All")} />
                </Badge>
              )}
            </div>
          )}
        </div>

        {/* Results Count */}
        <div className="px-4 py-2 bg-muted/30 border-b text-sm text-muted-foreground">
          Showing {submissions.length} of {pagination.total} submissions
        </div>

        {/* Table */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[180px]">Ticket Number</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Environment</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead className="text-right">Records</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right w-[60px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {submissions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                    <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>No submissions found.</p>
                    {hasActiveFilters && (
                      <Button variant="link" onClick={clearFilters} className="mt-2">
                        Clear all filters
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                submissions.map((sub) => (
                  <TableRow key={sub.id} className="group">
                    <TableCell>
                      <div className="flex flex-col">
                        <Link href={`/submissions/${sub.ticket_number}`}>
                          <span className="text-primary font-medium hover:underline cursor-pointer">
                            {sub.ticket_number}
                          </span>
                        </Link>
                        {sub.sequence_number > 1 && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <RefreshCw className="h-3 w-3" /> Sequence #{sub.sequence_number}
                          </span>
                        )}
                        {sub.notes && (
                          <span className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                            {sub.notes}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">{sub.state_code}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={sub.environment === "P" || sub.environment === "Production"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-amber-200 bg-amber-50 text-amber-700"
                        }
                      >
                        {sub.environment === "P" ? "Production" : sub.environment === "T" ? "Test" : sub.environment}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium">{sub.period_display}</TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm">
                          {sub.submitted_at ? format(new Date(sub.submitted_at), 'MMM d, yyyy') : format(new Date(sub.created_at), 'MMM d, yyyy')}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(sub.submitted_at || sub.created_at), { addSuffix: true })}
                        </span>
                        {sub.submitted_by_name && (
                          <span className="text-xs text-muted-foreground">by {sub.submitted_by_name}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {sub.total_records ? sub.total_records.toLocaleString() : '-'}
                    </TableCell>
                    <TableCell className="text-right">
                      {sub.quality_score ? (
                        <span className={`font-bold ${
                          sub.quality_score >= 95 ? 'text-emerald-600' :
                          sub.quality_score >= 90 ? 'text-blue-600' :
                          sub.quality_score >= 80 ? 'text-amber-600' :
                          'text-destructive'
                        }`}>
                          {sub.quality_score}%
                        </span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`gap-1.5 capitalize ${getStatusBadgeClass(sub.status)}`}>
                        {getStatusIcon(sub.status)}
                        {getStatusDisplayName(sub.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity">
                            <span className="sr-only">Open menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <Link href={`/submissions/${sub.ticket_number}`}>
                            <DropdownMenuItem className="cursor-pointer">
                              <Eye className="mr-2 h-4 w-4" /> View Details
                            </DropdownMenuItem>
                          </Link>
                          <DropdownMenuItem className="cursor-pointer">
                            <FileDiff className="mr-2 h-4 w-4" /> Compare
                          </DropdownMenuItem>
                          <DropdownMenuItem className="cursor-pointer">
                            <Download className="mr-2 h-4 w-4" /> Export Report
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {(sub.status === "failed" || sub.status === "validation_failed") && (
                            <Link href={sub.status === "validation_failed" ? `/submissions/${sub.ticket_number}` : "/submissions/new"}>
                              <DropdownMenuItem className="cursor-pointer text-primary">
                                <RefreshCw className="mr-2 h-4 w-4" /> {sub.status === "validation_failed" ? "Fix Validation" : "Resubmit"}
                              </DropdownMenuItem>
                            </Link>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}

        {/* Pagination */}
        {submissions.length > 0 && (
          <div className="p-4 border-t flex justify-between items-center">
            <div className="text-sm text-muted-foreground">
              Page {pagination.page} of {pagination.totalPages || 1} ({pagination.total} total)
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
