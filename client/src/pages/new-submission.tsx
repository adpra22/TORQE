import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  UploadCloud,
  FileText,
  Globe,
  Server,
  HardDrive,
  X,
  AlertTriangle,
  Info,
  Check,
  Loader2,
  Copy,
  Clock,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Save
} from "lucide-react";
import { TMSIS_FILE_TYPES } from "@/lib/mockData";
import { useToast } from "@/hooks/use-toast";
import { createSubmission, submitSubmission, type SubmitFileData } from "@/lib/api";

type UploadMethod = "direct" | "sas" | "sftp";
type Step = 1 | 2 | 3 | 4;

interface YearMonth {
  year: number;
  month: number;
}

interface FileUploadState {
  code: string;
  name: string;
  fullName: string;
  file?: File;
  status: "pending" | "selected" | "uploading" | "uploaded" | "error";
  progress: number;
  size?: string;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/**
 * Read the first line (header record) from a file
 * Uses FileReader API to read just enough of the file to get the first line
 */
async function readFileHeaderContent(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    // Read first 2KB - should be more than enough for header line
    const blob = file.slice(0, 2048);
    reader.onload = (e) => {
      const content = e.target?.result as string;
      if (content) {
        // Get just the first line
        const firstLine = content.split(/\r?\n/)[0];
        resolve(firstLine || null);
      } else {
        resolve(null);
      }
    };
    reader.onerror = () => resolve(null);
    reader.readAsText(blob);
  });
}

// US States and Territories for T-MSIS submissions
const US_STATES = [
  { code: "AL", name: "Alabama" },
  { code: "AK", name: "Alaska" },
  { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" },
  { code: "CA", name: "California" },
  { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" },
  { code: "DE", name: "Delaware" },
  { code: "DC", name: "District of Columbia" },
  { code: "FL", name: "Florida" },
  { code: "GA", name: "Georgia" },
  { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" },
  { code: "IL", name: "Illinois" },
  { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" },
  { code: "KS", name: "Kansas" },
  { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" },
  { code: "ME", name: "Maine" },
  { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" },
  { code: "MI", name: "Michigan" },
  { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" },
  { code: "MO", name: "Missouri" },
  { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" },
  { code: "NV", name: "Nevada" },
  { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" },
  { code: "NM", name: "New Mexico" },
  { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" },
  { code: "ND", name: "North Dakota" },
  { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" },
  { code: "OR", name: "Oregon" },
  { code: "PA", name: "Pennsylvania" },
  { code: "PR", name: "Puerto Rico" },
  { code: "RI", name: "Rhode Island" },
  { code: "SC", name: "South Carolina" },
  { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" },
  { code: "TX", name: "Texas" },
  { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" },
  { code: "VI", name: "Virgin Islands" },
  { code: "VA", name: "Virginia" },
  { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" },
  { code: "WI", name: "Wisconsin" },
  { code: "WY", name: "Wyoming" },
];

// Year-Month Picker Component
function YearMonthPicker({
  value,
  onChange,
  label,
  minDate,
  maxDate
}: {
  value: YearMonth | null;
  onChange: (value: YearMonth) => void;
  label: string;
  minDate?: YearMonth;
  maxDate?: YearMonth;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const currentYear = new Date().getFullYear();
  const [viewYear, setViewYear] = useState(value?.year || currentYear);

  const formatDisplay = (ym: YearMonth | null) => {
    if (!ym) return "";
    return `${MONTHS[ym.month - 1]} ${ym.year}`;
  };

  const isMonthDisabled = (year: number, month: number) => {
    if (minDate && (year < minDate.year || (year === minDate.year && month < minDate.month))) {
      return true;
    }
    if (maxDate && (year > maxDate.year || (year === maxDate.year && month > maxDate.month))) {
      return true;
    }
    return false;
  };

  const handleMonthSelect = (month: number) => {
    onChange({ year: viewYear, month });
    setIsOpen(false);
  };

  // Generate years (5 years back, 2 years forward)
  const years = Array.from({ length: 8 }, (_, i) => currentYear - 5 + i);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={isOpen}
          className="w-full justify-between font-normal"
        >
          {value ? formatDisplay(value) : <span className="text-muted-foreground">Select {label.toLowerCase()}...</span>}
          <Calendar className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[280px] p-0" align="start">
        <div className="p-3">
          {/* Year Navigation */}
          <div className="flex items-center justify-between mb-4">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              onClick={() => setViewYear(v => v - 1)}
              disabled={viewYear <= currentYear - 5}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Select value={viewYear.toString()} onValueChange={(v) => setViewYear(parseInt(v))}>
              <SelectTrigger className="w-[120px] h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map(year => (
                  <SelectItem key={year} value={year.toString()}>{year}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              onClick={() => setViewYear(v => v + 1)}
              disabled={viewYear >= currentYear + 2}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {/* Month Grid */}
          <div className="grid grid-cols-3 gap-2">
            {MONTHS.map((month, index) => {
              const monthNum = index + 1;
              const isSelected = value?.year === viewYear && value?.month === monthNum;
              const disabled = isMonthDisabled(viewYear, monthNum);

              return (
                <Button
                  key={month}
                  variant={isSelected ? "default" : "outline"}
                  size="sm"
                  className={`h-9 text-xs ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
                  onClick={() => !disabled && handleMonthSelect(monthNum)}
                  disabled={disabled}
                >
                  {month.slice(0, 3)}
                </Button>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function NewSubmission() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [currentStep, setCurrentStep] = useState<Step>(1);

  // Step 1: Configuration
  const [stateCode, setStateCode] = useState<string>("NC"); // Default to NC
  const [environment, setEnvironment] = useState<string>("Test");
  const [fromPeriod, setFromPeriod] = useState<YearMonth | null>(null);
  const [toPeriod, setToPeriod] = useState<YearMonth | null>(null);
  const [submissionType, setSubmissionType] = useState<string>("full");
  const [notes, setNotes] = useState<string>("");

  // Draft created state - to show success message instead of redirecting
  const [draftCreated, setDraftCreated] = useState<{ ticketNumber: string; id: string } | null>(null);

  // Submission submitted state - to show validation in progress screen
  const [submissionSubmitted, setSubmissionSubmitted] = useState<{
    ticketNumber: string;
    id: string;
    fileCount: number;
  } | null>(null);

  // Step 2: Upload Method
  const [uploadMethod, setUploadMethod] = useState<UploadMethod>("direct");

  // Step 3: File Selection
  const [files, setFiles] = useState<FileUploadState[]>(
    TMSIS_FILE_TYPES.map(ft => ({
      code: ft.code,
      name: ft.name,
      fullName: ft.fullName,
      status: "pending" as const,
      progress: 0,
    }))
  );

  // Step validation - require state, environment, and from period. To period is optional
  const isStep1Valid = stateCode && environment && fromPeriod !== null;
  const isStep2Valid = uploadMethod !== undefined;
  const isStep3Valid = files.some(f => f.status === "selected" || f.status === "uploaded");

  // Helper to format period display
  const formatPeriodDisplay = (ym: YearMonth | null) => {
    if (!ym) return "";
    return `${MONTHS[ym.month - 1]} ${ym.year}`;
  };

  // Get the reporting period display string
  const getReportingPeriodDisplay = () => {
    if (!fromPeriod) return "";
    if (!toPeriod || (fromPeriod.year === toPeriod.year && fromPeriod.month === toPeriod.month)) {
      return formatPeriodDisplay(fromPeriod);
    }
    return `${formatPeriodDisplay(fromPeriod)} - ${formatPeriodDisplay(toPeriod)}`;
  };

  // Get path-friendly period string
  const getPeriodPath = () => {
    if (!fromPeriod) return "";
    const from = `${fromPeriod.year}-${String(fromPeriod.month).padStart(2, '0')}`;
    if (!toPeriod || (fromPeriod.year === toPeriod.year && fromPeriod.month === toPeriod.month)) {
      return from;
    }
    const to = `${toPeriod.year}-${String(toPeriod.month).padStart(2, '0')}`;
    return `${from}_to_${to}`;
  };

  const handleFileSelect = (fileCode: string, event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      setFiles(prev =>
        prev.map(f =>
          f.code === fileCode
            ? {
                ...f,
                file: selectedFile,
                status: "selected",
                size: formatFileSize(selectedFile.size),
              }
            : f
        )
      );
    }
  };

  const handleRemoveFile = (fileCode: string) => {
    setFiles(prev =>
      prev.map(f =>
        f.code === fileCode
          ? { ...f, file: undefined, status: "pending", progress: 0, size: undefined }
          : f
      )
    );
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Helper to format date for API
  const formatDateForApi = (ym: YearMonth): string => {
    return `${ym.year}-${String(ym.month).padStart(2, '0')}-01`;
  };

  const handleSubmit = async () => {
    if (!fromPeriod) return;

    setIsSubmitting(true);
    try {
      // Step 1: Create the submission (as draft)
      const response = await createSubmission({
        state_code: stateCode,
        reporting_period_from: formatDateForApi(fromPeriod),
        reporting_period_to: toPeriod ? formatDateForApi(toPeriod) : null,
        period_display: getReportingPeriodDisplay(),
        environment: environment === 'Production' ? 'P' : 'T',
        submission_type: submissionType,
        notes: notes || undefined,
      });

      // Extract the submission ID from response
      const result = response as { success: boolean; data: { id: string; ticket_number: string } };
      const submissionId = result.data?.id;
      const ticketNumber = result.data?.ticket_number;

      if (!submissionId || !ticketNumber) {
        console.error('No submission ID/ticket returned from API:', response);
        throw new Error('Failed to get submission ID from response');
      }

      // Step 2: Collect selected files and read their header content
      const selectedFiles = files.filter(f => f.status === "selected" && f.file);

      // Read header content from each file
      const filesToSubmit: SubmitFileData[] = await Promise.all(
        selectedFiles.map(async (f) => {
          const headerContent = await readFileHeaderContent(f.file!);
          return {
            file_type_code: f.code,
            original_filename: f.file!.name,
            file_size: f.file!.size,
            header_content: headerContent || undefined,
          };
        })
      );

      // Submit the files (this triggers validation)
      await submitSubmission(submissionId, filesToSubmit);

      // Show the validation in progress screen
      setSubmissionSubmitted({
        ticketNumber,
        id: submissionId,
        fileCount: filesToSubmit.length,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create submission",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAsDraft = async () => {
    if (!fromPeriod) return;

    setIsSubmitting(true);
    try {
      const response = await createSubmission({
        state_code: stateCode,
        reporting_period_from: formatDateForApi(fromPeriod),
        reporting_period_to: toPeriod ? formatDateForApi(toPeriod) : null,
        period_display: getReportingPeriodDisplay(),
        environment: environment === 'Production' ? 'P' : 'T',
        submission_type: submissionType,
        notes: notes || undefined,
      });

      // Extract the submission ID and ticket number from response
      const result = response as { success: boolean; data: { id: string; ticket_number: string } };
      const submissionId = result.data?.id;
      const ticketNumber = result.data?.ticket_number;

      if (!submissionId || !ticketNumber) {
        console.error('No submission ID/ticket returned from API:', response);
        throw new Error('Failed to get submission details from response');
      }

      // Show the draft created success view instead of redirecting
      setDraftCreated({ ticketNumber, id: submissionId });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save draft",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const steps = [
    { number: 1, title: "Configuration", description: "Set submission parameters" },
    { number: 2, title: "Upload Method", description: "Choose how to upload files" },
    { number: 3, title: "File Selection", description: "Select files to upload" },
    { number: 4, title: "Review", description: "Confirm and submit" },
  ];

  // Mock SAS URLs for demo
  const mockSasUrl = "https://tmsisstore.blob.core.windows.net/uploads/SUB-2025-NEW?sp=racwdl&st=2025-01-15T00:00:00Z&se=2025-01-16T00:00:00Z&spr=https&sv=2022-11-02&sr=c&sig=...";

  // If draft was created, show success message
  if (draftCreated) {
    return (
      <div className="max-w-2xl mx-auto space-y-8">
        <Card className="border-emerald-200 bg-emerald-50/30">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mb-4">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            </div>
            <CardTitle className="text-2xl text-emerald-800">Draft Submission Created</CardTitle>
            <CardDescription className="text-emerald-700">
              Your submission has been saved as a draft
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="bg-white rounded-lg border border-emerald-200 p-4">
              <div className="text-sm text-muted-foreground mb-1">Ticket Number</div>
              <div className="text-2xl font-bold font-mono text-emerald-700">{draftCreated.ticketNumber}</div>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="bg-white rounded-lg border p-3">
                <div className="text-muted-foreground mb-1">State</div>
                <div className="font-medium">{US_STATES.find(s => s.code === stateCode)?.name || stateCode}</div>
              </div>
              <div className="bg-white rounded-lg border p-3">
                <div className="text-muted-foreground mb-1">Environment</div>
                <div className="font-medium">{environment}</div>
              </div>
              <div className="bg-white rounded-lg border p-3 col-span-2">
                <div className="text-muted-foreground mb-1">Reporting Period</div>
                <div className="font-medium">{getReportingPeriodDisplay()}</div>
              </div>
            </div>
            <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <Info className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
              <div className="text-sm text-blue-800">
                <div className="font-medium">Next Steps</div>
                <div className="mt-1">
                  When your files are ready, open this submission from the submissions list to upload files and complete the submission.
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-center gap-4 border-t pt-6">
            <Link href="/submissions">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Submissions
              </Button>
            </Link>
            <Link href={`/submissions/${draftCreated.id}`}>
              <Button>
                <FileText className="h-4 w-4 mr-2" />
                Open Submission
              </Button>
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  // If submission was submitted with files, show validation in progress screen
  if (submissionSubmitted) {
    return (
      <div className="max-w-2xl mx-auto space-y-8">
        <Card className="border-blue-200 bg-blue-50/30">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center mb-4">
              <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
            </div>
            <CardTitle className="text-2xl text-blue-800">Files Submitted</CardTitle>
            <CardDescription className="text-blue-700">
              Pre-validation is now in progress
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="bg-white rounded-lg border border-blue-200 p-4">
              <div className="text-sm text-muted-foreground mb-1">Ticket Number</div>
              <div className="text-2xl font-bold font-mono text-blue-700">{submissionSubmitted.ticketNumber}</div>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="bg-white rounded-lg border p-3">
                <div className="text-muted-foreground mb-1">State</div>
                <div className="font-medium">{US_STATES.find(s => s.code === stateCode)?.name || stateCode}</div>
              </div>
              <div className="bg-white rounded-lg border p-3">
                <div className="text-muted-foreground mb-1">Environment</div>
                <div className="font-medium">{environment}</div>
              </div>
              <div className="bg-white rounded-lg border p-3">
                <div className="text-muted-foreground mb-1">Reporting Period</div>
                <div className="font-medium">{getReportingPeriodDisplay()}</div>
              </div>
              <div className="bg-white rounded-lg border p-3">
                <div className="text-muted-foreground mb-1">Files Submitted</div>
                <div className="font-medium">{submissionSubmitted.fileCount} file(s)</div>
              </div>
            </div>

            {/* Validation Steps */}
            <div className="bg-white rounded-lg border p-4">
              <div className="text-sm font-medium mb-3">Validation Pipeline</div>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-6 w-6 rounded-full bg-blue-100 flex items-center justify-center">
                    <Loader2 className="h-3 w-3 text-blue-600 animate-spin" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-medium">File Completeness Check</div>
                    <div className="text-xs text-muted-foreground">Verifying all required files are present</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-6 w-6 rounded-full bg-gray-100 flex items-center justify-center">
                    <Clock className="h-3 w-3 text-gray-400" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-medium text-muted-foreground">Filename Validation</div>
                    <div className="text-xs text-muted-foreground">Checking naming convention compliance</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-6 w-6 rounded-full bg-gray-100 flex items-center justify-center">
                    <Clock className="h-3 w-3 text-gray-400" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-medium text-muted-foreground">Header Record Validation</div>
                    <div className="text-xs text-muted-foreground">Validating header content matches submission</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <Info className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-800">
                <div className="font-medium">What happens next?</div>
                <div className="mt-1">
                  Your files are being validated. This typically takes 1-2 minutes.
                  Check the submissions list to monitor progress. If validation fails,
                  you'll be able to view the errors and resubmit corrected files.
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-center gap-4 border-t pt-6">
            <Link href="/submissions">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Submissions
              </Button>
            </Link>
            <Link href={`/submissions/${submissionSubmitted.id}`}>
              <Button>
                <FileText className="h-4 w-4 mr-2" />
                View Submission Status
              </Button>
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/submissions">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">New Submission</h1>
          <p className="text-muted-foreground">
            Register and upload T-MSIS data files for quality assessment.
          </p>
        </div>
      </div>

      {/* Progress Steps */}
      <div className="flex items-center justify-between">
        {steps.map((step, index) => (
          <div key={step.number} className="flex items-center flex-1">
            <div className="flex flex-col items-center">
              <div
                className={`h-10 w-10 rounded-full flex items-center justify-center border-2 transition-colors ${
                  currentStep > step.number
                    ? "bg-primary border-primary text-primary-foreground"
                    : currentStep === step.number
                    ? "border-primary text-primary bg-primary/10"
                    : "border-muted-foreground/30 text-muted-foreground"
                }`}
              >
                {currentStep > step.number ? (
                  <Check className="h-5 w-5" />
                ) : (
                  step.number
                )}
              </div>
              <div className="mt-2 text-center">
                <div className={`text-sm font-medium ${currentStep >= step.number ? "text-foreground" : "text-muted-foreground"}`}>
                  {step.title}
                </div>
                <div className="text-xs text-muted-foreground hidden md:block">
                  {step.description}
                </div>
              </div>
            </div>
            {index < steps.length - 1 && (
              <div
                className={`flex-1 h-0.5 mx-4 mt-[-20px] ${
                  currentStep > step.number ? "bg-primary" : "bg-muted-foreground/30"
                }`}
              />
            )}
          </div>
        ))}
      </div>

      {/* Step Content */}
      {currentStep === 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Submission Configuration</CardTitle>
            <CardDescription>
              Define the parameters for this T-MSIS data submission.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* State Selection */}
            <div className="space-y-2">
              <Label htmlFor="state">State</Label>
              <Select value={stateCode} onValueChange={setStateCode}>
                <SelectTrigger id="state">
                  <SelectValue placeholder="Select state" />
                </SelectTrigger>
                <SelectContent>
                  {US_STATES.map(state => (
                    <SelectItem key={state.code} value={state.code}>
                      {state.code} - {state.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Environment */}
            <div className="space-y-3">
              <Label>Target Environment</Label>
              <RadioGroup
                value={environment}
                onValueChange={setEnvironment}
                className="grid grid-cols-2 gap-4"
              >
                <div>
                  <RadioGroupItem value="Test" id="test" className="peer sr-only" />
                  <Label
                    htmlFor="test"
                    className="flex flex-col items-center justify-between rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                  >
                    <Server className="mb-3 h-6 w-6 text-amber-500" />
                    <div className="text-center">
                      <div className="font-semibold">Test Environment</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        Validate data before production submission
                      </div>
                    </div>
                  </Label>
                </div>
                <div>
                  <RadioGroupItem value="Production" id="production" className="peer sr-only" />
                  <Label
                    htmlFor="production"
                    className="flex flex-col items-center justify-between rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                  >
                    <Globe className="mb-3 h-6 w-6 text-orange-500" />
                    <div className="text-center">
                      <div className="font-semibold">Production</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        Official CMS T-MSIS submission
                      </div>
                    </div>
                  </Label>
                </div>
              </RadioGroup>
            </div>

            {/* Reporting Period */}
            <div className="space-y-4">
              <Label>Reporting Period</Label>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="from-period" className="text-xs text-muted-foreground">From Period (Year/Month)</Label>
                  <YearMonthPicker
                    value={fromPeriod}
                    onChange={(value) => {
                      setFromPeriod(value);
                      // If to period is before from period, reset it
                      if (toPeriod && (value.year > toPeriod.year || (value.year === toPeriod.year && value.month > toPeriod.month))) {
                        setToPeriod(null);
                      }
                    }}
                    label="From Period"
                    maxDate={{ year: new Date().getFullYear() + 1, month: 12 }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="to-period" className="text-xs text-muted-foreground">To Period (Year/Month) - Optional</Label>
                  <YearMonthPicker
                    value={toPeriod}
                    onChange={setToPeriod}
                    label="To Period"
                    minDate={fromPeriod || undefined}
                    maxDate={{ year: new Date().getFullYear() + 1, month: 12 }}
                  />
                  <p className="text-xs text-muted-foreground">Leave blank for single month submission</p>
                </div>
              </div>
              {fromPeriod && (
                <div className="text-sm text-muted-foreground bg-muted/50 rounded-lg px-3 py-2">
                  Selected period: <span className="font-medium text-foreground">{getReportingPeriodDisplay()}</span>
                </div>
              )}
            </div>

            {/* Submission Type */}
            <div className="space-y-2">
              <Label htmlFor="type">Submission Type</Label>
              <Select value={submissionType} onValueChange={setSubmissionType}>
                <SelectTrigger id="type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full">Full Monthly Load (CREATE)</SelectItem>
                  <SelectItem value="incremental">Incremental Update (UPDATE)</SelectItem>
                  <SelectItem value="correction">Corrections (REPLACE)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label htmlFor="notes">Notes (Optional)</Label>
              <Textarea
                id="notes"
                placeholder="Add any relevant notes about this submission..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="min-h-[80px]"
              />
            </div>

            {environment === "Production" && (
              <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <div className="font-medium text-amber-800">Production Submission</div>
                  <div className="text-amber-700 mt-1">
                    This submission will be processed as official T-MSIS data for CMS.
                    Ensure all data has been validated in the Test environment first.
                  </div>
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-between border-t pt-6">
            <Link href="/submissions">
              <Button variant="ghost">Cancel</Button>
            </Link>
            <Button onClick={() => setCurrentStep(2)} disabled={!isStep1Valid} className="gap-2">
              Continue <ArrowRight className="h-4 w-4" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {currentStep === 2 && (
        <Card>
          <CardHeader>
            <CardTitle>Upload Method</CardTitle>
            <CardDescription>
              Choose how you want to upload your T-MSIS data files.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RadioGroup
              value={uploadMethod}
              onValueChange={(v) => setUploadMethod(v as UploadMethod)}
              className="space-y-4"
            >
              {/* Direct Upload */}
              <div>
                <RadioGroupItem value="direct" id="direct" className="peer sr-only" />
                <Label
                  htmlFor="direct"
                  className="flex items-start gap-4 rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                >
                  <div className="h-12 w-12 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
                    <UploadCloud className="h-6 w-6 text-orange-600" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">Direct Upload</span>
                      <Badge variant="secondary" className="text-xs">Recommended for &lt; 5GB</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      Upload files directly through the browser. Best for smaller file sets or individual files.
                      Files are uploaded securely via HTTPS.
                    </p>
                    <div className="flex gap-4 mt-2 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Immediate upload
                      </span>
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Progress tracking
                      </span>
                    </div>
                  </div>
                </Label>
              </div>

              {/* SAS URL */}
              <div>
                <RadioGroupItem value="sas" id="sas" className="peer sr-only" />
                <Label
                  htmlFor="sas"
                  className="flex items-start gap-4 rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                >
                  <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center shrink-0">
                    <HardDrive className="h-6 w-6 text-purple-600" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">SAS URL Upload</span>
                      <Badge variant="secondary" className="text-xs">For large files</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      Get a secure pre-signed URL to upload large files using Azure Storage Explorer,
                      AzCopy, or other tools. Ideal for files larger than 5GB.
                    </p>
                    <div className="flex gap-4 mt-2 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" /> No size limit
                      </span>
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Resumable uploads
                      </span>
                    </div>
                  </div>
                </Label>
              </div>

              {/* SFTP */}
              <div>
                <RadioGroupItem value="sftp" id="sftp" className="peer sr-only" />
                <Label
                  htmlFor="sftp"
                  className="flex items-start gap-4 rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                >
                  <div className="h-12 w-12 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                    <Server className="h-6 w-6 text-emerald-600" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">SFTP Transfer</span>
                      <Badge variant="secondary" className="text-xs">Automated pipelines</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      Upload files to the designated SFTP directory. Perfect for automated ETL pipelines
                      and scheduled batch uploads.
                    </p>
                    <div className="flex gap-4 mt-2 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Automated detection
                      </span>
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Batch processing
                      </span>
                    </div>
                  </div>
                </Label>
              </div>
            </RadioGroup>

            {/* File Size Alert */}
            <div className="mt-6 flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <Info className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
              <div className="text-sm">
                <div className="font-medium text-blue-800">File Size Guidance</div>
                <div className="text-blue-700 mt-1">
                  Select <strong>Direct Upload</strong> only if <strong>all files are less than 5GB</strong>.
                  If any file exceeds 5GB, use <strong>SAS URL Upload</strong> or <strong>SFTP Transfer</strong> instead.
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-between border-t pt-6">
            <Button variant="ghost" onClick={() => setCurrentStep(1)}>
              <ArrowLeft className="h-4 w-4 mr-2" /> Back
            </Button>
            <Button onClick={() => setCurrentStep(3)} className="gap-2">
              Continue <ArrowRight className="h-4 w-4" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {currentStep === 3 && (
        <Card>
          <CardHeader>
            <CardTitle>
              {uploadMethod === "direct" && "Select Files to Upload"}
              {uploadMethod === "sas" && "SAS URL Generated"}
              {uploadMethod === "sftp" && "SFTP Upload Instructions"}
            </CardTitle>
            <CardDescription>
              {uploadMethod === "direct" && "Choose the T-MSIS files you want to include in this submission."}
              {uploadMethod === "sas" && "Use this secure URL to upload your files via Azure Storage tools."}
              {uploadMethod === "sftp" && "Upload files to the SFTP server using the credentials below."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Submission Type Alert */}
            {submissionType === "full" ? (
              <div className="flex items-start gap-3 p-4 bg-orange-50 border border-orange-200 rounded-lg">
                <AlertTriangle className="h-5 w-5 text-orange-500 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <div className="font-medium text-orange-800">Full Monthly Load (CREATE) - All 9 Files Required</div>
                  <div className="text-orange-700 mt-1">
                    For a Full Monthly Load submission, <strong>all 9 T-MSIS file types are expected</strong>.
                    Ensure you have prepared all required files: CIP, CLT, COT, CRX, FTX, ELG, PRV, TPL, and MCR.
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                <Info className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <div className="font-medium text-emerald-800">
                    {submissionType === "incremental" ? "Incremental Update (UPDATE)" : "Corrections (REPLACE)"} - Selective Files
                  </div>
                  <div className="text-emerald-700 mt-1">
                    For {submissionType === "incremental" ? "an Incremental Update" : "a Corrections"} submission,
                    you only need to upload the <strong>specific files that require {submissionType === "incremental" ? "updates" : "corrections"}</strong>.
                    Not all 9 file types are required - submit only the relevant files.
                  </div>
                </div>
              </div>
            )}

            {uploadMethod === "direct" && (
              <div className="space-y-4">

                <div className="grid grid-cols-1 gap-3">
                  {files.map((file) => (
                    <div
                      key={file.code}
                      className={`flex items-center gap-4 p-4 rounded-lg border transition-colors ${
                        file.status === "selected" || file.status === "uploaded"
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-muted-foreground/50"
                      }`}
                    >
                      <div className="h-10 w-10 rounded-lg bg-secondary flex items-center justify-center shrink-0">
                        <span className="font-bold text-sm">{file.code}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm">{file.fullName}</div>
                        {file.status === "selected" && file.file && (
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {file.file.name} ({file.size})
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {file.status === "selected" ? (
                          <>
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Selected
                            </Badge>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => handleRemoveFile(file.code)}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </>
                        ) : (
                          <Label htmlFor={`file-${file.code}`} className="cursor-pointer">
                            <Button variant="outline" size="sm" asChild>
                              <span>Select File</span>
                            </Button>
                            <Input
                              id={`file-${file.code}`}
                              type="file"
                              accept=".csv,.xml,.json,.txt"
                              className="hidden"
                              onChange={(e) => handleFileSelect(file.code, e)}
                            />
                          </Label>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="text-sm text-muted-foreground text-center pt-4">
                  {files.filter(f => f.status === "selected").length} of {files.length} files selected
                </div>

                {/* Save as Draft Info */}
                <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg mt-4">
                  <Info className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <div className="font-medium text-blue-800">Files not ready yet?</div>
                    <div className="text-blue-700 mt-1">
                      You can <strong>save this submission as a draft</strong> and upload files later.
                      The submission will be created and you can return to upload files when they're available.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {uploadMethod === "sas" && (
              <div className="space-y-6">
                <div className="p-4 bg-muted rounded-lg space-y-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium">SAS URL</Label>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1"
                      onClick={() => {
                        navigator.clipboard.writeText(mockSasUrl);
                        toast({ title: "Copied!", description: "SAS URL copied to clipboard." });
                      }}
                    >
                      <Copy className="h-3 w-3" /> Copy
                    </Button>
                  </div>
                  <code className="block p-3 bg-background rounded border text-xs break-all font-mono">
                    {mockSasUrl}
                  </code>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    URL expires in 24 hours
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="font-medium">Upload Instructions</h4>
                  <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                    <li>Copy the SAS URL above</li>
                    <li>Open Azure Storage Explorer or use AzCopy</li>
                    <li>Connect using the SAS URL</li>
                    <li>Upload your T-MSIS files to the container</li>
                    <li>Click "I've Uploaded My Files" when complete</li>
                  </ol>
                </div>

                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
                    <div className="text-sm text-amber-800">
                      <strong>Important:</strong> Processing will not begin until you confirm the upload is complete.
                    </div>
                  </div>
                </div>

                {/* Save as Draft Info */}
                <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <Info className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <div className="font-medium text-blue-800">Files not ready yet?</div>
                    <div className="text-blue-700 mt-1">
                      You can <strong>save this submission as a draft</strong> and upload files later using the SAS URL.
                      The URL will remain available on the submission details page.
                    </div>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={handleSaveAsDraft}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                    Save as Draft (Upload Later)
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={() => {
                      setFiles(prev => prev.map(f => ({ ...f, status: "selected" })));
                      setCurrentStep(4);
                      toast({ title: "Upload confirmed", description: "Proceeding to review." });
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    I've Uploaded My Files
                  </Button>
                </div>
              </div>
            )}

            {uploadMethod === "sftp" && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-muted rounded-lg">
                    <Label className="text-xs text-muted-foreground">Host</Label>
                    <div className="font-mono text-sm mt-1">sftp.tmsis-dq.state.gov</div>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <Label className="text-xs text-muted-foreground">Port</Label>
                    <div className="font-mono text-sm mt-1">22</div>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <Label className="text-xs text-muted-foreground">Upload Directory</Label>
                    <div className="font-mono text-sm mt-1">/incoming/{environment.toLowerCase()}/{getPeriodPath()}/</div>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <Label className="text-xs text-muted-foreground">Authentication</Label>
                    <div className="font-mono text-sm mt-1">SSH Key (configured)</div>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="font-medium">SFTP Upload Process</h4>
                  <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                    <li>Connect to the SFTP server using your configured credentials</li>
                    <li>Navigate to the upload directory shown above</li>
                    <li>Upload all T-MSIS files for this submission</li>
                    <li>Create an empty file named <code className="bg-muted px-1 rounded">UPLOAD_COMPLETE</code> to trigger processing</li>
                  </ol>
                </div>

                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <div className="flex items-start gap-3">
                    <Info className="h-5 w-5 text-emerald-500 shrink-0" />
                    <div className="text-sm text-emerald-800">
                      Files uploaded via SFTP are automatically detected and processing begins once the trigger file is created.
                    </div>
                  </div>
                </div>

                {/* Save as Draft Info */}
                <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <Info className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <div className="font-medium text-blue-800">Files not ready yet?</div>
                    <div className="text-blue-700 mt-1">
                      You can <strong>save this submission as a draft</strong> and upload files later via SFTP.
                      The SFTP directory path will be available on the submission details page.
                    </div>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={handleSaveAsDraft}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                    Save as Draft (Upload Later)
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={() => {
                      setFiles(prev => prev.map(f => ({ ...f, status: "selected" })));
                      setCurrentStep(4);
                      toast({ title: "Submission registered", description: "Proceeding to review." });
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Files Ready - Continue
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-between border-t pt-6">
            <Button variant="ghost" onClick={() => setCurrentStep(2)}>
              <ArrowLeft className="h-4 w-4 mr-2" /> Back
            </Button>
            {uploadMethod === "direct" && (
              <div className="flex gap-3">
                <Button variant="outline" onClick={handleSaveAsDraft} disabled={isSubmitting} className="gap-2">
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save as Draft
                </Button>
                <Button onClick={() => setCurrentStep(4)} disabled={!isStep3Valid} className="gap-2">
                  Continue <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            )}
            {(uploadMethod === "sas" || uploadMethod === "sftp") && (
              <div className="text-sm text-muted-foreground">
                Use the buttons above to proceed
              </div>
            )}
          </CardFooter>
        </Card>
      )}

      {currentStep === 4 && (
        <Card>
          <CardHeader>
            <CardTitle>Review Submission</CardTitle>
            <CardDescription>
              Confirm the details before submitting for processing.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Summary Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-lg border bg-muted/30">
                <div className="text-sm text-muted-foreground">Environment</div>
                <div className="font-semibold mt-1 flex items-center gap-2">
                  {environment === "Production" ? (
                    <Globe className="h-4 w-4 text-orange-500" />
                  ) : (
                    <Server className="h-4 w-4 text-amber-500" />
                  )}
                  {environment}
                </div>
              </div>
              <div className="p-4 rounded-lg border bg-muted/30">
                <div className="text-sm text-muted-foreground">Reporting Period</div>
                <div className="font-semibold mt-1">{getReportingPeriodDisplay()}</div>
              </div>
              <div className="p-4 rounded-lg border bg-muted/30">
                <div className="text-sm text-muted-foreground">Submission Type</div>
                <div className="font-semibold mt-1 capitalize">{submissionType.replace("-", " ")}</div>
              </div>
              <div className="p-4 rounded-lg border bg-muted/30">
                <div className="text-sm text-muted-foreground">Upload Method</div>
                <div className="font-semibold mt-1 capitalize">{uploadMethod === "sas" ? "SAS URL" : uploadMethod}</div>
              </div>
            </div>

            {/* Files Summary */}
            <div className="space-y-3">
              <h4 className="font-medium">Files to Process</h4>
              <div className="grid grid-cols-3 gap-2">
                {files.filter(f => f.status === "selected").map(file => (
                  <div key={file.code} className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      <span className="font-medium text-sm">{file.code}</span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">{file.fullName}</div>
                    {file.size && (
                      <div className="text-xs text-muted-foreground">{file.size}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {notes && (
              <div className="space-y-2">
                <h4 className="font-medium">Notes</h4>
                <p className="text-sm text-muted-foreground p-3 bg-muted/50 rounded-lg">{notes}</p>
              </div>
            )}

            {/* Processing Info */}
            <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
              <div className="flex items-start gap-3">
                <Info className="h-5 w-5 text-orange-500 shrink-0 mt-0.5" />
                <div className="text-sm text-orange-800">
                  <strong>What happens next:</strong>
                  <ul className="mt-2 space-y-1 list-disc list-inside">
                    <li>Files will be uploaded and validated</li>
                    <li>Schema validation will check file formats</li>
                    <li>1,103 DQ measures will be executed</li>
                    <li>Results will be available in approximately 2-4 hours</li>
                  </ul>
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-between border-t pt-6">
            <Button variant="ghost" onClick={() => setCurrentStep(3)}>
              <ArrowLeft className="h-4 w-4 mr-2" /> Back
            </Button>
            <Button onClick={handleSubmit} size="lg" className="gap-2" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
              {isSubmitting ? "Submitting..." : "Submit for Processing"}
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}
