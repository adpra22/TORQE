import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BookOpen,
  Server,
  FileText,
  BarChart3,
  Search,
  Upload,
  CheckCircle2,
  AlertCircle,
  FileCode,
  Database,
  Shield,
  ArrowRight,
  ExternalLink,
  Copy,
  Flame,
  Terminal,
  FolderTree,
  Tag,
  HelpCircle,
  Clock,
  Users,
  Activity,
  Download,
  ChevronRight
} from "lucide-react";

// DQ Measures data from CMS V4 Thresholds - Representative sample
const dqMeasures = [
  // ALL Category (Cross-File)
  { id: "ALL-1-001-7", category: "ALL", name: "Provider ID Valid Format", description: "Percentage of records with valid provider ID format", type: "Claims Percentage", threshold: "95%", fileTypes: ["CLT", "CIP", "COT", "CRX"] },
  { id: "ALL-1-002-7", category: "ALL", name: "Diagnosis Code Valid", description: "Percentage of records with valid diagnosis codes", type: "Claims Percentage", threshold: "98%", fileTypes: ["CLT", "CIP", "COT", "CRX"] },
  { id: "ALL-1-003-7", category: "ALL", name: "Service Date Valid", description: "Percentage of records with valid service dates", type: "Claims Percentage", threshold: "99%", fileTypes: ["CLT", "CIP", "COT", "CRX"] },
  { id: "ALL-17-007-7", category: "ALL", name: "Bene ID-ICN Linkage", description: "Percentage of claims with valid beneficiary ID linkage", type: "Claims Percentage", threshold: "99.5%", fileTypes: ["All Claims"] },

  // EL Category (Eligibility)
  { id: "EL-1-001-1", category: "EL", name: "SSN Valid Format", description: "Percentage of eligibility records with valid SSN", type: "Claims Percentage", threshold: "95%", fileTypes: ["ELG"] },
  { id: "EL-1-010-9", category: "EL", name: "Date of Birth Valid", description: "Percentage of records with valid date of birth", type: "Claims Percentage", threshold: "99.9%", fileTypes: ["ELG"] },
  { id: "EL-2-001-1", category: "EL", name: "Enrollment Span Valid", description: "Percentage of records with valid enrollment spans", type: "Claims Percentage", threshold: "98%", fileTypes: ["ELG"] },
  { id: "EL-3-002-1", category: "EL", name: "County Code Valid", description: "Percentage of records with valid county codes", type: "Claims Percentage", threshold: "95%", fileTypes: ["ELG"] },
  { id: "EL-6-022-1", category: "EL", name: "Aid Category Valid", description: "Percentage of records with valid aid category", type: "Claims Percentage", threshold: "99%", fileTypes: ["ELG"] },
  { id: "EL-10-001-1", category: "EL", name: "Dual Status Indicator", description: "Percentage with valid dual eligibility status", type: "Claims Percentage", threshold: "98%", fileTypes: ["ELG"] },

  // EXP Category (Expenditure)
  { id: "EXP-1-001-1", category: "EXP", name: "Total Expenditure Sum", description: "Sum of total Medicaid expenditures", type: "Sum", threshold: "N/A", fileTypes: ["All Claims"] },
  { id: "EXP-6-001-1", category: "EXP", name: "FFS Expenditure", description: "Fee-for-service expenditure totals", type: "Sum", threshold: "N/A", fileTypes: ["CLT", "CIP", "COT", "CRX"] },
  { id: "EXP-11-001-1", category: "EXP", name: "MCO Capitation", description: "Managed care capitation payments", type: "Sum", threshold: "N/A", fileTypes: ["MCR"] },
  { id: "EXP-22-005-1", category: "EXP", name: "Drug Rebate Amount", description: "Total drug rebate amounts", type: "Sum", threshold: "N/A", fileTypes: ["CRX"] },

  // FFS Category (Fee-for-Service)
  { id: "FFS-1-001-1", category: "FFS", name: "FFS Claim Count", description: "Count of fee-for-service claims", type: "Count", threshold: "N/A", fileTypes: ["CLT", "CIP", "COT", "CRX"] },
  { id: "FFS-2-001-1", category: "FFS", name: "FFS Average Payment", description: "Average FFS payment per claim", type: "Average", threshold: "N/A", fileTypes: ["CLT", "CIP", "COT", "CRX"] },
  { id: "FFS-3-001-1", category: "FFS", name: "FFS Utilization Rate", description: "FFS utilization rate per 1000 enrollees", type: "Rate", threshold: "N/A", fileTypes: ["CLT", "CIP", "COT", "CRX"] },

  // MCR Category (Managed Care)
  { id: "MCR-1-001-1", category: "MCR", name: "MCO Enrollment Count", description: "Count of MCO enrolled beneficiaries", type: "Count", threshold: "N/A", fileTypes: ["MCR"] },
  { id: "MCR-2-001-1", category: "MCR", name: "Plan ID Valid", description: "Percentage of records with valid plan IDs", type: "Claims Percentage", threshold: "99%", fileTypes: ["MCR"] },

  // MIS Category (Miscellaneous)
  { id: "MIS-1-001-1", category: "MIS", name: "Record Completeness", description: "Overall record completeness percentage", type: "Claims Percentage", threshold: "95%", fileTypes: ["All"] },
  { id: "MIS-2-001-1", category: "MIS", name: "Timeliness Score", description: "Data submission timeliness metric", type: "Score", threshold: "90%", fileTypes: ["All"] },
];

// T-MSIS File Types
const fileTypes = [
  { code: "ELG", entity: "E", name: "Eligibility", description: "Beneficiary eligibility and enrollment information", segments: 9, elements: 156 },
  { code: "CLT", entity: "L", name: "Claims LT", description: "Long-term care institutional claims", segments: 5, elements: 89 },
  { code: "CIP", entity: "I", name: "Claims IP", description: "Inpatient hospital claims", segments: 5, elements: 112 },
  { code: "COT", entity: "O", name: "Claims OT", description: "Other services (outpatient/professional) claims", segments: 5, elements: 98 },
  { code: "CRX", entity: "R", name: "Claims RX", description: "Pharmacy/prescription drug claims", segments: 5, elements: 76 },
  { code: "MCR", entity: "M", name: "Managed Care", description: "Managed care plan and enrollment data", segments: 6, elements: 84 },
  { code: "PRV", entity: "P", name: "Provider", description: "Provider attributes and enrollment", segments: 7, elements: 143 },
  { code: "TPL", entity: "T", name: "Third Party Liability", description: "Third party liability/insurance data", segments: 4, elements: 52 },
  { code: "FTX", entity: "F", name: "Financial Transactions", description: "Financial transaction records", segments: 3, elements: 41 },
];

// Sample data elements for ELG file
const eligibilityElements = [
  { name: "MSIS_ID", segment: "DE-001", type: "VARCHAR(32)", required: true, description: "Medicaid State Information System Identifier" },
  { name: "SSN", segment: "DE-002", type: "VARCHAR(9)", required: false, description: "Social Security Number" },
  { name: "BIRTH_DT", segment: "DE-003", type: "DATE", required: true, description: "Date of Birth" },
  { name: "DEATH_DT", segment: "DE-004", type: "DATE", required: false, description: "Date of Death" },
  { name: "GENDER_CD", segment: "DE-005", type: "VARCHAR(1)", required: true, description: "Gender Code (M/F/U)" },
  { name: "RACE_ETHNICITY_CD", segment: "DE-006", type: "VARCHAR(2)", required: true, description: "Race/Ethnicity Code" },
  { name: "STATE_CD", segment: "DE-007", type: "VARCHAR(2)", required: true, description: "State FIPS Code" },
  { name: "COUNTY_CD", segment: "DE-008", type: "VARCHAR(3)", required: true, description: "County FIPS Code" },
  { name: "ZIP_CD", segment: "DE-009", type: "VARCHAR(5)", required: true, description: "ZIP Code" },
  { name: "ENRL_START_DT", segment: "DE-010", type: "DATE", required: true, description: "Enrollment Start Date" },
  { name: "ENRL_END_DT", segment: "DE-011", type: "DATE", required: true, description: "Enrollment End Date" },
  { name: "ELIG_GRP_CD", segment: "DE-012", type: "VARCHAR(2)", required: true, description: "Eligibility Group Code" },
  { name: "DUAL_ELIG_CD", segment: "DE-013", type: "VARCHAR(2)", required: false, description: "Dual Eligibility Code" },
  { name: "MC_PLAN_ID", segment: "DE-014", type: "VARCHAR(12)", required: false, description: "Managed Care Plan ID" },
  { name: "PRIMARY_LANG_CD", segment: "DE-015", type: "VARCHAR(3)", required: false, description: "Primary Language Code" },
];

export default function Help() {
  const [searchQuery, setSearchQuery] = useState("");
  const [measureCategory, setMeasureCategory] = useState("all");

  const filteredMeasures = dqMeasures.filter(m => {
    const matchesSearch = searchQuery === "" ||
      m.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = measureCategory === "all" || m.category === measureCategory;
    return matchesSearch && matchesCategory;
  });

  const measureCategories = [
    { value: "all", label: "All Categories", count: dqMeasures.length },
    { value: "EL", label: "Eligibility (EL)", count: dqMeasures.filter(m => m.category === "EL").length },
    { value: "ALL", label: "Cross-File (ALL)", count: dqMeasures.filter(m => m.category === "ALL").length },
    { value: "EXP", label: "Expenditure (EXP)", count: dqMeasures.filter(m => m.category === "EXP").length },
    { value: "FFS", label: "Fee-for-Service (FFS)", count: dqMeasures.filter(m => m.category === "FFS").length },
    { value: "MCR", label: "Managed Care (MCR)", count: dqMeasures.filter(m => m.category === "MCR").length },
    { value: "MIS", label: "Miscellaneous (MIS)", count: dqMeasures.filter(m => m.category === "MIS").length },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
          <BookOpen className="h-8 w-8 text-orange-500" />
          Help & Documentation
        </h1>
        <p className="text-muted-foreground mt-1">
          Comprehensive guide to T-MSIS data submission and quality measures
        </p>
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="hover:border-orange-300 cursor-pointer transition-colors">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-orange-100 flex items-center justify-center">
              <Upload className="h-5 w-5 text-orange-600" />
            </div>
            <div>
              <p className="font-medium text-sm">Getting Started</p>
              <p className="text-xs text-muted-foreground">Quick start guide</p>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:border-orange-300 cursor-pointer transition-colors">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
              <Server className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="font-medium text-sm">SFTP Setup</p>
              <p className="text-xs text-muted-foreground">Connection guide</p>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:border-orange-300 cursor-pointer transition-colors">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-emerald-100 flex items-center justify-center">
              <BarChart3 className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <p className="font-medium text-sm">DQ Measures</p>
              <p className="text-xs text-muted-foreground">V4 Reference</p>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:border-orange-300 cursor-pointer transition-colors">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-purple-100 flex items-center justify-center">
              <FileCode className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <p className="font-medium text-sm">File Layouts</p>
              <p className="text-xs text-muted-foreground">Data elements</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Tabs */}
      <Tabs defaultValue="getting-started" className="space-y-6">
        <TabsList className="grid w-full grid-cols-5 lg:w-auto lg:inline-flex">
          <TabsTrigger value="getting-started" className="gap-2">
            <Flame className="h-4 w-4" />
            <span className="hidden sm:inline">Getting Started</span>
          </TabsTrigger>
          <TabsTrigger value="sftp" className="gap-2">
            <Server className="h-4 w-4" />
            <span className="hidden sm:inline">SFTP</span>
          </TabsTrigger>
          <TabsTrigger value="measures" className="gap-2">
            <BarChart3 className="h-4 w-4" />
            <span className="hidden sm:inline">DQ Measures</span>
          </TabsTrigger>
          <TabsTrigger value="files" className="gap-2">
            <FileText className="h-4 w-4" />
            <span className="hidden sm:inline">File Types</span>
          </TabsTrigger>
          <TabsTrigger value="naming" className="gap-2">
            <Tag className="h-4 w-4" />
            <span className="hidden sm:inline">Naming</span>
          </TabsTrigger>
        </TabsList>

        {/* Getting Started Tab */}
        <TabsContent value="getting-started" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-orange-500" />
                Welcome to TORQE
              </CardTitle>
              <CardDescription>
                T-MSIS Outcome Review Quality Engine - Your centralized platform for managing Medicaid data quality
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h3 className="font-semibold flex items-center gap-2">
                    <Activity className="h-4 w-4 text-orange-500" />
                    What is TORQE?
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    TORQE is a comprehensive data quality management platform designed for state Medicaid agencies
                    to monitor, analyze, and improve their T-MSIS data submissions to CMS. It provides real-time
                    quality metrics, automated validation, and actionable insights.
                  </p>
                </div>
                <div className="space-y-4">
                  <h3 className="font-semibold flex items-center gap-2">
                    <Users className="h-4 w-4 text-orange-500" />
                    Who Should Use TORQE?
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    State Medicaid DQ Administrators, Data Analysts, MMIS Teams, and anyone responsible for
                    T-MSIS data quality and compliance. TORQE supports both Production (P) and Test (T)
                    submission environments.
                  </p>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="font-semibold mb-4">Quick Start Workflow</h3>
                <div className="grid md:grid-cols-4 gap-4">
                  <div className="flex flex-col items-center text-center p-4 rounded-lg bg-muted/50">
                    <div className="h-10 w-10 rounded-full bg-orange-100 flex items-center justify-center mb-2">
                      <span className="text-orange-600 font-bold">1</span>
                    </div>
                    <p className="font-medium text-sm">Configure SFTP</p>
                    <p className="text-xs text-muted-foreground mt-1">Set up secure file transfer</p>
                  </div>
                  <div className="flex flex-col items-center text-center p-4 rounded-lg bg-muted/50">
                    <div className="h-10 w-10 rounded-full bg-orange-100 flex items-center justify-center mb-2">
                      <span className="text-orange-600 font-bold">2</span>
                    </div>
                    <p className="font-medium text-sm">Upload Files</p>
                    <p className="text-xs text-muted-foreground mt-1">Submit T-MSIS data files</p>
                  </div>
                  <div className="flex flex-col items-center text-center p-4 rounded-lg bg-muted/50">
                    <div className="h-10 w-10 rounded-full bg-orange-100 flex items-center justify-center mb-2">
                      <span className="text-orange-600 font-bold">3</span>
                    </div>
                    <p className="font-medium text-sm">Review Quality</p>
                    <p className="text-xs text-muted-foreground mt-1">Analyze DQ measures</p>
                  </div>
                  <div className="flex flex-col items-center text-center p-4 rounded-lg bg-muted/50">
                    <div className="h-10 w-10 rounded-full bg-orange-100 flex items-center justify-center mb-2">
                      <span className="text-orange-600 font-bold">4</span>
                    </div>
                    <p className="font-medium text-sm">Remediate</p>
                    <p className="text-xs text-muted-foreground mt-1">Fix issues & resubmit</p>
                  </div>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="font-semibold mb-4">Key Features</h3>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="flex gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-sm">Real-time Processing Status</p>
                      <p className="text-xs text-muted-foreground">Monitor file processing as it happens</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-sm">1,103+ DQ Measures</p>
                      <p className="text-xs text-muted-foreground">Complete V4 measure library with thresholds</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-sm">Historical Trending</p>
                      <p className="text-xs text-muted-foreground">Track quality scores over time</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-sm">Automated Alerts</p>
                      <p className="text-xs text-muted-foreground">Get notified of threshold breaches</p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* FAQ Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5" />
                Frequently Asked Questions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="item-1">
                  <AccordionTrigger>What is T-MSIS?</AccordionTrigger>
                  <AccordionContent>
                    T-MSIS (Transformed Medicaid Statistical Information System) is CMS's national Medicaid
                    data system that collects enrollment, claims, provider, and managed care data from all
                    state Medicaid agencies. It replaces the legacy MSIS system with more granular,
                    person-level data.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="item-2">
                  <AccordionTrigger>What is the submission deadline?</AccordionTrigger>
                  <AccordionContent>
                    Official T-MSIS submissions are due by the 10th of each month for the prior month's
                    data. Test submissions can be made at any time for validation purposes.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="item-3">
                  <AccordionTrigger>What's the difference between Production and Test?</AccordionTrigger>
                  <AccordionContent>
                    <strong>Production (P)</strong> submissions are official data sent to CMS and used for
                    federal reporting. <strong>Test (T)</strong> submissions are for validation and quality
                    checks before official submission. Always test your data first!
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="item-4">
                  <AccordionTrigger>What is a DQ Measure vs a Validation Rule?</AccordionTrigger>
                  <AccordionContent>
                    <strong>Validation Rules</strong> (RULE-XXX) are pass/fail business rule checks that
                    flag specific errors. <strong>DQ Measures</strong> are quality statistics (percentages,
                    counts, averages) that assess overall data quality against thresholds.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="item-5">
                  <AccordionTrigger>How are quality scores calculated?</AccordionTrigger>
                  <AccordionContent>
                    Quality scores are calculated as a weighted average of DQ measure results. Each measure
                    is compared against its threshold, and scores are aggregated by file type and overall
                    submission. Failing measures negatively impact the score.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SFTP Tab */}
        <TabsContent value="sftp" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-5 w-5 text-blue-500" />
                SFTP Configuration Guide
              </CardTitle>
              <CardDescription>
                Secure File Transfer Protocol setup for T-MSIS data submission
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <div className="flex gap-2">
                  <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
                  <div>
                    <p className="font-medium text-amber-800">Important Security Note</p>
                    <p className="text-sm text-amber-700 mt-1">
                      All T-MSIS data transfers must use SFTP with SSH key authentication.
                      Password-only authentication is not supported for production environments.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h3 className="font-semibold">Connection Details</h3>
                  <div className="bg-muted rounded-lg p-4 font-mono text-sm space-y-2">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Host:</span>
                      <span>sftp.cms.hhs.gov</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Port:</span>
                      <span>22</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Protocol:</span>
                      <span>SFTP (SSH)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Auth:</span>
                      <span>SSH Key + Password</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="font-semibold">Directory Structure</h3>
                  <div className="bg-muted rounded-lg p-4 font-mono text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <FolderTree className="h-4 w-4" />
                      <span>/tmsis/</span>
                    </div>
                    <div className="ml-6 space-y-1 mt-2">
                      <div className="flex items-center gap-2">
                        <span className="text-orange-500">/inbound/</span>
                        <span className="text-xs text-muted-foreground">← Upload files here</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-emerald-500">/processed/</span>
                        <span className="text-xs text-muted-foreground">← Completed files</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-red-500">/rejected/</span>
                        <span className="text-xs text-muted-foreground">← Failed files</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-blue-500">/reports/</span>
                        <span className="text-xs text-muted-foreground">← DQ reports</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="font-semibold mb-4">Setup Instructions</h3>
                <div className="space-y-4">
                  <div className="flex gap-4">
                    <div className="h-8 w-8 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
                      <span className="text-orange-600 font-bold text-sm">1</span>
                    </div>
                    <div>
                      <p className="font-medium">Generate SSH Key Pair</p>
                      <div className="bg-slate-900 text-slate-100 rounded-lg p-3 mt-2 font-mono text-sm overflow-x-auto">
                        <div className="flex items-center gap-2">
                          <Terminal className="h-4 w-4 text-slate-400" />
                          <span>ssh-keygen -t rsa -b 4096 -f ~/.ssh/tmsis_key</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="h-8 w-8 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
                      <span className="text-orange-600 font-bold text-sm">2</span>
                    </div>
                    <div>
                      <p className="font-medium">Submit Public Key to CMS</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Send your public key (tmsis_key.pub) to your CMS State Officer for registration.
                        Keep your private key secure and never share it.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="h-8 w-8 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
                      <span className="text-orange-600 font-bold text-sm">3</span>
                    </div>
                    <div>
                      <p className="font-medium">Configure SFTP Client</p>
                      <div className="bg-slate-900 text-slate-100 rounded-lg p-3 mt-2 font-mono text-sm overflow-x-auto">
                        <div className="text-slate-400"># ~/.ssh/config</div>
                        <div>Host tmsis</div>
                        <div className="ml-4">HostName sftp.cms.hhs.gov</div>
                        <div className="ml-4">User TX_MEDICAID</div>
                        <div className="ml-4">IdentityFile ~/.ssh/tmsis_key</div>
                        <div className="ml-4">Port 22</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="h-8 w-8 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
                      <span className="text-orange-600 font-bold text-sm">4</span>
                    </div>
                    <div>
                      <p className="font-medium">Test Connection</p>
                      <div className="bg-slate-900 text-slate-100 rounded-lg p-3 mt-2 font-mono text-sm overflow-x-auto">
                        <div className="flex items-center gap-2">
                          <Terminal className="h-4 w-4 text-slate-400" />
                          <span>sftp tmsis</span>
                        </div>
                        <div className="text-emerald-400 mt-1">Connected to sftp.cms.hhs.gov.</div>
                        <div className="text-slate-400">sftp&gt; ls</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="font-semibold mb-4">File Upload Commands</h3>
                <div className="bg-slate-900 text-slate-100 rounded-lg p-4 font-mono text-sm space-y-2">
                  <div className="text-slate-400"># Upload a single file</div>
                  <div>sftp&gt; put P_TX_CE_202501_01.txt /tmsis/inbound/</div>
                  <div className="text-slate-400 mt-3"># Upload multiple files</div>
                  <div>sftp&gt; mput P_TX_*.txt /tmsis/inbound/</div>
                  <div className="text-slate-400 mt-3"># Check upload status</div>
                  <div>sftp&gt; ls -la /tmsis/inbound/</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* DQ Measures Tab */}
        <TabsContent value="measures" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-emerald-500" />
                    Data Quality Measures Reference
                  </CardTitle>
                  <CardDescription>
                    T-MSIS Data Guide V4 — 2,036 measures across all file types
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" className="gap-2">
                  <Download className="h-4 w-4" />
                  Export CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Search and Filter */}
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by ID, name, or description..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={measureCategory} onValueChange={setMeasureCategory}>
                  <SelectTrigger className="w-full sm:w-[220px]">
                    <SelectValue placeholder="Filter by category" />
                  </SelectTrigger>
                  <SelectContent>
                    {measureCategories.map(cat => (
                      <SelectItem key={cat.value} value={cat.value}>
                        {cat.label} ({cat.count})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Category Overview */}
              <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                {[
                  { cat: "EL", label: "Eligibility", count: 201, color: "bg-blue-100 text-blue-700" },
                  { cat: "ALL", label: "Cross-File", count: 134, color: "bg-purple-100 text-purple-700" },
                  { cat: "EXP", label: "Expenditure", count: 770, color: "bg-emerald-100 text-emerald-700" },
                  { cat: "FFS", label: "FFS", count: 307, color: "bg-amber-100 text-amber-700" },
                  { cat: "MCR", label: "Managed Care", count: 6, color: "bg-pink-100 text-pink-700" },
                  { cat: "MIS", label: "Misc", count: 36, color: "bg-slate-100 text-slate-700" },
                ].map(item => (
                  <button
                    key={item.cat}
                    onClick={() => setMeasureCategory(item.cat)}
                    className={`p-2 rounded-lg text-center transition-all ${
                      measureCategory === item.cat ? "ring-2 ring-orange-500" : ""
                    } ${item.color}`}
                  >
                    <div className="text-lg font-bold">{item.count}</div>
                    <div className="text-xs">{item.label}</div>
                  </button>
                ))}
              </div>

              {/* Measures Table */}
              <div className="border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[140px]">Measure ID</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead className="hidden md:table-cell">Type</TableHead>
                      <TableHead className="hidden lg:table-cell">File Types</TableHead>
                      <TableHead className="w-[100px]">Threshold</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMeasures.map((measure) => (
                      <TableRow key={measure.id} className="cursor-pointer hover:bg-muted/50">
                        <TableCell>
                          <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">
                            {measure.id}
                          </code>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium text-sm">{measure.name}</p>
                            <p className="text-xs text-muted-foreground line-clamp-1">{measure.description}</p>
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Badge variant="outline" className="text-xs">
                            {measure.type}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <div className="flex flex-wrap gap-1">
                            {measure.fileTypes.slice(0, 3).map(ft => (
                              <Badge key={ft} variant="secondary" className="text-[10px]">
                                {ft}
                              </Badge>
                            ))}
                            {measure.fileTypes.length > 3 && (
                              <Badge variant="secondary" className="text-[10px]">
                                +{measure.fileTypes.length - 3}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className={`font-medium text-sm ${
                            measure.threshold !== "N/A" ? "text-orange-600" : "text-muted-foreground"
                          }`}>
                            {measure.threshold}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="text-center text-sm text-muted-foreground pt-2">
                Showing {filteredMeasures.length} of {dqMeasures.length} measures (sample data) •
                <a href="https://www.medicaid.gov/tmsis/dataguide/v4/data-quality-measures/"
                   target="_blank"
                   rel="noopener noreferrer"
                   className="text-orange-500 hover:underline ml-1 inline-flex items-center gap-1">
                  View full V4 catalog on medicaid.gov
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </CardContent>
          </Card>

          {/* Measure ID Format Guide */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Understanding Measure IDs</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-center p-6 bg-muted rounded-lg">
                <div className="font-mono text-2xl flex items-center gap-1">
                  <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded">EL</span>
                  <span className="text-muted-foreground">-</span>
                  <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded">10</span>
                  <span className="text-muted-foreground">-</span>
                  <span className="bg-amber-100 text-amber-700 px-2 py-1 rounded">001</span>
                  <span className="text-muted-foreground">-</span>
                  <span className="bg-purple-100 text-purple-700 px-2 py-1 rounded">1</span>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-4 mt-4 text-center text-sm">
                <div>
                  <Badge className="bg-blue-100 text-blue-700 mb-1">EL</Badge>
                  <p className="text-xs text-muted-foreground">Category</p>
                </div>
                <div>
                  <Badge className="bg-emerald-100 text-emerald-700 mb-1">10</Badge>
                  <p className="text-xs text-muted-foreground">Topic</p>
                </div>
                <div>
                  <Badge className="bg-amber-100 text-amber-700 mb-1">001</Badge>
                  <p className="text-xs text-muted-foreground">Measure #</p>
                </div>
                <div>
                  <Badge className="bg-purple-100 text-purple-700 mb-1">1</Badge>
                  <p className="text-xs text-muted-foreground">Version</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* File Types Tab */}
        <TabsContent value="files" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-purple-500" />
                T-MSIS File Types & Segment Layouts
              </CardTitle>
              <CardDescription>
                9 core file types containing Medicaid enrollment, claims, provider, and managed care data
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[80px]">Code</TableHead>
                      <TableHead className="w-[60px]">Entity</TableHead>
                      <TableHead>File Name</TableHead>
                      <TableHead className="hidden md:table-cell">Description</TableHead>
                      <TableHead className="text-center">Segments</TableHead>
                      <TableHead className="text-center">Elements</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fileTypes.map((file) => (
                      <TableRow key={file.code}>
                        <TableCell>
                          <code className="font-mono font-bold text-orange-600">{file.code}</code>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{file.entity}</Badge>
                        </TableCell>
                        <TableCell className="font-medium">{file.name}</TableCell>
                        <TableCell className="hidden md:table-cell text-muted-foreground text-sm">
                          {file.description}
                        </TableCell>
                        <TableCell className="text-center">{file.segments}</TableCell>
                        <TableCell className="text-center">{file.elements}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Sample Data Elements */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5" />
                Sample Data Elements — Eligibility (ELG)
              </CardTitle>
              <CardDescription>
                Core data elements from the Eligibility file type
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="border rounded-lg overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Element Name</TableHead>
                      <TableHead>Segment</TableHead>
                      <TableHead>Data Type</TableHead>
                      <TableHead className="text-center">Required</TableHead>
                      <TableHead className="hidden lg:table-cell">Description</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {eligibilityElements.map((element) => (
                      <TableRow key={element.name}>
                        <TableCell>
                          <code className="font-mono text-sm">{element.name}</code>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="text-xs">{element.segment}</Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{element.type}</TableCell>
                        <TableCell className="text-center">
                          {element.required ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-500 mx-auto" />
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                          {element.description}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="text-sm text-muted-foreground mt-4 text-center">
                Showing 15 of 156 elements •
                <a href="https://www.medicaid.gov/tmsis/dataguide/v4/"
                   target="_blank"
                   rel="noopener noreferrer"
                   className="text-orange-500 hover:underline ml-1">
                  View complete data dictionary
                </a>
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Naming Conventions Tab */}
        <TabsContent value="naming" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Tag className="h-5 w-5 text-amber-500" />
                T-MSIS File Naming Convention
              </CardTitle>
              <CardDescription>
                Standard naming format for all T-MSIS data files
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Visual breakdown */}
              <div className="bg-muted rounded-lg p-6">
                <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-lg md:text-2xl">
                  <span className="bg-emerald-100 text-emerald-700 px-3 py-2 rounded font-bold">P</span>
                  <span className="text-muted-foreground">_</span>
                  <span className="bg-blue-100 text-blue-700 px-3 py-2 rounded font-bold">TX</span>
                  <span className="text-muted-foreground">_</span>
                  <span className="bg-purple-100 text-purple-700 px-3 py-2 rounded font-bold">CE</span>
                  <span className="text-muted-foreground">_</span>
                  <span className="bg-amber-100 text-amber-700 px-3 py-2 rounded font-bold">202501</span>
                  <span className="text-muted-foreground">_</span>
                  <span className="bg-pink-100 text-pink-700 px-3 py-2 rounded font-bold">01</span>
                  <span className="text-muted-foreground">.</span>
                  <span className="bg-slate-200 text-slate-700 px-3 py-2 rounded font-bold">txt</span>
                </div>
              </div>

              {/* Component descriptions */}
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="border rounded-lg p-4">
                  <Badge className="bg-emerald-100 text-emerald-700 mb-2">Position 1</Badge>
                  <h4 className="font-semibold">Environment</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    <strong>P</strong> = Production, <strong>T</strong> = Test
                  </p>
                </div>
                <div className="border rounded-lg p-4">
                  <Badge className="bg-blue-100 text-blue-700 mb-2">Position 2-3</Badge>
                  <h4 className="font-semibold">State Code</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    2-letter state abbreviation (e.g., TX, CA, NY)
                  </p>
                </div>
                <div className="border rounded-lg p-4">
                  <Badge className="bg-purple-100 text-purple-700 mb-2">Position 4-5</Badge>
                  <h4 className="font-semibold">Action + Entity</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    <strong>C</strong> = Change file + Entity code (E, L, I, O, R, M, P, T, F)
                  </p>
                </div>
                <div className="border rounded-lg p-4">
                  <Badge className="bg-amber-100 text-amber-700 mb-2">Position 6-11</Badge>
                  <h4 className="font-semibold">Reporting Period</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    YYYYMM format (e.g., 202501 = January 2025)
                  </p>
                </div>
                <div className="border rounded-lg p-4">
                  <Badge className="bg-pink-100 text-pink-700 mb-2">Position 12-13</Badge>
                  <h4 className="font-semibold">Sequence Number</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    2-digit sequence (01, 02, 03...) for multiple submissions
                  </p>
                </div>
                <div className="border rounded-lg p-4">
                  <Badge className="bg-slate-200 text-slate-700 mb-2">Extension</Badge>
                  <h4 className="font-semibold">File Format</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    <strong>.txt</strong> for data files, <strong>.csv</strong> for reports
                  </p>
                </div>
              </div>

              {/* Entity Code Reference */}
              <div className="border-t pt-6">
                <h3 className="font-semibold mb-4">Entity Codes Reference</h3>
                <div className="grid grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2">
                  {[
                    { code: "E", name: "Eligibility" },
                    { code: "L", name: "Claims LT" },
                    { code: "I", name: "Claims IP" },
                    { code: "O", name: "Claims OT" },
                    { code: "R", name: "Claims RX" },
                    { code: "M", name: "Managed Care" },
                    { code: "P", name: "Provider" },
                    { code: "T", name: "TPL" },
                    { code: "F", name: "Financial" },
                  ].map(entity => (
                    <div key={entity.code} className="text-center p-3 bg-muted rounded-lg">
                      <div className="font-mono font-bold text-lg text-orange-600">{entity.code}</div>
                      <div className="text-xs text-muted-foreground">{entity.name}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Examples */}
              <div className="border-t pt-6">
                <h3 className="font-semibold mb-4">Example File Names</h3>
                <div className="bg-slate-900 text-slate-100 rounded-lg p-4 font-mono text-sm space-y-2">
                  <div className="flex gap-4">
                    <span className="text-emerald-400">P_TX_CE_202501_01.txt</span>
                    <span className="text-slate-400">← Production TX Eligibility Jan 2025</span>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-emerald-400">P_TX_CO_202501_01.txt</span>
                    <span className="text-slate-400">← Production TX Claims OT Jan 2025</span>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-amber-400">T_TX_CE_202501_01.txt</span>
                    <span className="text-slate-400">← Test TX Eligibility Jan 2025</span>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-emerald-400">P_CA_CM_202501_01.txt</span>
                    <span className="text-slate-400">← Production CA Managed Care Jan 2025</span>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-emerald-400">P_NY_CR_202412_02.txt</span>
                    <span className="text-slate-400">← Production NY Claims RX Dec 2024 (2nd)</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Submission ID Format */}
          <Card>
            <CardHeader>
              <CardTitle>Submission ID Format</CardTitle>
              <CardDescription>How TORQE generates submission identifiers</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="bg-muted rounded-lg p-4 flex items-center justify-center gap-2 font-mono text-xl">
                <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded">P</span>
                <span>-</span>
                <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded">TX</span>
                <span>-</span>
                <span className="bg-amber-100 text-amber-700 px-2 py-1 rounded">202501</span>
                <span>-</span>
                <span className="bg-pink-100 text-pink-700 px-2 py-1 rounded">01</span>
              </div>
              <p className="text-sm text-muted-foreground text-center mt-4">
                Format: [Environment]-[State]-[Period]-[Sequence]
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Footer Links */}
      <Card className="bg-muted/50">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Shield className="h-4 w-4" />
              <span>Official T-MSIS documentation and specifications</span>
            </div>
            <div className="flex flex-wrap gap-4">
              <a href="https://www.medicaid.gov/tmsis/dataguide/v4/"
                 target="_blank"
                 rel="noopener noreferrer"
                 className="text-sm text-orange-500 hover:underline flex items-center gap-1">
                CMS Data Guide V4
                <ExternalLink className="h-3 w-3" />
              </a>
              <a href="https://www.medicaid.gov/tmsis/dataguide/v4/data-quality-measures/"
                 target="_blank"
                 rel="noopener noreferrer"
                 className="text-sm text-orange-500 hover:underline flex items-center gap-1">
                DQ Measures Catalog
                <ExternalLink className="h-3 w-3" />
              </a>
              <a href="https://www.medicaid.gov/tmsis/dataguide/v4/validation-rules/"
                 target="_blank"
                 rel="noopener noreferrer"
                 className="text-sm text-orange-500 hover:underline flex items-center gap-1">
                Validation Rules
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
