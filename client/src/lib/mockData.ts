import { addDays, subDays, subHours, subMinutes } from "date-fns";

// ============================================================================
// TYPES
// ============================================================================

export type SubmissionStatus = "Draft" | "Uploading" | "Processing" | "Completed" | "Failed" | "Warnings";
export type FileStatus = "Pending" | "Uploading" | "Validating" | "Processing" | "Completed" | "Failed" | "Warnings";
export type Environment = "Test" | "Production";
export type Severity = "Critical" | "High" | "Medium" | "Low";
export type MeasureStatus = "Passed" | "Failed" | "Flagged" | "Skipped";

export interface TMSISFile {
  id: string;
  code: string; // ELG, CLT, CIP, COT, CRX, MCR, PRV, TPL, FTX
  name: string;
  fullName: string;
  fileName: string; // T-MSIS filename: [Env]_[State]_[Action][Entity]_[Period]_[Seq].[ext]
  entityCode: string; // Single letter entity code (E, L, I, O, R, M, P, T, F)
  status: FileStatus;
  records: number;
  fileSize: string;
  uploadedAt?: Date;
  validatedAt?: Date;
  measures: {
    total: number;
    passed: number;
    failed: number;
    flagged: number;
  };
  errorsBySevertiy: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
}

export interface MeasureSpecStep {
  step: number;
  description: string;
  instructions: string;
  recordCount: number;
}

export interface MeasureHistoryPoint {
  period: string;
  value: number;
  status: "passed" | "failed";
}

export interface DQMeasure {
  id: string;
  measureId: string;
  name: string;
  description: string;
  fileType: string;
  claimCategory: string;
  obaCategory: string;
  priority: Severity;
  tpiIndicator: string;
  numerator: number;
  denominator: number;
  measureValue: number;
  targetRangeMin: number;
  targetRangeMax: number;
  status: MeasureStatus;
  errantCount: number;
  measureHistory: MeasureHistoryPoint[];
  specifications: MeasureSpecStep[];
  // Legacy fields for compatibility
  category: string;
  severity: Severity;
  rate: number;
  thresholdMin: number;
  thresholdMax: number;
}

export interface ErrantRecord {
  id: string;
  measureId: string;
  recordKey: string;
  secondaryKey?: string;
  fileType: string;
  failureReason: string;
  failedField: string;
  failedValue: string;
  contextFields: Record<string, string>;
}

export interface ProcessingStep {
  id: string;
  name: string;
  status: "pending" | "running" | "completed" | "failed";
  progress: number;
  startedAt?: Date;
  completedAt?: Date;
  recordsProcessed?: number;
}

export interface Submission {
  id: string;
  parentId?: string;
  environment: Environment;
  state: string;
  reportingPeriod: string;
  submittedAt: Date;
  submittedBy: string;
  status: SubmissionStatus;
  qualityScore: number;
  files: TMSISFile[];
  processingSteps: ProcessingStep[];
  totalRecords: number;
  totalMeasures: number;
  passedMeasures: number;
  failedMeasures: number;
  flaggedMeasures: number;
  processingDuration?: string;
  notes?: string;
}

export interface Alert {
  id: number;
  type: "error" | "warning" | "info" | "success";
  title: string;
  message: string;
  timestamp: Date;
  submissionId?: string;
  measureId?: string;
  read: boolean;
}

export interface DQRule {
  id: string;
  ruleId: string;
  name: string;
  description: string;
  category: string;
  fileType: string;
  severity: Severity;
  isActive: boolean;
  thresholdMin: number;
  thresholdMax: number;
  owner?: string;
  lastModified: Date;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: "Admin" | "Analyst" | "Submitter" | "Viewer";
  department: string;
  lastActive: Date;
  avatar?: string;
}

// ============================================================================
// T-MSIS FILE DEFINITIONS
// ============================================================================

// Entity codes for T-MSIS filename convention: [Env]_[State]_[Action][Entity]_[Period]_[Seq].[ext]
export const TMSIS_FILE_TYPES = [
  { code: "ELG", entityCode: "E", name: "Eligibility", fullName: "Eligibility File" },
  { code: "CLT", entityCode: "L", name: "Claims LT", fullName: "Claims Long-Term Care" },
  { code: "CIP", entityCode: "I", name: "Claims IP", fullName: "Claims Inpatient" },
  { code: "COT", entityCode: "O", name: "Claims OT", fullName: "Claims Outpatient/Other" },
  { code: "CRX", entityCode: "R", name: "Claims RX", fullName: "Claims Pharmacy" },
  { code: "MCR", entityCode: "M", name: "Managed Care", fullName: "Managed Care File" },
  { code: "PRV", entityCode: "P", name: "Provider", fullName: "Provider File" },
  { code: "TPL", entityCode: "T", name: "TPL", fullName: "Third Party Liability" },
  { code: "FTX", entityCode: "F", name: "Financial", fullName: "Financial Transactions" },
];

// ============================================================================
// MOCK DATA GENERATORS
// ============================================================================

const generateTMSISFiles = (submissionId: string, status: SubmissionStatus): TMSISFile[] => {
  const baseRecords = [49774, 49637, 49469, 49800, 48355, 47793, 48976, 43175, 49878];

  // Parse submission ID to extract components: P-TX-202501-01 -> env=P, state=TX, period=202501, seq=01
  const parts = submissionId.split("-");
  const env = parts[0] || "P"; // P or T
  const state = parts[1] || "TX";
  const period = parts[2] || "202501";
  const seq = parts[3] || "01";

  return TMSIS_FILE_TYPES.map((fileType, index) => {
    const isCompleted = status === "Completed" || status === "Warnings";
    const isProcessing = status === "Processing";
    const fileIndex = index;

    let fileStatus: FileStatus = "Pending";
    if (isCompleted) {
      fileStatus = index === 0 || index === 3 ? "Warnings" : "Completed";
    } else if (isProcessing) {
      if (fileIndex < 5) fileStatus = "Completed";
      else if (fileIndex === 5) fileStatus = "Processing";
      else fileStatus = "Pending";
    }

    const records = fileStatus === "Completed" || fileStatus === "Warnings" ? baseRecords[index] : 0;
    const errorsBySeverity = fileStatus === "Warnings" ? {
      critical: Math.floor(Math.random() * 5),
      high: Math.floor(Math.random() * 10) + 2,
      medium: Math.floor(Math.random() * 20) + 5,
      low: Math.floor(Math.random() * 30) + 10,
    } : { critical: 0, high: 0, medium: 0, low: 0 };

    const totalErrors = errorsBySeverity.critical + errorsBySeverity.high + errorsBySeverity.medium + errorsBySeverity.low;
    const measuresPassed = Math.floor(Math.random() * 30) + 90;
    const measuresFailed = totalErrors > 0 ? Math.floor(Math.random() * 8) + 2 : 0;

    // Generate T-MSIS filename: [Env]_[State]_C[Entity]_[Period]_[Seq].txt
    // Example: P_TX_CE_202501_01.txt (Production, Texas, Create Eligibility, Jan 2025, Seq 01)
    const fileName = `${env}_${state}_C${fileType.entityCode}_${period}_${seq}.txt`;

    return {
      id: `${submissionId}-${fileType.code}`,
      code: fileType.code,
      entityCode: fileType.entityCode,
      name: fileType.name,
      fullName: fileType.fullName,
      fileName,
      status: fileStatus,
      records,
      fileSize: `${Math.floor(Math.random() * 500) + 50} MB`,
      uploadedAt: fileStatus !== "Pending" ? subHours(new Date(), Math.random() * 5) : undefined,
      validatedAt: fileStatus === "Completed" || fileStatus === "Warnings" ? subMinutes(new Date(), Math.random() * 60) : undefined,
      measures: {
        total: measuresPassed + measuresFailed + Math.floor(Math.random() * 5),
        passed: measuresPassed,
        failed: measuresFailed,
        flagged: Math.floor(Math.random() * 5),
      },
      errorsBySevertiy: errorsBySeverity,
    };
  });
};

const generateProcessingSteps = (status: SubmissionStatus): ProcessingStep[] => {
  const steps = [
    { id: "1", name: "File Upload", status: "completed" as const, progress: 100 },
    { id: "2", name: "Schema Validation", status: "completed" as const, progress: 100 },
    { id: "3", name: "Data Ingestion", status: "completed" as const, progress: 100 },
    { id: "4", name: "View Creation", status: status === "Processing" ? "running" as const : "completed" as const, progress: status === "Processing" ? 67 : 100 },
    { id: "5", name: "DQ Measures Execution", status: status === "Processing" ? "pending" as const : "completed" as const, progress: status === "Processing" ? 0 : 100 },
    { id: "6", name: "Threshold Evaluation", status: status === "Processing" ? "pending" as const : "completed" as const, progress: status === "Processing" ? 0 : 100 },
    { id: "7", name: "Error Record Capture", status: status === "Processing" ? "pending" as const : "completed" as const, progress: status === "Processing" ? 0 : 100 },
    { id: "8", name: "Results Export", status: status === "Processing" ? "pending" as const : "completed" as const, progress: status === "Processing" ? 0 : 100 },
  ];

  return steps.map(step => ({
    ...step,
    startedAt: step.status !== "pending" ? subMinutes(new Date(), Math.random() * 120) : undefined,
    completedAt: step.status === "completed" ? subMinutes(new Date(), Math.random() * 60) : undefined,
    recordsProcessed: step.status === "completed" ? Math.floor(Math.random() * 100000) + 50000 : undefined,
  }));
};

// ============================================================================
// MOCK SUBMISSIONS
// ============================================================================

// Submission IDs follow T-MSIS convention: [Env]-[State]-[Period]-[Seq]
// Example: P-TX-202501-01 = Production, Texas, January 2025, Sequence 01
export const mockSubmissions: Submission[] = [
  {
    id: "P-TX-202501-01",
    environment: "Production",
    state: "Texas",
    reportingPeriod: "January 2025",
    submittedAt: subDays(new Date(), 2),
    submittedBy: "Sarah Johnson",
    status: "Completed",
    qualityScore: 94.2,
    files: generateTMSISFiles("P-TX-202501-01", "Completed"),
    processingSteps: generateProcessingSteps("Completed"),
    totalRecords: 436857,
    totalMeasures: 1103,
    passedMeasures: 1089,
    failedMeasures: 6,
    flaggedMeasures: 8,
    processingDuration: "2h 34m",
  },
  {
    id: "P-TX-202412-01",
    environment: "Production",
    state: "Texas",
    reportingPeriod: "December 2024",
    submittedAt: subDays(new Date(), 5),
    submittedBy: "Mike Chen",
    status: "Warnings",
    qualityScore: 87.5,
    files: generateTMSISFiles("P-TX-202412-01", "Warnings"),
    processingSteps: generateProcessingSteps("Completed"),
    totalRecords: 428934,
    totalMeasures: 1103,
    passedMeasures: 1045,
    failedMeasures: 42,
    flaggedMeasures: 16,
    processingDuration: "3h 12m",
  },
  {
    id: "P-TX-202412-02",
    parentId: "P-TX-202412-01",
    environment: "Production",
    state: "Texas",
    reportingPeriod: "December 2024",
    submittedAt: subHours(new Date(), 2),
    submittedBy: "Mike Chen",
    status: "Processing",
    qualityScore: 0,
    files: generateTMSISFiles("P-TX-202412-02", "Processing"),
    processingSteps: generateProcessingSteps("Processing"),
    totalRecords: 0,
    totalMeasures: 1103,
    passedMeasures: 0,
    failedMeasures: 0,
    flaggedMeasures: 0,
    notes: "Resubmission with corrected eligibility data",
  },
  {
    id: "T-TX-202501-01",
    environment: "Test",
    state: "Texas",
    reportingPeriod: "January 2025",
    submittedAt: subDays(new Date(), 1),
    submittedBy: "Sarah Johnson",
    status: "Completed",
    qualityScore: 91.8,
    files: generateTMSISFiles("T-TX-202501-01", "Completed"),
    processingSteps: generateProcessingSteps("Completed"),
    totalRecords: 125000,
    totalMeasures: 1103,
    passedMeasures: 1078,
    failedMeasures: 15,
    flaggedMeasures: 10,
    processingDuration: "45m",
    notes: "Test run before production submission",
  },
  {
    id: "P-TX-202411-01",
    environment: "Production",
    state: "Texas",
    reportingPeriod: "November 2024",
    submittedAt: subDays(new Date(), 30),
    submittedBy: "Emily Davis",
    status: "Completed",
    qualityScore: 96.1,
    files: generateTMSISFiles("P-TX-202411-01", "Completed"),
    processingSteps: generateProcessingSteps("Completed"),
    totalRecords: 445123,
    totalMeasures: 1103,
    passedMeasures: 1095,
    failedMeasures: 3,
    flaggedMeasures: 5,
    processingDuration: "2h 18m",
  },
];

// ============================================================================
// MOCK DQ MEASURES - Enhanced with IMERSIS-level detail
// ============================================================================

// DQ Measures using CMS V4 display format: [Category]-[Topic]-[Measure#]-[Version]
// Categories: EL (Eligibility), ALL (Cross-File), EXP (Expenditure), FFS (Fee-for-Service), MCR (Managed Care), MIS (Miscellaneous)
export const mockDQMeasures: DQMeasure[] = [
  {
    id: "1",
    measureId: "EL-1-001-1",
    name: "Missing Social Security Number",
    description: "Percentage of eligibility records with missing or invalid SSN",
    fileType: "ELG",
    claimCategory: "N/A",
    obaCategory: "File Integrity",
    priority: "Critical",
    tpiIndicator: "TPI-101",
    numerator: 3599,
    denominator: 49774,
    measureValue: 7.23,
    targetRangeMin: 0,
    targetRangeMax: 5,
    status: "Failed",
    errantCount: 3599,
    measureHistory: [
      { period: "Aug 2024", value: 8.1, status: "failed" },
      { period: "Sep 2024", value: 7.8, status: "failed" },
      { period: "Oct 2024", value: 6.2, status: "failed" },
      { period: "Nov 2024", value: 5.9, status: "failed" },
      { period: "Dec 2024", value: 6.8, status: "failed" },
      { period: "Jan 2025", value: 7.23, status: "failed" },
    ],
    specifications: [
      { step: 1, description: "Select Eligibility Records", instructions: "Pull all records from ELG file where RECORD-TYPE = '001'", recordCount: 49774 },
      { step: 2, description: "Identify Missing SSN", instructions: "Flag records where SSN is NULL, blank, or contains all zeros", recordCount: 2145 },
      { step: 3, description: "Identify Invalid SSN Format", instructions: "Flag records where SSN does not match pattern XXX-XX-XXXX or 9 digits", recordCount: 1454 },
      { step: 4, description: "Calculate Measure", instructions: "Divide count of errant records by total records, multiply by 100", recordCount: 3599 },
    ],
    // Legacy fields
    category: "File Integrity",
    severity: "Critical",
    rate: 7.23,
    thresholdMin: 0,
    thresholdMax: 5,
  },
  {
    id: "2",
    measureId: "EL-1-014-2",
    name: "Overlapping Enrollment Segments",
    description: "Ratio of errors for overlapping segment dates",
    fileType: "ELG",
    claimCategory: "N/A",
    obaCategory: "File Integrity",
    priority: "Critical",
    tpiIndicator: "TPI-102",
    numerator: 145,
    denominator: 49774,
    measureValue: 0.29,
    targetRangeMin: 0,
    targetRangeMax: 1,
    status: "Passed",
    errantCount: 145,
    measureHistory: [
      { period: "Aug 2024", value: 0.85, status: "passed" },
      { period: "Sep 2024", value: 0.72, status: "passed" },
      { period: "Oct 2024", value: 0.58, status: "passed" },
      { period: "Nov 2024", value: 0.41, status: "passed" },
      { period: "Dec 2024", value: 0.35, status: "passed" },
      { period: "Jan 2025", value: 0.29, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Select Enrollment Segments", instructions: "Pull all ENROLLMENT-SPAN records from ELG file", recordCount: 49774 },
      { step: 2, description: "Group by Beneficiary", instructions: "Group records by MSIS-ID to identify multiple segments per beneficiary", recordCount: 45230 },
      { step: 3, description: "Check Date Overlaps", instructions: "For each beneficiary, check if any two segments have overlapping START/END dates", recordCount: 145 },
      { step: 4, description: "Calculate Measure", instructions: "Divide overlapping segment count by total records", recordCount: 145 },
    ],
    category: "File Integrity",
    severity: "Critical",
    rate: 0.29,
    thresholdMin: 0,
    thresholdMax: 1,
  },
  {
    id: "3",
    measureId: "ALL-1-001-1",
    name: "Missing TYPE-OF-CLAIM",
    description: "Percentage of claim headers with missing type of claim",
    fileType: "CLT",
    claimCategory: "Long-Term Care",
    obaCategory: "File Integrity",
    priority: "High",
    tpiIndicator: "TPI-201",
    numerator: 1569,
    denominator: 49637,
    measureValue: 3.16,
    targetRangeMin: 0,
    targetRangeMax: 5,
    status: "Passed",
    errantCount: 1569,
    measureHistory: [
      { period: "Aug 2024", value: 4.2, status: "passed" },
      { period: "Sep 2024", value: 3.9, status: "passed" },
      { period: "Oct 2024", value: 3.5, status: "passed" },
      { period: "Nov 2024", value: 3.3, status: "passed" },
      { period: "Dec 2024", value: 3.4, status: "passed" },
      { period: "Jan 2025", value: 3.16, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Select Claim Headers", instructions: "Pull all CLAIM-HEADER records from CLT file", recordCount: 49637 },
      { step: 2, description: "Check TYPE-OF-CLAIM Field", instructions: "Identify records where TYPE-OF-CLAIM is NULL or blank", recordCount: 1569 },
      { step: 3, description: "Calculate Measure", instructions: "Divide missing count by total claim headers", recordCount: 1569 },
    ],
    category: "File Integrity",
    severity: "High",
    rate: 3.16,
    thresholdMin: 0,
    thresholdMax: 5,
  },
  {
    id: "4",
    measureId: "ALL-17-007-7",
    name: "Invalid Diagnosis Code",
    description: "Percentage of claims with invalid ICD-10 diagnosis codes",
    fileType: "CIP",
    claimCategory: "Inpatient",
    obaCategory: "Utilization",
    priority: "High",
    tpiIndicator: "TPI-301",
    numerator: 0,
    denominator: 49469,
    measureValue: 0,
    targetRangeMin: 0,
    targetRangeMax: 2,
    status: "Passed",
    errantCount: 0,
    measureHistory: [
      { period: "Aug 2024", value: 0.3, status: "passed" },
      { period: "Sep 2024", value: 0.2, status: "passed" },
      { period: "Oct 2024", value: 0.1, status: "passed" },
      { period: "Nov 2024", value: 0.05, status: "passed" },
      { period: "Dec 2024", value: 0.02, status: "passed" },
      { period: "Jan 2025", value: 0, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Select Claim Lines", instructions: "Pull all CLAIM-LINE records from CIP file with diagnosis codes", recordCount: 49469 },
      { step: 2, description: "Validate Against ICD-10", instructions: "Cross-reference each diagnosis code against CMS ICD-10 code set", recordCount: 49469 },
      { step: 3, description: "Flag Invalid Codes", instructions: "Identify codes not in valid ICD-10 list", recordCount: 0 },
      { step: 4, description: "Calculate Measure", instructions: "Divide invalid codes by total diagnosis codes", recordCount: 0 },
    ],
    category: "Utilization",
    severity: "High",
    rate: 0,
    thresholdMin: 0,
    thresholdMax: 2,
  },
  {
    id: "5",
    measureId: "FFS-7-020-1",
    name: "Missing Billing Provider NPI",
    description: "Percentage of claims missing billing provider NPI",
    fileType: "COT",
    claimCategory: "Outpatient/Other",
    obaCategory: "Provider Characteristics",
    priority: "Critical",
    tpiIndicator: "TPI-401",
    numerator: 18898,
    denominator: 49800,
    measureValue: 37.95,
    targetRangeMin: 0,
    targetRangeMax: 10,
    status: "Failed",
    errantCount: 18898,
    measureHistory: [
      { period: "Aug 2024", value: 32.1, status: "failed" },
      { period: "Sep 2024", value: 34.5, status: "failed" },
      { period: "Oct 2024", value: 35.8, status: "failed" },
      { period: "Nov 2024", value: 36.2, status: "failed" },
      { period: "Dec 2024", value: 37.1, status: "failed" },
      { period: "Jan 2025", value: 37.95, status: "failed" },
    ],
    specifications: [
      { step: 1, description: "Select Outpatient Claims", instructions: "Pull all CLAIM-HEADER records from COT file", recordCount: 49800 },
      { step: 2, description: "Check BLG-PRVDR-NPI Field", instructions: "Identify records where BLG-PRVDR-NPI is NULL, blank, or invalid format", recordCount: 18898 },
      { step: 3, description: "Validate NPI Format", instructions: "NPIs must be exactly 10 digits and pass Luhn check", recordCount: 18898 },
      { step: 4, description: "Calculate Measure", instructions: "Divide missing/invalid NPI count by total claims", recordCount: 18898 },
    ],
    category: "Provider Enrollment",
    severity: "Critical",
    rate: 37.95,
    thresholdMin: 0,
    thresholdMax: 10,
  },
  {
    id: "6",
    measureId: "FFS-4-001-3",
    name: "Missing Prescription Fill Date",
    description: "Percentage of pharmacy claims with missing fill date",
    fileType: "CRX",
    claimCategory: "Pharmacy",
    obaCategory: "File Integrity",
    priority: "Medium",
    tpiIndicator: "TPI-501",
    numerator: 45,
    denominator: 48355,
    measureValue: 0.09,
    targetRangeMin: 0,
    targetRangeMax: 1,
    status: "Passed",
    errantCount: 45,
    measureHistory: [
      { period: "Aug 2024", value: 0.15, status: "passed" },
      { period: "Sep 2024", value: 0.12, status: "passed" },
      { period: "Oct 2024", value: 0.11, status: "passed" },
      { period: "Nov 2024", value: 0.10, status: "passed" },
      { period: "Dec 2024", value: 0.09, status: "passed" },
      { period: "Jan 2025", value: 0.09, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Select Pharmacy Claims", instructions: "Pull all CLAIM-LINE records from CRX file", recordCount: 48355 },
      { step: 2, description: "Check FILL-DATE Field", instructions: "Identify records where PRESC-FILL-DATE is NULL or invalid date format", recordCount: 45 },
      { step: 3, description: "Calculate Measure", instructions: "Divide missing fill dates by total pharmacy claims", recordCount: 45 },
    ],
    category: "File Integrity",
    severity: "Medium",
    rate: 0.09,
    thresholdMin: 0,
    thresholdMax: 1,
  },
  {
    id: "7",
    measureId: "ALL-5-001-1",
    name: "Provider Without Active Enrollment",
    description: "Providers referenced in claims without active enrollment",
    fileType: "PRV",
    claimCategory: "N/A",
    obaCategory: "Provider Characteristics",
    priority: "High",
    tpiIndicator: "TPI-601",
    numerator: 2241,
    denominator: 48976,
    measureValue: 4.58,
    targetRangeMin: 0,
    targetRangeMax: 5,
    status: "Flagged",
    errantCount: 2241,
    measureHistory: [
      { period: "Aug 2024", value: 3.8, status: "passed" },
      { period: "Sep 2024", value: 4.1, status: "passed" },
      { period: "Oct 2024", value: 4.3, status: "passed" },
      { period: "Nov 2024", value: 4.4, status: "passed" },
      { period: "Dec 2024", value: 4.5, status: "passed" },
      { period: "Jan 2025", value: 4.58, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Extract Claim Provider NPIs", instructions: "Pull unique provider NPIs from all claim files (CLT, CIP, COT, CRX)", recordCount: 48976 },
      { step: 2, description: "Load Provider File", instructions: "Load all providers from PRV file with their enrollment status", recordCount: 12450 },
      { step: 3, description: "Match Providers", instructions: "Cross-reference claim NPIs against PRV file enrollment records", recordCount: 48976 },
      { step: 4, description: "Identify Missing/Inactive", instructions: "Flag claim NPIs not found in PRV or with inactive status", recordCount: 2241 },
      { step: 5, description: "Calculate Measure", instructions: "Divide unmatched providers by total unique claim providers", recordCount: 2241 },
    ],
    category: "Provider Enrollment",
    severity: "High",
    rate: 4.58,
    thresholdMin: 0,
    thresholdMax: 5,
  },
  {
    id: "8",
    measureId: "MCR-1-001-1",
    name: "Managed Care Plan ID Mismatch",
    description: "Enrollments with plan IDs not in managed care file",
    fileType: "MCR",
    claimCategory: "Managed Care",
    obaCategory: "Managed Care",
    priority: "Medium",
    tpiIndicator: "TPI-701",
    numerator: 0,
    denominator: 47793,
    measureValue: 0,
    targetRangeMin: 0,
    targetRangeMax: 2,
    status: "Passed",
    errantCount: 0,
    measureHistory: [
      { period: "Aug 2024", value: 0.5, status: "passed" },
      { period: "Sep 2024", value: 0.3, status: "passed" },
      { period: "Oct 2024", value: 0.2, status: "passed" },
      { period: "Nov 2024", value: 0.1, status: "passed" },
      { period: "Dec 2024", value: 0.05, status: "passed" },
      { period: "Jan 2025", value: 0, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Extract Enrollment Plan IDs", instructions: "Pull all MANAGED-CARE-PLAN-ID values from ELG enrollment segments", recordCount: 47793 },
      { step: 2, description: "Load MCR Plan Registry", instructions: "Load all valid plan IDs from MCR file", recordCount: 156 },
      { step: 3, description: "Cross-Reference Plans", instructions: "Match enrollment plan IDs against MCR registry", recordCount: 47793 },
      { step: 4, description: "Identify Mismatches", instructions: "Flag enrollments with plan IDs not in MCR file", recordCount: 0 },
      { step: 5, description: "Calculate Measure", instructions: "Divide mismatched count by total managed care enrollments", recordCount: 0 },
    ],
    category: "Managed Care",
    severity: "Medium",
    rate: 0,
    thresholdMin: 0,
    thresholdMax: 2,
  },
  {
    id: "9",
    measureId: "EL-6-022-1",
    name: "Missing Eligibility Group Code",
    description: "Percentage of eligibility records missing eligibility group",
    fileType: "ELG",
    claimCategory: "N/A",
    obaCategory: "Eligibility Characteristics",
    priority: "High",
    tpiIndicator: "TPI-103",
    numerator: 892,
    denominator: 49774,
    measureValue: 1.79,
    targetRangeMin: 0,
    targetRangeMax: 2,
    status: "Passed",
    errantCount: 892,
    measureHistory: [
      { period: "Aug 2024", value: 2.4, status: "failed" },
      { period: "Sep 2024", value: 2.2, status: "failed" },
      { period: "Oct 2024", value: 2.0, status: "passed" },
      { period: "Nov 2024", value: 1.9, status: "passed" },
      { period: "Dec 2024", value: 1.85, status: "passed" },
      { period: "Jan 2025", value: 1.79, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Select Eligibility Records", instructions: "Pull all records from ELG file", recordCount: 49774 },
      { step: 2, description: "Check ELIGIBILITY-GROUP", instructions: "Identify records where ELIGIBILITY-GROUP is NULL or invalid code", recordCount: 892 },
      { step: 3, description: "Validate Against Code List", instructions: "Cross-reference against valid eligibility group codes", recordCount: 892 },
      { step: 4, description: "Calculate Measure", instructions: "Divide missing/invalid by total records", recordCount: 892 },
    ],
    category: "Eligibility",
    severity: "High",
    rate: 1.79,
    thresholdMin: 0,
    thresholdMax: 2,
  },
  {
    id: "10",
    measureId: "EL-10-001-1",
    name: "TPL Coverage Without Insurer ID",
    description: "Third party liability records missing insurance carrier ID",
    fileType: "TPL",
    claimCategory: "N/A",
    obaCategory: "Third Party Liability",
    priority: "Medium",
    tpiIndicator: "TPI-801",
    numerator: 234,
    denominator: 43175,
    measureValue: 0.54,
    targetRangeMin: 0,
    targetRangeMax: 1,
    status: "Passed",
    errantCount: 234,
    measureHistory: [
      { period: "Aug 2024", value: 0.8, status: "passed" },
      { period: "Sep 2024", value: 0.7, status: "passed" },
      { period: "Oct 2024", value: 0.65, status: "passed" },
      { period: "Nov 2024", value: 0.6, status: "passed" },
      { period: "Dec 2024", value: 0.58, status: "passed" },
      { period: "Jan 2025", value: 0.54, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Select TPL Records", instructions: "Pull all TPL coverage records from TPL file", recordCount: 43175 },
      { step: 2, description: "Check INSURER-ID Field", instructions: "Identify records where TPL-INSURER-ID is NULL or blank", recordCount: 234 },
      { step: 3, description: "Calculate Measure", instructions: "Divide missing insurer IDs by total TPL records", recordCount: 234 },
    ],
    category: "Third Party Liability",
    severity: "Medium",
    rate: 0.54,
    thresholdMin: 0,
    thresholdMax: 1,
  },
  {
    id: "11",
    measureId: "EXP-22-005-1",
    name: "Payment Amount Outliers",
    description: "Financial transactions with payment amounts outside expected ranges",
    fileType: "FTX",
    claimCategory: "Financial",
    obaCategory: "Expenditures",
    priority: "High",
    tpiIndicator: "TPI-901",
    numerator: 1567,
    denominator: 49878,
    measureValue: 3.14,
    targetRangeMin: 0,
    targetRangeMax: 5,
    status: "Passed",
    errantCount: 1567,
    measureHistory: [
      { period: "Aug 2024", value: 4.2, status: "passed" },
      { period: "Sep 2024", value: 3.8, status: "passed" },
      { period: "Oct 2024", value: 3.5, status: "passed" },
      { period: "Nov 2024", value: 3.3, status: "passed" },
      { period: "Dec 2024", value: 3.2, status: "passed" },
      { period: "Jan 2025", value: 3.14, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Select Financial Transactions", instructions: "Pull all payment records from FTX file", recordCount: 49878 },
      { step: 2, description: "Calculate Statistical Bounds", instructions: "Compute mean and standard deviation of payment amounts by service type", recordCount: 49878 },
      { step: 3, description: "Identify Outliers", instructions: "Flag transactions where amount > 3 standard deviations from mean", recordCount: 1567 },
      { step: 4, description: "Calculate Measure", instructions: "Divide outlier count by total transactions", recordCount: 1567 },
    ],
    category: "Expenditures",
    severity: "High",
    rate: 3.14,
    thresholdMin: 0,
    thresholdMax: 5,
  },
  {
    id: "12",
    measureId: "ALL-1-015-1",
    name: "Service Date After Paid Date",
    description: "Claims where service date is after the payment date",
    fileType: "COT",
    claimCategory: "Outpatient/Other",
    obaCategory: "File Integrity",
    priority: "Critical",
    tpiIndicator: "TPI-402",
    numerator: 89,
    denominator: 49800,
    measureValue: 0.18,
    targetRangeMin: 0,
    targetRangeMax: 0.5,
    status: "Passed",
    errantCount: 89,
    measureHistory: [
      { period: "Aug 2024", value: 0.35, status: "passed" },
      { period: "Sep 2024", value: 0.30, status: "passed" },
      { period: "Oct 2024", value: 0.25, status: "passed" },
      { period: "Nov 2024", value: 0.22, status: "passed" },
      { period: "Dec 2024", value: 0.20, status: "passed" },
      { period: "Jan 2025", value: 0.18, status: "passed" },
    ],
    specifications: [
      { step: 1, description: "Select Claims with Dates", instructions: "Pull all COT claims with both SERVICE-DATE and PAID-DATE populated", recordCount: 49800 },
      { step: 2, description: "Compare Dates", instructions: "Identify records where SERVICE-DATE > PAID-DATE", recordCount: 89 },
      { step: 3, description: "Calculate Measure", instructions: "Divide errant count by total claims with both dates", recordCount: 89 },
    ],
    category: "File Integrity",
    severity: "Critical",
    rate: 0.18,
    thresholdMin: 0,
    thresholdMax: 0.5,
  },
];

// ============================================================================
// MOCK ERRANT RECORDS
// ============================================================================

// Errant records use CMS V4 display format measure IDs
export const mockErrantRecords: ErrantRecord[] = [
  {
    id: "1",
    measureId: "EL-1-001-1",
    recordKey: "MSIS123456789",
    fileType: "ELG",
    failureReason: "SSN field is NULL",
    failedField: "SSN",
    failedValue: "NULL",
    contextFields: {
      msis_id: "MSIS123456789",
      dob: "1985-03-15",
      enrollment_start: "2024-01-01",
      enrollment_end: "2024-12-31",
      eligibility_group: "72",
      county: "Harris",
    },
  },
  {
    id: "2",
    measureId: "EL-1-001-1",
    recordKey: "MSIS987654321",
    fileType: "ELG",
    failureReason: "SSN format invalid",
    failedField: "SSN",
    failedValue: "000-00-0000",
    contextFields: {
      msis_id: "MSIS987654321",
      dob: "1992-07-22",
      enrollment_start: "2024-03-01",
      enrollment_end: "2024-12-31",
      eligibility_group: "01",
      county: "Dallas",
    },
  },
  {
    id: "3",
    measureId: "FFS-7-020-1",
    recordKey: "ICN0000eb8f1088c0cfd58",
    secondaryKey: "001",
    fileType: "COT",
    failureReason: "Billing Provider NPI is missing",
    failedField: "BLG_PRVDR_NPI",
    failedValue: "NULL",
    contextFields: {
      icn: "ICN0000eb8f1088c0cfd58",
      line_num: "001",
      msis_id: "MSIS456789123",
      service_date: "2024-11-15",
      procedure_code: "99213",
      billed_amt: "125.00",
    },
  },
  {
    id: "4",
    measureId: "FFS-7-020-1",
    recordKey: "ICN00076db686fa0fbeb10",
    secondaryKey: "001",
    fileType: "COT",
    failureReason: "Billing Provider NPI is missing",
    failedField: "BLG_PRVDR_NPI",
    failedValue: "NULL",
    contextFields: {
      icn: "ICN00076db686fa0fbeb10",
      line_num: "001",
      msis_id: "MSIS789456123",
      service_date: "2024-11-18",
      procedure_code: "99214",
      billed_amt: "185.00",
    },
  },
];

// ============================================================================
// MOCK ALERTS
// ============================================================================

// Alerts use CMS V4 display format measure IDs
export const mockAlerts: Alert[] = [
  {
    id: 1,
    type: "error",
    title: "Critical Threshold Breach",
    message: "Measure FFS-7-020-1 (Missing Billing Provider NPI) exceeded 37.95% - threshold is 10%",
    timestamp: subMinutes(new Date(), 30),
    submissionId: "P-TX-202412-01",
    measureId: "FFS-7-020-1",
    read: false,
  },
  {
    id: 2,
    type: "error",
    title: "Measure Failed",
    message: "Measure EL-1-001-1 (Missing SSN) exceeded threshold with 7.23% failure rate",
    timestamp: subHours(new Date(), 1),
    submissionId: "P-TX-202412-01",
    measureId: "EL-1-001-1",
    read: false,
  },
  {
    id: 3,
    type: "warning",
    title: "Processing Delay",
    message: "Submission P-TX-202412-02 is taking longer than expected. Currently at View Creation step.",
    timestamp: subMinutes(new Date(), 45),
    submissionId: "P-TX-202412-02",
    read: false,
  },
  {
    id: 4,
    type: "success",
    title: "Submission Complete",
    message: "Submission P-TX-202501-01 completed successfully with 94.2% quality score",
    timestamp: subDays(new Date(), 2),
    submissionId: "P-TX-202501-01",
    read: true,
  },
  {
    id: 5,
    type: "info",
    title: "New Threshold Update",
    message: "CMS has updated thresholds for FY2025. 12 measures affected.",
    timestamp: subDays(new Date(), 3),
    read: true,
  },
];

// ============================================================================
// MOCK DQ RULES
// ============================================================================

// DQ Rules use CMS V4 display format: [Category]-[Topic]-[Measure#]-[Version]
export const mockDQRules: DQRule[] = [
  {
    id: "1",
    ruleId: "EL-1-001-1",
    name: "Missing Social Security Number",
    description: "Validates that SSN field is populated and in correct format",
    category: "File Integrity",
    fileType: "ELG",
    severity: "Critical",
    isActive: true,
    thresholdMin: 0,
    thresholdMax: 5,
    owner: "Sarah Johnson",
    lastModified: subDays(new Date(), 30),
  },
  {
    id: "2",
    ruleId: "EL-1-014-2",
    name: "Overlapping Enrollment Segments",
    description: "Checks for beneficiaries with overlapping enrollment date ranges",
    category: "File Integrity",
    fileType: "ELG",
    severity: "Critical",
    isActive: true,
    thresholdMin: 0,
    thresholdMax: 1,
    owner: "Mike Chen",
    lastModified: subDays(new Date(), 45),
  },
  {
    id: "3",
    ruleId: "ALL-1-001-1",
    name: "Missing TYPE-OF-CLAIM",
    description: "Validates claim type field is populated",
    category: "File Integrity",
    fileType: "CLT",
    severity: "High",
    isActive: true,
    thresholdMin: 0,
    thresholdMax: 5,
    owner: "Emily Davis",
    lastModified: subDays(new Date(), 20),
  },
  {
    id: "4",
    ruleId: "FFS-7-020-1",
    name: "Missing Billing Provider NPI",
    description: "Checks that billing provider NPI is present on all claims",
    category: "Provider Enrollment",
    fileType: "COT",
    severity: "Critical",
    isActive: true,
    thresholdMin: 0,
    thresholdMax: 10,
    owner: "Sarah Johnson",
    lastModified: subDays(new Date(), 15),
  },
  {
    id: "5",
    ruleId: "ALL-5-001-1",
    name: "Provider Without Active Enrollment",
    description: "Validates providers have active enrollment status",
    category: "Provider Enrollment",
    fileType: "PRV",
    severity: "High",
    isActive: true,
    thresholdMin: 0,
    thresholdMax: 5,
    owner: "Mike Chen",
    lastModified: subDays(new Date(), 60),
  },
  {
    id: "6",
    ruleId: "FFS-4-001-1",
    name: "Legacy NDC Format Check",
    description: "Validates NDC codes against legacy format (deprecated)",
    category: "Utilization",
    fileType: "CRX",
    severity: "Low",
    isActive: false,
    thresholdMin: 0,
    thresholdMax: 100,
    owner: "System",
    lastModified: subDays(new Date(), 180),
  },
];

// ============================================================================
// MOCK USERS
// ============================================================================

export const mockUsers: User[] = [
  {
    id: "1",
    name: "Sarah Johnson",
    email: "sarah.johnson@state.gov",
    role: "Admin",
    department: "Medicaid Data Services",
    lastActive: subMinutes(new Date(), 5),
  },
  {
    id: "2",
    name: "Mike Chen",
    email: "mike.chen@state.gov",
    role: "Analyst",
    department: "Medicaid Data Services",
    lastActive: subHours(new Date(), 2),
  },
  {
    id: "3",
    name: "Emily Davis",
    email: "emily.davis@state.gov",
    role: "Submitter",
    department: "Claims Processing",
    lastActive: subHours(new Date(), 8),
  },
  {
    id: "4",
    name: "James Wilson",
    email: "james.wilson@state.gov",
    role: "Viewer",
    department: "Policy & Compliance",
    lastActive: subDays(new Date(), 1),
  },
];

// ============================================================================
// VALIDATION RESULTS (Primary & Secondary)
// ============================================================================

export interface ValidationCheck {
  id: string;
  rule: string;
  description: string;
  status: "passed" | "failed" | "warning";
  expected?: string;
  actual?: string;
  message?: string;
}

export interface ValidationStage {
  stage: "primary" | "secondary";
  name: string;
  status: "passed" | "failed" | "warning";
  checks: ValidationCheck[];
}

// Mock validation results for a completed submission
export const mockValidationResults: ValidationStage[] = [
  {
    stage: "primary",
    name: "Filename Validation",
    status: "passed",
    checks: [
      {
        id: "p1",
        rule: "Filename Format",
        description: "Filename follows T-MSIS naming convention",
        status: "passed",
        expected: "[Env]_[State]_[Action][Entity]_[Period]_[Seq].[ext]",
        actual: "P_TX_CE_202501_01.txt",
      },
      {
        id: "p2",
        rule: "Environment Code",
        description: "Valid environment indicator (P/T)",
        status: "passed",
        expected: "P or T",
        actual: "P",
      },
      {
        id: "p3",
        rule: "State Code",
        description: "Valid 2-letter state code",
        status: "passed",
        expected: "Valid US state",
        actual: "TX",
      },
      {
        id: "p4",
        rule: "Action Code",
        description: "Valid submission action (C/R/U)",
        status: "passed",
        expected: "C, R, or U",
        actual: "C (Create)",
      },
      {
        id: "p5",
        rule: "Entity Code",
        description: "Valid file entity type",
        status: "passed",
        expected: "E, P, R, C, or F",
        actual: "E (Eligibility)",
      },
      {
        id: "p6",
        rule: "Period Format",
        description: "Reporting period in YYYYMM format",
        status: "passed",
        expected: "YYYYMM",
        actual: "202501",
      },
      {
        id: "p7",
        rule: "Sequence Number",
        description: "Valid sequence (01-99)",
        status: "passed",
        expected: "01-99",
        actual: "01",
      },
      {
        id: "p8",
        rule: "File Extension",
        description: "Valid file extension",
        status: "passed",
        expected: ".txt, .dat, or .csv",
        actual: ".txt",
      },
    ],
  },
  {
    stage: "secondary",
    name: "Header & Structure Validation",
    status: "warning",
    checks: [
      {
        id: "s1",
        rule: "Header Record Present",
        description: "File contains valid header record",
        status: "passed",
        actual: "ELG.001.001 found",
      },
      {
        id: "s2",
        rule: "Header Field Count",
        description: "Header contains required number of fields",
        status: "passed",
        expected: "15 fields",
        actual: "15 fields",
      },
      {
        id: "s3",
        rule: "Mandatory Fields",
        description: "All required header fields populated",
        status: "passed",
        actual: "All 15 mandatory fields present",
      },
      {
        id: "s4",
        rule: "File Type Match",
        description: "Header FILE-NAME matches filename entity",
        status: "passed",
        expected: "ELG",
        actual: "ELG",
      },
      {
        id: "s5",
        rule: "State Code Match",
        description: "Header state matches filename state",
        status: "passed",
        expected: "TX",
        actual: "TX",
      },
      {
        id: "s6",
        rule: "Period Match",
        description: "Header dates match filename period",
        status: "passed",
        expected: "202501",
        actual: "START: 20250101, END: 20250131",
      },
      {
        id: "s7",
        rule: "Date Logic",
        description: "Start/end dates are valid and ordered",
        status: "passed",
        actual: "Start < End, valid calendar dates",
      },
      {
        id: "s8",
        rule: "Environment Match",
        description: "Header FILE-STATUS matches filename",
        status: "passed",
        expected: "P",
        actual: "P",
      },
      {
        id: "s9",
        rule: "Transaction Type Match",
        description: "Header submission type matches action code",
        status: "passed",
        expected: "O (Original)",
        actual: "O",
      },
      {
        id: "s10",
        rule: "Record Count",
        description: "Header count matches actual records",
        status: "warning",
        expected: "436,857",
        actual: "436,855",
        message: "Minor discrepancy: 2 records difference",
      },
      {
        id: "s11",
        rule: "Sequence Progression",
        description: "Sequence number is valid for submission type",
        status: "passed",
        actual: "Sequence 01 valid for CREATE action",
      },
      {
        id: "s12",
        rule: "File Encoding",
        description: "File uses declared encoding",
        status: "passed",
        expected: "UTF-8",
        actual: "UTF-8",
      },
    ],
  },
];

// ============================================================================
// TREND DATA
// ============================================================================

export const qualityTrendData = [
  { month: "Aug 2024", score: 88.2, critical: 8, high: 15, medium: 24, totalIssues: 47 },
  { month: "Sep 2024", score: 89.5, critical: 6, high: 12, medium: 22, totalIssues: 40 },
  { month: "Oct 2024", score: 92.1, critical: 4, high: 10, medium: 18, totalIssues: 32 },
  { month: "Nov 2024", score: 96.1, critical: 2, high: 5, medium: 12, totalIssues: 19 },
  { month: "Dec 2024", score: 87.5, critical: 12, high: 18, medium: 28, totalIssues: 58 },
  { month: "Jan 2025", score: 94.2, critical: 3, high: 8, medium: 15, totalIssues: 26 },
];

export const fileQualityData = TMSIS_FILE_TYPES.map((file, index) => ({
  fileCode: file.code,
  fileName: file.name,
  fullName: file.fullName,
  records: [49774, 49637, 49469, 49800, 48355, 47793, 48976, 43175, 49878][index],
  errors: [3599, 1569, 0, 18898, 45, 0, 2241, 0, 4671][index],
  errorRate: [7.23, 3.16, 0, 37.95, 0.09, 0, 4.58, 0, 9.37][index],
  qualityStatus: [7.23, 3.16, 0, 37.95, 0.09, 0, 4.58, 0, 9.37][index] > 10 ? "Poor" :
                 [7.23, 3.16, 0, 37.95, 0.09, 0, 4.58, 0, 9.37][index] > 5 ? "Fair" : "Good",
  critical: [2, 0, 0, 5, 0, 0, 1, 0, 0][index],
  high: [4, 2, 0, 8, 0, 0, 3, 0, 2][index],
  medium: [6, 3, 0, 12, 1, 0, 4, 0, 5][index],
}));

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

export const getSubmissionById = (id: string): Submission | undefined => {
  return mockSubmissions.find(s => s.id === id);
};

export const getMeasuresBySubmission = (submissionId: string): DQMeasure[] => {
  return mockDQMeasures;
};

export const getErrantRecordsByMeasure = (measureId: string): ErrantRecord[] => {
  return mockErrantRecords.filter(r => r.measureId === measureId);
};

export const getActiveAlerts = (): Alert[] => {
  return mockAlerts.filter(a => !a.read);
};

// Legacy exports for backward compatibility
export const alerts = mockAlerts.map(a => ({
  id: a.id,
  type: a.type,
  message: a.message,
}));
