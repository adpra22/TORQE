// =====================================================
// TORCH API Types
// =====================================================

export interface User {
  id: string;
  email: string;
  full_name: string;
  department: string | null;
  role_id: string;
  role_name: string;
  is_super_user: boolean;
  auth_provider: string;
  is_active: boolean;
  avatar_url: string | null;
  job_title: string | null;
  last_login_at: Date | null;
  created_at: Date;
}

export interface Role {
  id: string;
  name: string;
  description: string | null;
  is_super_user: boolean;
}

export interface FileType {
  id: string;
  code: string;
  entity_code: string;
  name: string;
  full_name: string;
  display_order: number;
}

export interface Ticket {
  id: string;
  ticket_number: string;
  state_code: string;
  reporting_period_from: Date;
  reporting_period_to: Date | null;
  period_display: string;
  environment: string;
  submission_type: string;
  sequence_number: number;
  status: string;
  expected_file_count: number | null;
  actual_file_count: number;
  total_records: number;
  quality_score: number | null;
  total_measures: number;
  passed_measures: number;
  flagged_measures: number;
  failed_measures: number;
  submitted_at: Date | null;
  submitted_by_id: string | null;
  submitted_by_name: string | null;
  submitted_by_email: string | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface File {
  id: string;
  ticket_id: string;
  file_type_id: string;
  file_type_code: string;
  file_type_name: string;
  original_filename: string;
  tmsis_filename: string | null;
  blob_uri: string;
  file_size: number;
  status: string;
  record_count: number | null;
  errors_critical: number;
  errors_high: number;
  errors_medium: number;
  errors_low: number;
  upload_method: string;
  uploaded_at: Date;
}

export interface DQRule {
  id: string;
  rule_id: string;
  category_code: string;
  category_name: string;
  name: string;
  description: string | null;
  file_type_code: string | null;
  oba_category: string | null;
  severity: string;
  threshold_min: number;
  threshold_max: number;
  is_active: boolean;
}

export interface DQMeasureResult {
  id: string;
  rule_id: string;
  rule_code: string;
  rule_name: string;
  numerator: number;
  denominator: number;
  measure_value: number;
  threshold_min: number;
  threshold_max: number;
  status: string;
  errant_count: number;
}

export interface Alert {
  id: string;
  ticket_id: string | null;
  file_id: string | null;
  alert_type: string;
  severity: string;
  title: string;
  message: string | null;
  status: string;
  created_at: Date;
}

export interface NavigationModule {
  module_code: string;
  module_name: string;
  module_route: string;
  module_icon: string;
  module_order: number;
  pages: NavigationPage[];
}

export interface NavigationPage {
  code: string;
  name: string;
  route: string;
  isDefault: boolean;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
}

export interface PagePermissions {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
  tabs: TabPermission[];
  actions: ActionPermission[];
}

export interface TabPermission {
  code: string;
  name: string;
  canView: boolean;
  canEdit: boolean;
}

export interface ActionPermission {
  code: string;
  name: string;
  canExecute: boolean;
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// Auth types
export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  user: User;
  token: string;
  expiresAt: Date;
}

export interface JWTPayload {
  userId: string;
  email: string;
  roleId: string;
  roleName: string;
  isSuperUser: boolean;
}
