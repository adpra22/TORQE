import { useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Settings,
  Shield,
  Bell,
  Users,
  FileText,
  Search,
  Plus,
  MoreHorizontal,
  Edit,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  History,
  Mail,
  Smartphone,
  Slack,
  UserPlus,
  Key,
  RefreshCw,
  Download,
  Upload,
  Filter,
  Eye,
  Save,
  ArrowUpDown
} from "lucide-react";
import {
  mockDQRules,
  mockUsers,
  TMSIS_FILE_TYPES,
  type DQRule,
  type User,
  type Severity
} from "@/lib/mockData";
import { format, formatDistanceToNow, subMinutes, subHours, subDays } from "date-fns";
import { useToast } from "@/hooks/use-toast";

// Mock audit log data
const mockAuditLog = [
  {
    id: 1,
    action: "Rule Updated",
    target: "ELG-001-1",
    user: "Sarah Johnson",
    timestamp: subMinutes(new Date(), 15),
    details: "Changed threshold max from 5% to 7%",
    type: "rule"
  },
  {
    id: 2,
    action: "User Added",
    target: "emily.davis@state.gov",
    user: "Sarah Johnson",
    timestamp: subHours(new Date(), 2),
    details: "Added new user with Submitter role",
    type: "user"
  },
  {
    id: 3,
    action: "Notification Sent",
    target: "SUB-2025-002",
    user: "System",
    timestamp: subHours(new Date(), 4),
    details: "Critical threshold breach alert sent to 3 recipients",
    type: "notification"
  },
  {
    id: 4,
    action: "Rule Disabled",
    target: "CRX-LEGACY-001",
    user: "Mike Chen",
    timestamp: subDays(new Date(), 1),
    details: "Deprecated legacy NDC format check",
    type: "rule"
  },
  {
    id: 5,
    action: "Threshold Updated",
    target: "COT-720-1",
    user: "Sarah Johnson",
    timestamp: subDays(new Date(), 2),
    details: "Increased threshold to 10% per CMS guidance",
    type: "threshold"
  },
];

// Mock notification settings
const mockNotificationSettings = {
  email: {
    enabled: true,
    recipients: ["sarah.johnson@state.gov", "mike.chen@state.gov"],
    onCritical: true,
    onHigh: true,
    onCompleted: true,
    onFailed: true,
  },
  slack: {
    enabled: false,
    webhook: "",
    channel: "#tmsis-alerts",
  },
  sms: {
    enabled: false,
    numbers: [],
  },
};

export default function Admin() {
  const { toast } = useToast();
  const [rules, setRules] = useState<DQRule[]>(mockDQRules);
  const [users, setUsers] = useState<User[]>(mockUsers);
  const [searchQuery, setSearchQuery] = useState("");
  const [fileFilter, setFileFilter] = useState("All");
  const [severityFilter, setSeverityFilter] = useState<Severity | "All">("All");
  const [activeFilter, setActiveFilter] = useState<"All" | "Active" | "Inactive">("All");
  const [selectedRule, setSelectedRule] = useState<DQRule | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  // Filter rules
  const filteredRules = rules.filter(rule => {
    const matchesSearch = searchQuery === "" ||
      rule.ruleId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      rule.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFile = fileFilter === "All" || rule.fileType === fileFilter;
    const matchesSeverity = severityFilter === "All" || rule.severity === severityFilter;
    const matchesActive = activeFilter === "All" ||
      (activeFilter === "Active" && rule.isActive) ||
      (activeFilter === "Inactive" && !rule.isActive);
    return matchesSearch && matchesFile && matchesSeverity && matchesActive;
  });

  const toggleRuleActive = (ruleId: string) => {
    setRules(prev =>
      prev.map(r =>
        r.id === ruleId ? { ...r, isActive: !r.isActive } : r
      )
    );
    toast({
      title: "Rule Updated",
      description: "Rule status has been changed.",
    });
  };

  const getSeverityClass = (severity: Severity) => {
    switch (severity) {
      case "Critical": return "bg-red-50 text-red-700 border-red-200";
      case "High": return "bg-orange-50 text-orange-700 border-orange-200";
      case "Medium": return "bg-amber-50 text-amber-700 border-amber-200";
      case "Low": return "bg-blue-50 text-blue-700 border-blue-200";
    }
  };

  const getRoleClass = (role: string) => {
    switch (role) {
      case "Admin": return "bg-purple-50 text-purple-700 border-purple-200";
      case "Analyst": return "bg-blue-50 text-blue-700 border-blue-200";
      case "Submitter": return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Viewer": return "bg-gray-50 text-gray-700 border-gray-200";
      default: return "";
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Administration</h1>
          <p className="text-muted-foreground mt-1">Manage rules, thresholds, notifications, and users.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2">
            <Download className="h-4 w-4" /> Export Config
          </Button>
          <Button variant="outline" className="gap-2">
            <Upload className="h-4 w-4" /> Import Config
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="rules" className="space-y-6">
        <TabsList className="bg-muted/50 p-1">
          <TabsTrigger value="rules" className="gap-2">
            <FileText className="h-4 w-4" /> DQ Rules
          </TabsTrigger>
          <TabsTrigger value="thresholds" className="gap-2">
            <Settings className="h-4 w-4" /> Thresholds
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-2">
            <Bell className="h-4 w-4" /> Notifications
          </TabsTrigger>
          <TabsTrigger value="users" className="gap-2">
            <Users className="h-4 w-4" /> Users & Roles
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-2">
            <History className="h-4 w-4" /> Audit Log
          </TabsTrigger>
        </TabsList>

        {/* DQ RULES TAB */}
        <TabsContent value="rules" className="space-y-4">
          {/* Stats */}
          <div className="grid grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-3xl font-bold">{rules.length}</div>
                <div className="text-xs text-muted-foreground">Total Rules</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-3xl font-bold text-emerald-600">
                  {rules.filter(r => r.isActive).length}
                </div>
                <div className="text-xs text-muted-foreground">Active</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-3xl font-bold text-muted-foreground">
                  {rules.filter(r => !r.isActive).length}
                </div>
                <div className="text-xs text-muted-foreground">Inactive</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-3xl font-bold text-red-600">
                  {rules.filter(r => r.severity === "Critical").length}
                </div>
                <div className="text-xs text-muted-foreground">Critical</div>
              </CardContent>
            </Card>
          </div>

          {/* Filters */}
          <Card>
            <CardContent className="p-4">
              <div className="flex gap-4 items-center">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search rules..."
                    className="pl-9"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <Select value={fileFilter} onValueChange={setFileFilter}>
                  <SelectTrigger className="w-[120px]">
                    <SelectValue placeholder="File Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Files</SelectItem>
                    {TMSIS_FILE_TYPES.map(f => (
                      <SelectItem key={f.code} value={f.code}>{f.code}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={severityFilter} onValueChange={(v) => setSeverityFilter(v as Severity | "All")}>
                  <SelectTrigger className="w-[130px]">
                    <SelectValue placeholder="Severity" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Severities</SelectItem>
                    <SelectItem value="Critical">Critical</SelectItem>
                    <SelectItem value="High">High</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="Low">Low</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={activeFilter} onValueChange={(v) => setActiveFilter(v as "All" | "Active" | "Inactive")}>
                  <SelectTrigger className="w-[120px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Status</SelectItem>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Rules Table */}
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[50px]">Active</TableHead>
                  <TableHead className="w-[120px]">Rule ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>File</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead className="text-right">Threshold</TableHead>
                  <TableHead className="w-[80px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRules.map(rule => (
                  <TableRow key={rule.id} className={!rule.isActive ? "opacity-60" : ""}>
                    <TableCell>
                      <Switch
                        checked={rule.isActive}
                        onCheckedChange={() => toggleRuleActive(rule.id)}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-sm font-medium">{rule.ruleId}</TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium">{rule.name}</div>
                        <div className="text-xs text-muted-foreground truncate max-w-[300px]">
                          {rule.description}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{rule.fileType}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{rule.category}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={getSeverityClass(rule.severity)}>
                        {rule.severity}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">
                      {rule.thresholdMin}% - {rule.thresholdMax}%
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => {
                            setSelectedRule(rule);
                            setEditDialogOpen(true);
                          }}>
                            <Edit className="mr-2 h-4 w-4" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Eye className="mr-2 h-4 w-4" /> View Details
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive">
                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <CardFooter className="border-t p-4">
              <div className="text-sm text-muted-foreground">
                Showing {filteredRules.length} of {rules.length} rules
              </div>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* THRESHOLDS TAB */}
        <TabsContent value="thresholds" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Threshold Configuration</CardTitle>
              <CardDescription>
                Configure acceptable ranges for data quality measures. Values outside these ranges will be flagged or failed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 gap-6">
                {/* Global Settings */}
                <div className="space-y-4">
                  <h3 className="font-medium">Global Defaults</h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <div className="font-medium text-sm">Critical Measures</div>
                        <div className="text-xs text-muted-foreground">Default max threshold</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input type="number" className="w-20 text-center" defaultValue={5} />
                        <span className="text-sm text-muted-foreground">%</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <div className="font-medium text-sm">High Severity</div>
                        <div className="text-xs text-muted-foreground">Default max threshold</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input type="number" className="w-20 text-center" defaultValue={10} />
                        <span className="text-sm text-muted-foreground">%</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <div className="font-medium text-sm">Medium Severity</div>
                        <div className="text-xs text-muted-foreground">Default max threshold</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input type="number" className="w-20 text-center" defaultValue={15} />
                        <span className="text-sm text-muted-foreground">%</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <div className="font-medium text-sm">Low Severity</div>
                        <div className="text-xs text-muted-foreground">Default max threshold</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input type="number" className="w-20 text-center" defaultValue={25} />
                        <span className="text-sm text-muted-foreground">%</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* CMS Updates */}
                <div className="space-y-4">
                  <h3 className="font-medium">CMS Threshold Updates</h3>
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-start gap-3">
                      <RefreshCw className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-medium text-blue-800">Last Synced</div>
                        <div className="text-sm text-blue-700 mt-1">
                          CMS thresholds updated on January 15, 2025
                        </div>
                        <div className="text-xs text-blue-600 mt-2">
                          12 measures with updated thresholds
                        </div>
                        <Button size="sm" variant="outline" className="mt-3 gap-2">
                          <RefreshCw className="h-3 w-3" /> Check for Updates
                        </Button>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg">
                    <h4 className="font-medium text-sm mb-3">Recent Threshold Changes</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">COT-720-1</span>
                        <span>5% to 10%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">ELG-001-1</span>
                        <span>3% to 5%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">PRV-501-1</span>
                        <span>3% to 5%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
            <CardFooter className="border-t flex justify-end gap-2">
              <Button variant="outline">Reset to Defaults</Button>
              <Button className="gap-2">
                <Save className="h-4 w-4" /> Save Changes
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* NOTIFICATIONS TAB */}
        <TabsContent value="notifications" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Email Notifications */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="h-5 w-5" />
                    <CardTitle className="text-lg">Email Notifications</CardTitle>
                  </div>
                  <Switch checked={mockNotificationSettings.email.enabled} />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Recipients</Label>
                  <div className="flex flex-wrap gap-2">
                    {mockNotificationSettings.email.recipients.map(email => (
                      <Badge key={email} variant="secondary" className="gap-1">
                        {email}
                        <XCircle className="h-3 w-3 cursor-pointer" />
                      </Badge>
                    ))}
                  </div>
                  <Input placeholder="Add email address..." />
                </div>
                <div className="space-y-3">
                  <Label>Trigger Events</Label>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Critical threshold breach</span>
                      <Switch checked={mockNotificationSettings.email.onCritical} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">High severity issues</span>
                      <Switch checked={mockNotificationSettings.email.onHigh} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Submission completed</span>
                      <Switch checked={mockNotificationSettings.email.onCompleted} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Submission failed</span>
                      <Switch checked={mockNotificationSettings.email.onFailed} />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Slack Integration */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Slack className="h-5 w-5" />
                    <CardTitle className="text-lg">Slack Integration</CardTitle>
                  </div>
                  <Switch checked={mockNotificationSettings.slack.enabled} />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Webhook URL</Label>
                  <Input
                    type="password"
                    placeholder="https://hooks.slack.com/services/..."
                    value={mockNotificationSettings.slack.webhook}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Channel</Label>
                  <Input
                    placeholder="#tmsis-alerts"
                    defaultValue={mockNotificationSettings.slack.channel}
                  />
                </div>
                <Button variant="outline" className="w-full">Test Connection</Button>
              </CardContent>
            </Card>

            {/* SMS Alerts */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-5 w-5" />
                    <CardTitle className="text-lg">SMS Alerts</CardTitle>
                  </div>
                  <Switch checked={mockNotificationSettings.sms.enabled} />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
                    <div className="text-sm text-amber-800">
                      SMS alerts are reserved for critical threshold breaches only.
                      Standard carrier rates may apply.
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Phone Numbers</Label>
                  <Input placeholder="+1 (555) 123-4567" />
                </div>
              </CardContent>
            </Card>

            {/* Alert Schedule */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Alert Schedule</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Quiet Hours</Label>
                  <div className="flex items-center gap-2">
                    <Input type="time" className="w-32" defaultValue="22:00" />
                    <span>to</span>
                    <Input type="time" className="w-32" defaultValue="07:00" />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Non-critical alerts will be queued during quiet hours
                  </p>
                </div>
                <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div>
                    <div className="font-medium text-sm">Override for Critical</div>
                    <div className="text-xs text-muted-foreground">
                      Send critical alerts even during quiet hours
                    </div>
                  </div>
                  <Switch defaultChecked />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* USERS TAB */}
        <TabsContent value="users" className="space-y-6">
          <div className="flex justify-between items-center">
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search users..." className="pl-9" />
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <UserPlus className="h-4 w-4" /> Add User
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add New User</DialogTitle>
                  <DialogDescription>
                    Invite a new user to the T-MSIS Data Quality system.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>Email Address</Label>
                    <Input placeholder="user@state.gov" />
                  </div>
                  <div className="space-y-2">
                    <Label>Full Name</Label>
                    <Input placeholder="John Smith" />
                  </div>
                  <div className="space-y-2">
                    <Label>Role</Label>
                    <Select>
                      <SelectTrigger>
                        <SelectValue placeholder="Select role..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Admin">Admin</SelectItem>
                        <SelectItem value="Analyst">Analyst</SelectItem>
                        <SelectItem value="Submitter">Submitter</SelectItem>
                        <SelectItem value="Viewer">Viewer</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Department</Label>
                    <Input placeholder="Medicaid Data Services" />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline">Cancel</Button>
                  <Button>Send Invitation</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Last Active</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[80px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map(user => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-sm font-medium">
                          {user.name.split(" ").map(n => n[0]).join("")}
                        </div>
                        <div>
                          <div className="font-medium">{user.name}</div>
                          <div className="text-xs text-muted-foreground">{user.email}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={getRoleClass(user.role)}>
                        {user.role}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{user.department}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDistanceToNow(user.lastActive, { addSuffix: true })}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                        Active
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem>
                            <Edit className="mr-2 h-4 w-4" /> Edit User
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Key className="mr-2 h-4 w-4" /> Reset Password
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive">
                            <XCircle className="mr-2 h-4 w-4" /> Deactivate
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Role Permissions */}
          <Card>
            <CardHeader>
              <CardTitle>Role Permissions</CardTitle>
              <CardDescription>Access levels for each user role.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Permission</TableHead>
                    <TableHead className="text-center">Admin</TableHead>
                    <TableHead className="text-center">Analyst</TableHead>
                    <TableHead className="text-center">Submitter</TableHead>
                    <TableHead className="text-center">Viewer</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[
                    { name: "View Dashboard", admin: true, analyst: true, submitter: true, viewer: true },
                    { name: "Create Submissions", admin: true, analyst: true, submitter: true, viewer: false },
                    { name: "View All Submissions", admin: true, analyst: true, submitter: false, viewer: true },
                    { name: "View Analytics", admin: true, analyst: true, submitter: true, viewer: true },
                    { name: "Manage Rules", admin: true, analyst: true, submitter: false, viewer: false },
                    { name: "Configure Thresholds", admin: true, analyst: false, submitter: false, viewer: false },
                    { name: "Manage Users", admin: true, analyst: false, submitter: false, viewer: false },
                    { name: "View Audit Log", admin: true, analyst: true, submitter: false, viewer: false },
                  ].map(perm => (
                    <TableRow key={perm.name}>
                      <TableCell className="font-medium">{perm.name}</TableCell>
                      <TableCell className="text-center">
                        {perm.admin ? <CheckCircle2 className="h-4 w-4 text-emerald-500 mx-auto" /> : <XCircle className="h-4 w-4 text-muted-foreground mx-auto" />}
                      </TableCell>
                      <TableCell className="text-center">
                        {perm.analyst ? <CheckCircle2 className="h-4 w-4 text-emerald-500 mx-auto" /> : <XCircle className="h-4 w-4 text-muted-foreground mx-auto" />}
                      </TableCell>
                      <TableCell className="text-center">
                        {perm.submitter ? <CheckCircle2 className="h-4 w-4 text-emerald-500 mx-auto" /> : <XCircle className="h-4 w-4 text-muted-foreground mx-auto" />}
                      </TableCell>
                      <TableCell className="text-center">
                        {perm.viewer ? <CheckCircle2 className="h-4 w-4 text-emerald-500 mx-auto" /> : <XCircle className="h-4 w-4 text-muted-foreground mx-auto" />}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* AUDIT LOG TAB */}
        <TabsContent value="audit" className="space-y-4">
          <div className="flex gap-4 items-center">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search audit log..." className="pl-9" />
            </div>
            <Select defaultValue="all">
              <SelectTrigger className="w-[150px]">
                <Filter className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Filter by type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Events</SelectItem>
                <SelectItem value="rule">Rule Changes</SelectItem>
                <SelectItem value="user">User Changes</SelectItem>
                <SelectItem value="threshold">Threshold Changes</SelectItem>
                <SelectItem value="notification">Notifications</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" className="gap-2">
              <Download className="h-4 w-4" /> Export
            </Button>
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mockAuditLog.map(log => (
                  <TableRow key={log.id}>
                    <TableCell className="text-sm">
                      <div>{format(log.timestamp, "MMM d, yyyy")}</div>
                      <div className="text-xs text-muted-foreground">
                        {format(log.timestamp, "HH:mm:ss")}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={
                        log.type === "rule" ? "bg-blue-50 text-blue-700 border-blue-200" :
                        log.type === "user" ? "bg-purple-50 text-purple-700 border-purple-200" :
                        log.type === "threshold" ? "bg-amber-50 text-amber-700 border-amber-200" :
                        "bg-emerald-50 text-emerald-700 border-emerald-200"
                      }>
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{log.target}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-full bg-secondary flex items-center justify-center text-xs">
                          {log.user.split(" ").map(n => n[0]).join("")}
                        </div>
                        <span className="text-sm">{log.user}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-[300px] truncate">
                      {log.details}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <CardFooter className="border-t p-4 flex justify-between items-center">
              <div className="text-sm text-muted-foreground">
                Showing {mockAuditLog.length} events
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled>Previous</Button>
                <Button variant="outline" size="sm">Next</Button>
              </div>
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Rule Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Rule</DialogTitle>
            <DialogDescription>
              Modify the configuration for {selectedRule?.ruleId}
            </DialogDescription>
          </DialogHeader>
          {selectedRule && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Rule Name</Label>
                <Input defaultValue={selectedRule.name} />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea defaultValue={selectedRule.description} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Severity</Label>
                  <Select defaultValue={selectedRule.severity}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Critical">Critical</SelectItem>
                      <SelectItem value="High">High</SelectItem>
                      <SelectItem value="Medium">Medium</SelectItem>
                      <SelectItem value="Low">Low</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Input defaultValue={selectedRule.category} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Min Threshold (%)</Label>
                  <Input type="number" defaultValue={selectedRule.thresholdMin} />
                </div>
                <div className="space-y-2">
                  <Label>Max Threshold (%)</Label>
                  <Input type="number" defaultValue={selectedRule.thresholdMax} />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>Cancel</Button>
            <Button onClick={() => {
              setEditDialogOpen(false);
              toast({ title: "Rule Updated", description: "Changes have been saved." });
            }}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
