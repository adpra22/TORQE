/**
 * API Service for connecting to the TORCH backend
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

// Token storage
let authToken: string | null = localStorage.getItem('torch_token');

export function setAuthToken(token: string | null) {
  authToken = token;
  if (token) {
    localStorage.setItem('torch_token', token);
  } else {
    localStorage.removeItem('torch_token');
  }
}

export function getAuthToken(): string | null {
  return authToken;
}

// Generic fetch wrapper with auth
async function fetchWithAuth(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (authToken) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  // Handle 401 - token expired
  if (response.status === 401) {
    setAuthToken(null);
    window.location.href = '/login';
  }

  return response;
}

// Generic API response handler
async function handleResponse<T>(response: Response): Promise<T> {
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || `HTTP error ${response.status}`);
  }

  return data;
}

// ============================================
// Auth API
// ============================================

export interface LoginResponse {
  success: boolean;
  data: {
    token: string;
    user: {
      id: string;
      email: string;
      full_name: string;
      role_name: string;
      is_super_user: boolean;
    };
  };
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const response = await fetchWithAuth('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  const data = await handleResponse<LoginResponse>(response);

  if (data.success && data.data.token) {
    setAuthToken(data.data.token);
  }

  return data;
}

export async function logout(): Promise<void> {
  await fetchWithAuth('/auth/logout', { method: 'POST' });
  setAuthToken(null);
}

export async function getCurrentUser() {
  const response = await fetchWithAuth('/auth/me');
  return handleResponse(response);
}

export async function getNavigation() {
  const response = await fetchWithAuth('/auth/navigation');
  return handleResponse(response);
}

export async function getPagePermissions(pageCode: string) {
  const response = await fetchWithAuth(`/auth/permissions/${pageCode}`);
  return handleResponse(response);
}

// ============================================
// Submissions API
// ============================================

export interface SubmissionsListParams {
  page?: number;
  pageSize?: number;
  status?: string;
  environment?: string;
  state?: string;
  search?: string;
}

export async function getSubmissions(params: SubmissionsListParams = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) searchParams.set(key, String(value));
  });

  const response = await fetchWithAuth(`/submissions?${searchParams}`);
  return handleResponse(response);
}

export async function getSubmission(id: string) {
  const response = await fetchWithAuth(`/submissions/${id}`);
  return handleResponse(response);
}

export interface CreateSubmissionData {
  state_code: string;
  reporting_period_from: string;
  reporting_period_to?: string | null;
  period_display: string;
  environment?: string;
  submission_type?: string;
  notes?: string;
}

export async function createSubmission(data: CreateSubmissionData) {
  const response = await fetchWithAuth('/submissions', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return handleResponse(response);
}

export interface SubmitFileData {
  file_type_code: string;
  original_filename: string;
  file_size?: number;
  record_count?: number;
  header_content?: string;  // First line of file for header validation
}

export async function submitSubmission(id: string, files?: SubmitFileData[], selectedMonths?: string[]) {
  const response = await fetchWithAuth(`/submissions/${id}/submit`, {
    method: 'PATCH',
    body: JSON.stringify({ files, selectedMonths }),
  });
  return handleResponse(response);
}

export async function getSubmissionFiles(id: string) {
  const response = await fetchWithAuth(`/submissions/${id}/files`);
  return handleResponse(response);
}

export async function deleteSubmissionFile(submissionId: string, fileId: string) {
  const response = await fetchWithAuth(`/submissions/${submissionId}/files/${fileId}`, {
    method: 'DELETE',
  });
  return handleResponse(response);
}

export async function resetSubmissionToDraft(id: string) {
  const response = await fetchWithAuth(`/submissions/${id}/reset-to-draft`, {
    method: 'PATCH',
  });
  return handleResponse(response);
}

export async function getSubmissionMeasures(id: string, params: { status?: string; severity?: string; fileType?: string } = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) searchParams.set(key, value);
  });

  const response = await fetchWithAuth(`/submissions/${id}/measures?${searchParams}`);
  return handleResponse(response);
}

// ============================================
// Validation API
// ============================================

export interface ValidationCheck {
  rule_code: string;
  rule_name: string;
  status: 'passed' | 'failed' | 'warning';
  expected: string;
  actual: string;
  message: string;
}

export interface FileValidationResult {
  file_id: string;
  file_type_code: string;
  file_type_name: string;
  original_filename: string;
  record_count: number;
  file_status: string;
  primary: {
    status: string;
    checks_total: number;
    checks_passed: number;
    checks_failed: number;
    checks_warning: number;
    checks: ValidationCheck[];
  };
  secondary: {
    status: string;
    checks_total: number;
    checks_passed: number;
    checks_failed: number;
    checks_warning: number;
    checks: ValidationCheck[];
  };
}

export interface ValidationStatusResponse {
  ticket_id: string;
  ticket_number: string;
  status: 'pending' | 'running' | 'passed' | 'failed' | 'warning';
  current_stage: string;
  validation_started_at: string | null;
  validation_completed_at: string | null;
  completeness: {
    status: 'passed' | 'failed';
    expected_count: number;
    actual_count: number;
    missing_files: string[];
    message: string;
  };
  file_validations: FileValidationResult[];
  summary: {
    total_checks: number;
    passed: number;
    failed: number;
    warnings: number;
  };
}

export async function triggerValidation(id: string) {
  const response = await fetchWithAuth(`/submissions/${id}/validate`, {
    method: 'POST',
  });
  return handleResponse(response);
}

export async function getValidationStatus(id: string) {
  const response = await fetchWithAuth(`/submissions/${id}/validation-status`);
  return handleResponse<{ success: boolean; data: ValidationStatusResponse }>(response);
}

export async function getValidationStages(id: string) {
  const response = await fetchWithAuth(`/submissions/${id}/validation-stages`);
  return handleResponse(response);
}

// ============================================
// Rules API
// ============================================

export interface RulesListParams {
  page?: number;
  pageSize?: number;
  severity?: string;
  fileType?: string;
  category?: string;
  search?: string;
}

export async function getRules(params: RulesListParams = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) searchParams.set(key, String(value));
  });

  const response = await fetchWithAuth(`/rules?${searchParams}`);
  return handleResponse(response);
}

export async function getRule(id: string) {
  const response = await fetchWithAuth(`/rules/${id}`);
  return handleResponse(response);
}

export async function getFileTypes() {
  const response = await fetchWithAuth('/rules/meta/file-types');
  return handleResponse(response);
}

export async function getCategories() {
  const response = await fetchWithAuth('/rules/meta/categories');
  return handleResponse(response);
}

export async function updateRule(id: string, data: { threshold_min?: number; threshold_max?: number; is_active?: boolean }) {
  const response = await fetchWithAuth(`/rules/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  return handleResponse(response);
}

// ============================================
// Users API
// ============================================

export interface UsersListParams {
  page?: number;
  pageSize?: number;
  role?: string;
  status?: string;
  search?: string;
}

export async function getUsers(params: UsersListParams = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) searchParams.set(key, String(value));
  });

  const response = await fetchWithAuth(`/users?${searchParams}`);
  return handleResponse(response);
}

export async function getUser(id: string) {
  const response = await fetchWithAuth(`/users/${id}`);
  return handleResponse(response);
}

export async function getRoles() {
  const response = await fetchWithAuth('/users/meta/roles');
  return handleResponse(response);
}

export async function updateUser(id: string, data: { role_id?: string; is_active?: boolean }) {
  const response = await fetchWithAuth(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  return handleResponse(response);
}

export async function deleteUser(id: string) {
  const response = await fetchWithAuth(`/users/${id}`, {
    method: 'DELETE',
  });
  return handleResponse(response);
}

// ============================================
// Analytics API
// ============================================

export async function getDashboardStats(params: { environment?: string; search?: string } = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') searchParams.set(key, String(value));
  });

  const queryString = searchParams.toString();
  const response = await fetchWithAuth(`/analytics/dashboard${queryString ? `?${queryString}` : ''}`);
  return handleResponse(response);
}

export async function getQualityTrends(params: { stateCode?: string; months?: number; environment?: string; search?: string } = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') searchParams.set(key, String(value));
  });

  const response = await fetchWithAuth(`/analytics/quality-trends?${searchParams}`);
  return handleResponse(response);
}

export async function getRulePerformance(params: { fileType?: string; severity?: string } = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) searchParams.set(key, value);
  });

  const response = await fetchWithAuth(`/analytics/rule-performance?${searchParams}`);
  return handleResponse(response);
}

export async function getStateComparison() {
  const response = await fetchWithAuth('/analytics/state-comparison');
  return handleResponse(response);
}

export async function getFileTypeStats() {
  const response = await fetchWithAuth('/analytics/file-type-stats');
  return handleResponse(response);
}

export async function getRecentActivity(limit?: number) {
  const searchParams = limit ? `?limit=${limit}` : '';
  const response = await fetchWithAuth(`/analytics/recent-activity${searchParams}`);
  return handleResponse(response);
}

export interface CompareMeasuresParams {
  submission1: string;
  submission2: string;
  segment?: string;
  obaCategory?: string;
  severity?: string;
}

export interface MeasureComparison {
  ruleId: string;
  ruleName: string;
  segment: string;
  obaCategory: string;
  severity: string;
  sub1Status: string | null;
  sub1ErrorCount: number;
  sub1MeasureValue: number;
  sub2Status: string | null;
  sub2ErrorCount: number;
  sub2MeasureValue: number;
  trend: 'improved' | 'worsened' | 'unchanged' | 'new' | 'resolved';
}

export interface CompareMeasuresResponse {
  measures: MeasureComparison[];
  summary: {
    total: number;
    improved: number;
    worsened: number;
    unchanged: number;
    new: number;
    resolved: number;
  };
}

export async function compareMeasures(params: CompareMeasuresParams) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') searchParams.set(key, String(value));
  });

  const response = await fetchWithAuth(`/analytics/compare-measures?${searchParams}`);
  return handleResponse(response);
}

// ============================================
// Health Check
// ============================================

export async function checkHealth() {
  const response = await fetch(`${API_BASE_URL}/health`);
  return response.json();
}

// ============================================
// Errant Records API (Drill-down)
// ============================================

export interface ErrantRecord {
  id: string;
  line_number: number;
  segment_type: string;
  msis_id: string | null;
  claim_id: string | null;
  provider_id: string | null;
  service_date: string | null;
  error_code: string;
  failed_field: string;
  failed_value: string;
  expected_value: string | null;
  severity: string;
  context_fields: Record<string, any> | null;
  created_at: string;
}

export interface ErrantRecordsParams {
  page?: number;
  pageSize?: number;
  severity?: string;
  errorCode?: string;
  failedField?: string;
  search?: string;
}

export interface ErrantRecordsResponse {
  measure: {
    id: string;
    rule_name: string;
    errant_count: number;
  };
  records: ErrantRecord[];
  pagination: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
  filterOptions: {
    errorCodes: string[];
    failedFields: string[];
    severities: string[];
  };
}

export async function getErrantRecords(
  submissionId: string,
  measureId: string,
  params: ErrantRecordsParams = {}
) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') searchParams.set(key, String(value));
  });

  const queryString = searchParams.toString();
  const response = await fetchWithAuth(
    `/submissions/${submissionId}/measures/${measureId}/errant-records${queryString ? `?${queryString}` : ''}`
  );
  return handleResponse<{ success: boolean; data: ErrantRecordsResponse }>(response);
}
