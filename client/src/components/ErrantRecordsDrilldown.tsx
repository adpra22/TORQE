import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import {
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
  Download,
  AlertTriangle,
  FileText
} from "lucide-react";
import { getErrantRecords, type ErrantRecord, type ErrantRecordsResponse } from "@/lib/api";

interface ErrantRecordsDrilldownProps {
  submissionId: string;
  measureId: string;
  measureName: string;
  measureStatus: string;
  errantCount: number;
  isOpen: boolean;
  onClose: () => void;
}

export function ErrantRecordsDrilldown({
  submissionId,
  measureId,
  measureName,
  measureStatus,
  errantCount,
  isOpen,
  onClose,
}: ErrantRecordsDrilldownProps) {
  const [data, setData] = useState<ErrantRecordsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [page, setPage] = useState(1);
  const [pageSize] = useState(50);
  const [searchTerm, setSearchTerm] = useState("");
  const [severity, setSeverity] = useState<string>("all");
  const [errorCode, setErrorCode] = useState<string>("all");
  const [failedField, setFailedField] = useState<string>("all");

  const fetchData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await getErrantRecords(submissionId, measureId, {
        page,
        pageSize,
        search: searchTerm || undefined,
        severity: severity !== "all" ? severity : undefined,
        errorCode: errorCode !== "all" ? errorCode : undefined,
        failedField: failedField !== "all" ? failedField : undefined,
      });

      if (response.success) {
        setData(response.data);
      } else {
        setError("Failed to load errant records");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load errant records");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && measureId) {
      fetchData();
    }
  }, [isOpen, measureId, page, severity, errorCode, failedField]);

  // Debounced search
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (searchTerm !== "") {
        setPage(1);
        fetchData();
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleSearch = () => {
    setPage(1);
    fetchData();
  };

  const handleExport = () => {
    if (!data?.records) return;

    // Create CSV content
    const headers = [
      "Line #", "Segment", "MSIS ID", "Claim ID", "Provider ID",
      "Service Date", "Error Code", "Failed Field", "Failed Value",
      "Expected Value", "Severity"
    ];

    const rows = data.records.map(r => [
      r.line_number,
      r.segment_type || "",
      r.msis_id || "",
      r.claim_id || "",
      r.provider_id || "",
      r.service_date || "",
      r.error_code || "",
      r.failed_field || "",
      `"${(r.failed_value || "").replace(/"/g, '""')}"`,
      `"${(r.expected_value || "").replace(/"/g, '""')}"`,
      r.severity || ""
    ]);

    const csv = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");

    // Download
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `errant-records-${measureId.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getSeverityBadge = (severity: string) => {
    switch (severity?.toLowerCase()) {
      case "critical":
        return <Badge variant="outline" className="bg-red-100 text-red-700 border-red-200">Critical</Badge>;
      case "high":
        return <Badge variant="outline" className="bg-orange-100 text-orange-700 border-orange-200">High</Badge>;
      case "medium":
        return <Badge variant="outline" className="bg-amber-100 text-amber-700 border-amber-200">Medium</Badge>;
      case "low":
        return <Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-200">Low</Badge>;
      default:
        return <Badge variant="outline">{severity}</Badge>;
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-6xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className={`h-5 w-5 ${measureStatus === "Failed" ? "text-red-500" : "text-amber-500"}`} />
            Errant Records: {measureName}
          </DialogTitle>
          <DialogDescription>
            Showing {data?.pagination?.total || 0} of {errantCount.toLocaleString()} records with data quality issues for this measure
          </DialogDescription>
        </DialogHeader>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 py-3 border-b">
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search MSIS ID, Claim ID, Provider ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                className="pl-9"
              />
            </div>
          </div>

          <Select value={severity} onValueChange={(v) => { setSeverity(v); setPage(1); }}>
            <SelectTrigger className="w-[130px]">
              <SelectValue placeholder="Severity" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Severity</SelectItem>
              {data?.filterOptions?.severities?.map((s) => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={errorCode} onValueChange={(v) => { setErrorCode(v); setPage(1); }}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Error Code" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Error Codes</SelectItem>
              {data?.filterOptions?.errorCodes?.map((code) => (
                <SelectItem key={code} value={code}>{code}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={failedField} onValueChange={(v) => { setFailedField(v); setPage(1); }}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Failed Field" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Fields</SelectItem>
              {data?.filterOptions?.failedFields?.map((field) => (
                <SelectItem key={field} value={field}>{field}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" size="sm" onClick={handleExport} disabled={!data?.records?.length}>
            <Download className="h-4 w-4 mr-1" />
            Export CSV
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto min-h-[300px]">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <AlertTriangle className="h-8 w-8 text-red-500 mb-2" />
              <p className="text-red-600">{error}</p>
              <Button variant="outline" onClick={fetchData} className="mt-4">
                Retry
              </Button>
            </div>
          ) : !data?.records?.length ? (
            <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
              <FileText className="h-8 w-8 mb-2 opacity-50" />
              <p>No errant records found</p>
              {(searchTerm || severity !== "all" || errorCode !== "all" || failedField !== "all") && (
                <Button
                  variant="link"
                  onClick={() => {
                    setSearchTerm("");
                    setSeverity("all");
                    setErrorCode("all");
                    setFailedField("all");
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-[80px]">Line #</TableHead>
                  <TableHead className="w-[80px]">Segment</TableHead>
                  <TableHead>MSIS ID</TableHead>
                  <TableHead>Claim ID</TableHead>
                  <TableHead>Provider ID</TableHead>
                  <TableHead>Failed Field</TableHead>
                  <TableHead>Failed Value</TableHead>
                  <TableHead>Expected</TableHead>
                  <TableHead className="w-[90px]">Severity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.records.map((record: ErrantRecord) => (
                  <TableRow key={record.id}>
                    <TableCell className="font-mono text-xs">{record.line_number}</TableCell>
                    <TableCell className="font-mono text-xs">{record.segment_type || "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{record.msis_id || "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{record.claim_id || "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{record.provider_id || "—"}</TableCell>
                    <TableCell className="text-xs font-medium">{record.failed_field}</TableCell>
                    <TableCell className="text-xs text-red-600 font-mono max-w-[150px] truncate" title={record.failed_value}>
                      {record.failed_value}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground font-mono max-w-[150px] truncate" title={record.expected_value || ""}>
                      {record.expected_value || "—"}
                    </TableCell>
                    <TableCell>{getSeverityBadge(record.severity)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        {/* Pagination */}
        {data?.pagination && data.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 border-t">
            <div className="text-sm text-muted-foreground">
              Showing {((page - 1) * pageSize) + 1} - {Math.min(page * pageSize, data.pagination.total)} of {data.pagination.total} records
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="text-sm text-muted-foreground px-2">
                Page {page} of {data.pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => Math.min(data.pagination.totalPages, p + 1))}
                disabled={page === data.pagination.totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
