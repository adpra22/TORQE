import { useState } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Loader2,
  ChevronDown,
  ChevronRight,
  FileText,
  Shield,
  Database,
  Play,
  RefreshCw
} from "lucide-react";
import type { ValidationStatusResponse, FileValidationResult, ValidationCheck } from "@/lib/api";

interface ValidationPipelineProps {
  validationStatus: ValidationStatusResponse | null;
  isLoading: boolean;
  onRunValidation: () => void;
  isRunningValidation: boolean;
}

// Pipeline stages with icons
const PIPELINE_STAGES = [
  { code: 'completeness', name: 'File Completeness', icon: FileText, description: 'Check all required files are present' },
  { code: 'primary', name: 'Filename Validation', icon: Shield, description: 'Validate naming convention' },
  { code: 'secondary', name: 'Header Validation', icon: Database, description: 'Validate header records' },
  { code: 'dq_engine', name: 'DQ Rules Engine', icon: Play, description: 'Execute data quality rules' },
];

function getStatusIcon(status: string, size = 4) {
  const sizeClass = `h-${size} w-${size}`;
  switch (status) {
    case 'passed':
      return <CheckCircle2 className={`${sizeClass} text-emerald-500`} />;
    case 'failed':
      return <XCircle className={`${sizeClass} text-red-500`} />;
    case 'warning':
      return <AlertTriangle className={`${sizeClass} text-amber-500`} />;
    case 'running':
      return <Loader2 className={`${sizeClass} text-blue-500 animate-spin`} />;
    default:
      return <Clock className={`${sizeClass} text-muted-foreground`} />;
  }
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'passed':
      return <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">Passed</Badge>;
    case 'failed':
      return <Badge variant="destructive">Failed</Badge>;
    case 'warning':
      return <Badge className="bg-amber-100 text-amber-700 border-amber-200">Warning</Badge>;
    case 'running':
      return <Badge className="bg-blue-100 text-blue-700 border-blue-200">Running</Badge>;
    default:
      return <Badge variant="outline">Pending</Badge>;
  }
}

function getStageStatus(stageCode: string, validationStatus: ValidationStatusResponse | null): string {
  if (!validationStatus) return 'pending';

  const currentStage = validationStatus.current_stage;
  const overallStatus = validationStatus.status;

  // Determine stage status based on current progress
  if (stageCode === 'completeness') {
    return validationStatus.completeness.status;
  }

  if (stageCode === 'dq_engine') {
    if (overallStatus === 'passed' || overallStatus === 'warning') {
      return currentStage === 'completed' ? 'running' : 'pending';
    }
    return 'pending';
  }

  // For primary and secondary stages
  if (currentStage === 'pending') return 'pending';

  // Check file validations
  const hasFailedFiles = validationStatus.file_validations.some(
    f => (stageCode === 'primary' ? f.primary.status : f.secondary.status) === 'failed'
  );
  const hasWarningFiles = validationStatus.file_validations.some(
    f => (stageCode === 'primary' ? f.primary.status : f.secondary.status) === 'warning'
  );

  if (hasFailedFiles) return 'failed';
  if (hasWarningFiles) return 'warning';

  // If we're past this stage
  const stageOrder = ['completeness', 'primary', 'secondary', 'completed'];
  const currentIdx = stageOrder.indexOf(currentStage);
  const thisIdx = stageOrder.indexOf(stageCode);

  if (currentIdx > thisIdx) return 'passed';
  if (currentIdx === thisIdx) return 'running';
  return 'pending';
}

function FileValidationRow({ file }: { file: FileValidationResult }) {
  const [isOpen, setIsOpen] = useState(false);
  const allChecks = [...file.primary.checks, ...file.secondary.checks];
  const hasIssues = file.primary.status !== 'passed' || file.secondary.status !== 'passed';

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger asChild>
        <TableRow className="cursor-pointer hover:bg-muted/50">
          <TableCell>
            <div className="flex items-center gap-2">
              {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              <span className="font-mono font-bold">{file.file_type_code}</span>
            </div>
          </TableCell>
          <TableCell>
            <div className="max-w-[200px] truncate text-sm" title={file.original_filename}>
              {file.original_filename}
            </div>
          </TableCell>
          <TableCell>
            <div className="flex items-center gap-1">
              {getStatusIcon(file.primary.status)}
              <span className="text-xs">{file.primary.checks_passed}/{file.primary.checks_total}</span>
            </div>
          </TableCell>
          <TableCell>
            <div className="flex items-center gap-1">
              {getStatusIcon(file.secondary.status)}
              <span className="text-xs">{file.secondary.checks_passed}/{file.secondary.checks_total}</span>
            </div>
          </TableCell>
          <TableCell className="text-right">
            {file.record_count?.toLocaleString() || '-'}
          </TableCell>
          <TableCell>
            {getStatusBadge(hasIssues ? (file.primary.status === 'failed' || file.secondary.status === 'failed' ? 'failed' : 'warning') : 'passed')}
          </TableCell>
        </TableRow>
      </CollapsibleTrigger>
      <CollapsibleContent asChild>
        <TableRow>
          <TableCell colSpan={6} className="bg-muted/30 p-0">
            <div className="p-4 space-y-4">
              {/* Primary Checks */}
              {file.primary.checks.length > 0 && (
                <div>
                  <div className="text-sm font-medium mb-2 flex items-center gap-2">
                    <Shield className="h-4 w-4" /> Filename Validation
                  </div>
                  <div className="space-y-1">
                    {file.primary.checks.map((check, idx) => (
                      <ValidationCheckRow key={idx} check={check} />
                    ))}
                  </div>
                </div>
              )}

              {/* Secondary Checks */}
              {file.secondary.checks.length > 0 && (
                <div>
                  <div className="text-sm font-medium mb-2 flex items-center gap-2">
                    <Database className="h-4 w-4" /> Header Validation
                  </div>
                  <div className="space-y-1">
                    {file.secondary.checks.map((check, idx) => (
                      <ValidationCheckRow key={idx} check={check} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </TableCell>
        </TableRow>
      </CollapsibleContent>
    </Collapsible>
  );
}

function ValidationCheckRow({ check }: { check: ValidationCheck }) {
  return (
    <div className={`flex items-start gap-3 p-2 rounded text-sm ${
      check.status === 'failed' ? 'bg-red-50 border border-red-200' :
      check.status === 'warning' ? 'bg-amber-50 border border-amber-200' :
      'bg-emerald-50/50 border border-emerald-100'
    }`}>
      <div className="mt-0.5">{getStatusIcon(check.status)}</div>
      <div className="flex-1 min-w-0">
        <div className="font-medium">{check.rule_name}</div>
        <div className="text-xs text-muted-foreground">{check.message}</div>
        {check.status !== 'passed' && (
          <div className="text-xs mt-1">
            <span className="text-muted-foreground">Expected:</span> <code className="bg-muted px-1 rounded">{check.expected}</code>
            {' | '}
            <span className="text-muted-foreground">Actual:</span> <code className="bg-muted px-1 rounded">{check.actual}</code>
          </div>
        )}
      </div>
    </div>
  );
}

export function ValidationPipeline({
  validationStatus,
  isLoading,
  onRunValidation,
  isRunningValidation
}: ValidationPipelineProps) {
  const hasValidation = validationStatus !== null;
  const progressPercent = hasValidation
    ? (validationStatus.summary.passed / Math.max(validationStatus.summary.total_checks, 1)) * 100
    : 0;

  return (
    <Card className="border-blue-200 bg-blue-50/30">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-blue-600" />
              Validation Pipeline
            </CardTitle>
            <CardDescription>
              Pre-DQ validation checks for uploaded files
            </CardDescription>
          </div>
          {!isRunningValidation && (
            <Button
              onClick={onRunValidation}
              disabled={isRunningValidation}
              variant={hasValidation ? "outline" : "default"}
              size="sm"
            >
              {hasValidation ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Re-run Validation
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 mr-2" />
                  Run Validation
                </>
              )}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Loading State */}
        {isLoading && (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        )}

        {/* Pipeline Stages */}
        {!isLoading && (
          <>
            <div className="space-y-2">
              {PIPELINE_STAGES.map((stage, idx) => {
                const status = getStageStatus(stage.code, validationStatus);
                const Icon = stage.icon;
                const isActive = status === 'running';
                const isPast = status === 'passed' || status === 'failed' || status === 'warning';

                return (
                  <div
                    key={stage.code}
                    className={`flex items-center gap-4 p-3 rounded-lg border transition-colors ${
                      isActive ? 'bg-blue-100 border-blue-300' :
                      isPast ? 'bg-white border-border' :
                      'bg-muted/30 border-muted'
                    }`}
                  >
                    <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                      status === 'passed' ? 'bg-emerald-100' :
                      status === 'failed' ? 'bg-red-100' :
                      status === 'warning' ? 'bg-amber-100' :
                      status === 'running' ? 'bg-blue-200' :
                      'bg-muted'
                    }`}>
                      {status === 'running' ? (
                        <Loader2 className="h-5 w-5 text-blue-600 animate-spin" />
                      ) : (
                        <Icon className={`h-5 w-5 ${
                          status === 'passed' ? 'text-emerald-600' :
                          status === 'failed' ? 'text-red-600' :
                          status === 'warning' ? 'text-amber-600' :
                          'text-muted-foreground'
                        }`} />
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="font-medium text-sm">{stage.name}</div>
                      <div className="text-xs text-muted-foreground">{stage.description}</div>
                    </div>
                    <div>
                      {getStatusBadge(status)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Summary Stats */}
            {hasValidation && (
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-white rounded-lg border p-3 text-center">
                  <div className="text-2xl font-bold">{validationStatus.summary.total_checks}</div>
                  <div className="text-xs text-muted-foreground">Total Checks</div>
                </div>
                <div className="bg-emerald-50 rounded-lg border border-emerald-200 p-3 text-center">
                  <div className="text-2xl font-bold text-emerald-600">{validationStatus.summary.passed}</div>
                  <div className="text-xs text-emerald-600">Passed</div>
                </div>
                <div className="bg-red-50 rounded-lg border border-red-200 p-3 text-center">
                  <div className="text-2xl font-bold text-red-600">{validationStatus.summary.failed}</div>
                  <div className="text-xs text-red-600">Failed</div>
                </div>
                <div className="bg-amber-50 rounded-lg border border-amber-200 p-3 text-center">
                  <div className="text-2xl font-bold text-amber-600">{validationStatus.summary.warnings}</div>
                  <div className="text-xs text-amber-600">Warnings</div>
                </div>
              </div>
            )}

            {/* Progress Bar */}
            {hasValidation && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Validation Progress</span>
                  <span className="font-medium">{Math.round(progressPercent)}%</span>
                </div>
                <Progress value={progressPercent} className="h-2" />
              </div>
            )}

            {/* File Completeness Alert */}
            {hasValidation && validationStatus.completeness.status === 'failed' && (
              <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
                <XCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <div className="font-medium text-red-800">Missing Files</div>
                  <div className="text-red-700 mt-1">{validationStatus.completeness.message}</div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {validationStatus.completeness.missing_files.map(ft => (
                      <Badge key={ft} variant="outline" className="bg-red-100 text-red-700 border-red-300">
                        {ft}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* File Validation Details */}
            {hasValidation && validationStatus.file_validations.length > 0 && (
              <div className="space-y-3">
                <div className="text-sm font-medium">File Validation Details</div>
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="w-[100px]">File</TableHead>
                        <TableHead>Filename</TableHead>
                        <TableHead className="w-[100px]">Primary</TableHead>
                        <TableHead className="w-[100px]">Secondary</TableHead>
                        <TableHead className="w-[100px] text-right">Records</TableHead>
                        <TableHead className="w-[100px]">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {validationStatus.file_validations.map((file) => (
                        <FileValidationRow key={file.file_id} file={file} />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* No files message */}
            {hasValidation && validationStatus.file_validations.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <div>No files uploaded yet</div>
                <div className="text-sm">Upload files to begin validation</div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
