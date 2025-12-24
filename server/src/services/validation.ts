/**
 * File Validation Service
 * Implements pre-DQ validation pipeline for T-MSIS file submissions
 */

import { query, queryOne } from '../db/client.js';

// T-MSIS File Type Entity Codes
const FILE_TYPE_ENTITIES: Record<string, string> = {
  'ELG': 'E',
  'CLT': 'L',
  'CIP': 'I',
  'COT': 'O',
  'CRX': 'R',
  'MCR': 'M',
  'PRV': 'P',
  'TPL': 'T',
  'FTX': 'F',
};

const ENTITY_TO_FILE_TYPE: Record<string, string> = Object.fromEntries(
  Object.entries(FILE_TYPE_ENTITIES).map(([k, v]) => [v, k])
);

// All required file types for full submission
const ALL_FILE_TYPES = ['ELG', 'CLT', 'CIP', 'COT', 'CRX', 'MCR', 'PRV', 'TPL', 'FTX'];

// State FIPS codes mapping (numeric to 2-letter)
const STATE_FIPS_CODES: Record<string, string> = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA',
  '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL',
  '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN',
  '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME',
  '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS',
  '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH',
  '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND',
  '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI',
  '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
  '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI',
  '56': 'WY', '72': 'PR', '78': 'VI'
};

// Reverse mapping: 2-letter state to FIPS code (used for creating header content)
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _STATE_TO_FIPS: Record<string, string> = Object.fromEntries(
  Object.entries(STATE_FIPS_CODES).map(([fips, state]) => [state, fips])
);

// File type to header FILE_NAME mapping (for header content validation)
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _FILE_TYPE_TO_HEADER_NAME: Record<string, string> = {
  'ELG': 'ELIGIBILITY',
  'CLT': 'LONGTERM',
  'CIP': 'INPATIENT',
  'COT': 'OUTPATIENT',
  'CRX': 'PHARMACY',
  'MCR': 'MANAGEDCARE',
  'PRV': 'PROVIDER',
  'TPL': 'TPL',
  'FTX': 'FINANCIAL'
};

// File types that have FILE-SUBMISSION-METHOD field in header (ELG272, MCR113, PRV139, TPL095)
// Claims files (CLT, CIP, COT, CRX) and Financials (FTX) do NOT have this field
const FILE_TYPES_WITH_SUBMISSION_METHOD = ['ELG', 'MCR', 'PRV', 'TPL'];

// Claims file types (CLT, CIP, COT, CRX) - different header structure
const CLAIMS_FILE_TYPES = ['CLT', 'CIP', 'COT', 'CRX'];

// Financial file type
const FINANCIAL_FILE_TYPES = ['FTX'];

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
  original_filename: string;
  status: 'passed' | 'failed' | 'warning';
  primary_checks: ValidationCheck[];
  secondary_checks: ValidationCheck[];
}

export interface ValidationPipelineResult {
  ticket_id: string;
  status: 'passed' | 'failed' | 'warning' | 'pending';
  current_stage: string;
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

/**
 * Parse T-MSIS filename to extract components
 * Expected format: {Env}_{State}_C{Entity}_{YYYYMM}_{Seq}.txt
 * Example: P_NC_CE_202601_01.txt
 */
export function parseFilename(filename: string): {
  valid: boolean;
  environment?: string;
  state?: string;
  action?: string;
  entity?: string;
  period?: string;
  sequence?: string;
  extension?: string;
  error?: string;
} {
  // Remove path if present
  const basename = filename.split('/').pop()?.split('\\').pop() || filename;

  // Pattern: {Env}_{State}_C{Entity}_{YYYYMM}_{Seq}.{ext}
  const pattern = /^([PT])_([A-Z]{2})_([CRU])([ELIORMPTF])_(\d{6})_(\d{2})\.(\w+)$/i;
  const match = basename.match(pattern);

  if (!match) {
    return {
      valid: false,
      error: `Filename does not match expected pattern: {Env}_{State}_C{Entity}_{YYYYMM}_{Seq}.txt`
    };
  }

  return {
    valid: true,
    environment: match[1].toUpperCase(),
    state: match[2].toUpperCase(),
    action: match[3].toUpperCase(),
    entity: match[4].toUpperCase(),
    period: match[5],
    sequence: match[6],
    extension: match[7].toLowerCase(),
  };
}

/**
 * T-MSIS Header Record structure
 * Parsed from the first line of T-MSIS files (e.g., ELG00001, CLT00001, etc.)
 *
 * Note: FILE-SUBMISSION-METHOD (field 13) is only present in:
 * - ELG (Eligibility) - DE ELG272
 * - MCR (Managed Care) - DE MCR113
 * - PRV (Provider) - DE PRV139
 * - TPL (Third Party Liability) - DE TPL095
 *
 * Claims files (CLT, CIP, COT, CRX) and Financials (FTX) do NOT have this field.
 */
export interface TMSISHeader {
  valid: boolean;
  record_id?: string;           // Field 0: e.g., "ELG00001"
  file_type_code?: string;      // Derived from record_id: e.g., "ELG"
  data_dict_version?: string;   // Field 1: e.g., "V4.0.0"
  submission_type?: string;     // Field 2: C=Create, R=Replace, U=Update
  file_encoding?: string;       // Field 3: e.g., "PSV" (Pipe-Separated Values)
  mapping_version?: string;     // Field 4: e.g., "V4.0.0"
  file_name?: string;           // Field 5: e.g., "ELIGIBILITY", "LONGTERM"
  submitting_state?: string;    // Field 6: Numeric FIPS code, e.g., "37.0" (NC)
  state_code?: string;          // Derived: 2-letter state code, e.g., "NC"
  date_created?: string;        // Field 7: e.g., "20240515.0"
  start_period?: string;        // Field 8: e.g., "2024-04-01"
  end_period?: string;          // Field 9: e.g., "2024-04-30"
  file_status?: string;         // Field 10: P=Production, T=Test
  ssn_indicator?: string;       // Field 11
  tot_rec_cnt?: number;         // Field 12: Total record count
  file_submission_method?: string; // Field 13 - ONLY for ELG, MCR, PRV, TPL (not claims/financials)
  sequence_number?: number;     // Field 14
  error?: string;
}

/**
 * Parse T-MSIS header record (pipe-delimited)
 * Actual format: {RECORD_ID}|{VERSION}|{ACTION}|{ENCODING}|{MAPPING_VER}|{FILE_NAME}|{STATE}|{DATE}|{START}|{END}|{STATUS}|{SSN}|{COUNT}|{METHOD}|{SEQ}
 * Example: ELG00001|V4.0.0|C|PSV|V4.0.0|ELIGIBILITY|37.0|20240515.0|2024-04-01|2024-04-30|P|1.0|98001.0|1.0|1.0
 */
export function parseHeader(headerLine: string): TMSISHeader {
  if (!headerLine || headerLine.trim() === '') {
    return {
      valid: false,
      error: 'Header line is empty'
    };
  }

  const fields = headerLine.split('|');

  if (fields.length < 15) {
    return {
      valid: false,
      error: `Header has ${fields.length} fields, expected at least 15 pipe-delimited fields`
    };
  }

  const recordId = fields[0]?.trim() || '';

  // Validate record ID format (e.g., ELG00001, CLT00001, etc.)
  // Format: {3-letter file type code}00001
  const recordIdPattern = /^([A-Z]{3})00001$/i;
  const recordIdMatch = recordId.match(recordIdPattern);

  if (!recordIdMatch) {
    return {
      valid: false,
      error: `Invalid header record ID: '${recordId}'. Expected format: {FILE_TYPE}00001 (e.g., ELG00001)`
    };
  }

  const fileTypeCode = recordIdMatch[1].toUpperCase();

  // Parse state FIPS code (remove decimal, e.g., "37.0" -> "37")
  const stateRaw = fields[6]?.trim() || '';
  const stateFips = stateRaw.replace(/\.0$/, '').padStart(2, '0');
  const stateCode = STATE_FIPS_CODES[stateFips] || '';

  // Parse total record count (remove decimal, e.g., "98001.0" -> 98001)
  const countRaw = fields[12]?.trim() || '0';
  const totRecCnt = parseInt(countRaw.replace(/\.0$/, ''), 10) || 0;

  // Determine if this file type has FILE-SUBMISSION-METHOD field
  // ELG, MCR, PRV, TPL have FILE-SUBMISSION-METHOD at field[13], SEQUENCE-NUMBER at field[14]
  // CLT, CIP, COT, CRX, FTX do NOT have FILE-SUBMISSION-METHOD - SEQUENCE-NUMBER is at field[13]
  const hasSubmissionMethod = FILE_TYPES_WITH_SUBMISSION_METHOD.includes(fileTypeCode);

  let fileSubmissionMethod: string | undefined;
  let sequenceNumber: number;

  if (hasSubmissionMethod) {
    // Files with submission method: field[13] = method, field[14] = sequence
    fileSubmissionMethod = fields[13]?.trim();
    const seqRaw = fields[14]?.trim() || '1';
    sequenceNumber = parseInt(seqRaw.replace(/\.0$/, ''), 10) || 1;
  } else {
    // Claims/Financials (CLT, CIP, COT, CRX, FTX): field[13] = SEQUENCE-NUMBER
    fileSubmissionMethod = undefined;
    const seqRaw = fields[13]?.trim() || '1';
    sequenceNumber = parseInt(seqRaw.replace(/\.0$/, ''), 10) || 1;
  }

  return {
    valid: true,
    record_id: recordId,
    file_type_code: fileTypeCode,
    data_dict_version: fields[1]?.trim(),
    submission_type: fields[2]?.trim().toUpperCase(),
    file_encoding: fields[3]?.trim(),
    mapping_version: fields[4]?.trim(),
    file_name: fields[5]?.trim().toUpperCase(),
    submitting_state: stateFips,
    state_code: stateCode,
    date_created: fields[7]?.trim().replace(/\.0$/, ''),
    start_period: fields[8]?.trim(),
    end_period: fields[9]?.trim(),
    file_status: fields[10]?.trim().toUpperCase(),
    ssn_indicator: fields[11]?.trim(),
    tot_rec_cnt: totRecCnt,
    file_submission_method: fileSubmissionMethod,
    sequence_number: sequenceNumber
  };
}

/**
 * Validate file completeness for a submission
 * @param selectedMonths - Optional array of selected months for multi-month submissions
 */
export async function validateFileCompleteness(
  ticketId: string,
  selectedMonths?: string[]
): Promise<ValidationPipelineResult['completeness']> {
  // Get ticket details
  const ticket = await queryOne<{
    submission_type: string;
    state_code: string;
    reporting_period_to: Date | null;
  }>(`
    SELECT submission_type, state_code, reporting_period_to FROM core.tickets WHERE id = $1
  `, [ticketId]);

  if (!ticket) {
    throw new Error('Ticket not found');
  }

  // Get uploaded files
  const files = await query<{ code: string }>(`
    SELECT ft.code
    FROM core.files f
    JOIN core.file_types ft ON ft.id = f.file_type_id
    WHERE f.ticket_id = $1
  `, [ticketId]);

  const uploadedCount = files.length;
  const uploadedTypes = new Set(files.map(f => f.code));

  // Determine if this is a multi-month submission
  const isMultiMonth = ticket.reporting_period_to !== null || (selectedMonths && selectedMonths.length > 1);
  const monthCount = selectedMonths?.length || 1;

  // For full submission, all 9 files required per month
  if (ticket.submission_type === 'full') {
    const expectedCount = isMultiMonth ? monthCount * 9 : 9;

    if (isMultiMonth) {
      // Multi-month: expect 9 files per selected month
      if (uploadedCount < expectedCount) {
        return {
          status: 'failed',
          expected_count: expectedCount,
          actual_count: uploadedCount,
          missing_files: [],
          message: `Multi-month submission requires ${expectedCount} files (${monthCount} months × 9 files). Found ${uploadedCount} files.`
        };
      }

      return {
        status: 'passed',
        expected_count: expectedCount,
        actual_count: uploadedCount,
        missing_files: [],
        message: `All ${expectedCount} files present for ${monthCount} month(s)`
      };
    } else {
      // Single month: all 9 file types required
      const missingFiles = ALL_FILE_TYPES.filter(ft => !uploadedTypes.has(ft));

      if (missingFiles.length > 0) {
        return {
          status: 'failed',
          expected_count: 9,
          actual_count: uploadedTypes.size,
          missing_files: missingFiles,
          message: `Full submission requires all 9 files. Missing: ${missingFiles.join(', ')}`
        };
      }

      return {
        status: 'passed',
        expected_count: 9,
        actual_count: 9,
        missing_files: [],
        message: 'All 9 required files are present'
      };
    }
  }

  // For incremental/correction, at least one file required
  if (uploadedCount === 0) {
    return {
      status: 'failed',
      expected_count: 1,
      actual_count: 0,
      missing_files: [],
      message: 'At least one file is required for submission'
    };
  }

  return {
    status: 'passed',
    expected_count: uploadedCount,
    actual_count: uploadedCount,
    missing_files: [],
    message: `${uploadedCount} file(s) uploaded for ${ticket.submission_type} submission`
  };
}

/**
 * Validate filename convention for a file
 * @param validPeriods - Array of valid YYYYMM periods (for multi-month submissions)
 * @param ticketSequence - The ticket's sequence number (determines valid action codes)
 * @param submissionType - The submission type (full, incremental, correction)
 */
export function validateFilename(
  filename: string,
  expectedEnv: string,
  expectedState: string,
  validPeriods: string[],  // Changed from single expectedPeriod to array
  expectedFileType: string,
  ticketSequence: number = 1,
  _submissionType: string = 'full'  // Reserved for future validation rules
): ValidationCheck[] {
  const checks: ValidationCheck[] = [];
  const parsed = parseFilename(filename);

  // Format check
  checks.push({
    rule_code: 'filename.format',
    rule_name: 'Filename Format',
    status: parsed.valid ? 'passed' : 'failed',
    expected: '{Env}_{State}_{Action}{Entity}_{YYYYMM}_{Seq}.txt',
    actual: filename,
    message: parsed.valid ? 'Filename format is valid' : parsed.error || 'Invalid filename format'
  });

  if (!parsed.valid) {
    // Can't do further checks if format is invalid
    return checks;
  }

  // Environment check
  checks.push({
    rule_code: 'filename.environment',
    rule_name: 'Environment Match',
    status: parsed.environment === expectedEnv ? 'passed' : 'failed',
    expected: expectedEnv,
    actual: parsed.environment || '',
    message: parsed.environment === expectedEnv
      ? 'Environment code matches submission'
      : `Environment mismatch: expected ${expectedEnv}, found ${parsed.environment}`
  });

  // State check
  checks.push({
    rule_code: 'filename.state',
    rule_name: 'State Code Match',
    status: parsed.state === expectedState ? 'passed' : 'failed',
    expected: expectedState,
    actual: parsed.state || '',
    message: parsed.state === expectedState
      ? 'State code matches submission'
      : `State mismatch: expected ${expectedState}, found ${parsed.state}`
  });

  // Period check - now supports multiple valid periods
  const periodMatch = validPeriods.includes(parsed.period || '');
  const expectedPeriodDisplay = validPeriods.length === 1
    ? validPeriods[0]
    : `one of: ${validPeriods.join(', ')}`;
  checks.push({
    rule_code: 'filename.period',
    rule_name: 'Period Match',
    status: periodMatch ? 'passed' : 'failed',
    expected: expectedPeriodDisplay,
    actual: parsed.period || '',
    message: periodMatch
      ? `Period ${parsed.period} matches submission`
      : `Period mismatch: expected ${expectedPeriodDisplay}, found ${parsed.period}`
  });

  // Entity check
  const expectedEntity = FILE_TYPE_ENTITIES[expectedFileType];
  checks.push({
    rule_code: 'filename.entity',
    rule_name: 'Entity Code Valid',
    status: parsed.entity === expectedEntity ? 'passed' : 'failed',
    expected: `${expectedEntity} (${expectedFileType})`,
    actual: parsed.entity ? `${parsed.entity} (${ENTITY_TO_FILE_TYPE[parsed.entity] || 'Unknown'})` : '',
    message: parsed.entity === expectedEntity
      ? `Entity code ${parsed.entity} matches file type ${expectedFileType}`
      : `Entity mismatch: expected ${expectedEntity} for ${expectedFileType}, found ${parsed.entity}`
  });

  // Action code check - must match sequence number and submission type
  // Sequence 01: C (Create) only - first submission for this period
  // Sequence 02+: R (Replace) or U (Update) only - resubmission/correction
  const fileAction = parsed.action || '';
  let actionStatus: 'passed' | 'failed' | 'warning';
  let actionMessage: string;

  if (ticketSequence === 1) {
    // First submission: only Create (C) is allowed
    if (fileAction === 'C') {
      actionStatus = 'passed';
      actionMessage = 'Action code C (Create) is correct for first submission (sequence 01)';
    } else if (fileAction === 'R' || fileAction === 'U') {
      actionStatus = 'failed';
      actionMessage = `Action code ${fileAction} invalid for first submission. Sequence 01 requires action code C (Create), not ${fileAction === 'R' ? 'Replace' : 'Update'}`;
    } else {
      actionStatus = 'failed';
      actionMessage = `Invalid action code: ${fileAction}. Expected C (Create) for first submission`;
    }
  } else {
    // Resubmission (sequence 02+): only Replace (R) or Update (U) allowed
    if (fileAction === 'R' || fileAction === 'U') {
      actionStatus = 'passed';
      actionMessage = `Action code ${fileAction} (${fileAction === 'R' ? 'Replace' : 'Update'}) is correct for resubmission (sequence ${String(ticketSequence).padStart(2, '0')})`;
    } else if (fileAction === 'C') {
      actionStatus = 'failed';
      actionMessage = `Action code C (Create) invalid for resubmission. Sequence ${String(ticketSequence).padStart(2, '0')} requires R (Replace) or U (Update), not Create`;
    } else {
      actionStatus = 'failed';
      actionMessage = `Invalid action code: ${fileAction}. Expected R (Replace) or U (Update) for sequence ${String(ticketSequence).padStart(2, '0')}`;
    }
  }

  checks.push({
    rule_code: 'filename.action',
    rule_name: 'Action Code Valid',
    status: actionStatus,
    expected: ticketSequence === 1 ? 'C (Create for sequence 01)' : 'R or U (Replace/Update for sequence 02+)',
    actual: fileAction ? `${fileAction} (${fileAction === 'C' ? 'Create' : fileAction === 'R' ? 'Replace' : fileAction === 'U' ? 'Update' : 'Unknown'})` : '',
    message: actionMessage
  });

  // Sequence number check - must match ticket sequence number
  const fileSeq = parseInt(parsed.sequence || '0', 10);
  const expectedSeqStr = String(ticketSequence).padStart(2, '0');
  const seqMatch = fileSeq === ticketSequence;

  checks.push({
    rule_code: 'filename.sequence',
    rule_name: 'Sequence Number Match',
    status: seqMatch ? 'passed' : 'failed',
    expected: expectedSeqStr,
    actual: parsed.sequence || '',
    message: seqMatch
      ? `Sequence number ${parsed.sequence} matches ticket sequence`
      : `Sequence mismatch: ticket is submission #${ticketSequence} (sequence ${expectedSeqStr}), but filename has sequence ${parsed.sequence}`
  });

  // Sequence range check (informational, separate from match check)
  if (fileSeq < 1 || fileSeq > 99) {
    checks.push({
      rule_code: 'filename.sequence_range',
      rule_name: 'Sequence Range Valid',
      status: 'warning',
      expected: '01-99',
      actual: parsed.sequence || '',
      message: `Sequence ${parsed.sequence} is outside the valid range (01-99)`
    });
  }

  // Extension check
  const validExtensions = ['txt', 'dat', 'csv'];
  checks.push({
    rule_code: 'filename.extension',
    rule_name: 'Extension Valid',
    status: validExtensions.includes(parsed.extension || '') ? 'passed' : 'warning',
    expected: '.txt, .dat, or .csv',
    actual: `.${parsed.extension || ''}`,
    message: validExtensions.includes(parsed.extension || '')
      ? `Extension .${parsed.extension} is valid`
      : `Extension .${parsed.extension} is non-standard`
  });

  return checks;
}

/**
 * Validate header record content against expected values
 * Validates the first line of T-MSIS files (header record)
 *
 * @param headerContent - The first line of the file (header record)
 * @param expectedState - 2-letter state code (e.g., "NC")
 * @param expectedPeriod - Expected period in YYYY-MM format for start_period (e.g., "2024-04")
 * @param expectedFileType - 3-letter file type code (e.g., "ELG")
 * @param _actualRecordCount - Reserved for future use when full file is available for line count validation
 * @param expectedEnv - Expected environment (P=Production, T=Test)
 * @param ticketSequence - The ticket's sequence number for validation
 */
export function validateHeader(
  headerContent: string | null,
  expectedState: string,
  expectedPeriod: string,
  expectedFileType: string,
  _actualRecordCount: number, // Reserved for future line count validation
  expectedEnv: string = 'P',
  ticketSequence: number = 1
): ValidationCheck[] {
  const checks: ValidationCheck[] = [];

  // Header content is REQUIRED for validation - files must be re-uploaded if missing
  if (!headerContent) {
    // No header content available - fail validation with clear message
    checks.push({
      rule_code: 'header.present',
      rule_name: 'Header Record Present',
      status: 'failed',
      expected: `${expectedFileType}00001`,
      actual: 'No header content available',
      message: 'Header content not available. Please re-upload the file to capture header data for validation.'
    });

    // Return early - can't validate other fields without header
    return checks;
  }

  // Trim and check for empty content
  const trimmedHeader = headerContent.trim();
  if (!trimmedHeader) {
    checks.push({
      rule_code: 'header.present',
      rule_name: 'Header Record Present',
      status: 'failed',
      expected: `${expectedFileType}00001`,
      actual: 'Empty header content',
      message: 'Header content is empty. File may be corrupted or invalid.'
    });
    return checks;
  }

  // Parse actual header content using T-MSIS format
  const parsed = parseHeader(headerContent);

  // Header present check - verify record ID format (e.g., ELG00001)
  const expectedRecordId = `${expectedFileType}00001`;
  checks.push({
    rule_code: 'header.present',
    rule_name: 'Header Record Present',
    status: parsed.valid && parsed.record_id === expectedRecordId ? 'passed' : 'failed',
    expected: expectedRecordId,
    actual: parsed.record_id || 'Not found',
    message: parsed.valid
      ? (parsed.record_id === expectedRecordId
        ? 'Header record is present with correct record ID'
        : `Header record ID mismatch: expected ${expectedRecordId}, found ${parsed.record_id}`)
      : parsed.error || 'Header not found or invalid'
  });

  if (!parsed.valid) {
    return checks;
  }

  // Field count check
  checks.push({
    rule_code: 'header.field_count',
    rule_name: 'Header Field Count',
    status: 'passed',
    expected: 'At least 15 fields',
    actual: '15+ fields',
    message: 'Header has required number of pipe-delimited fields'
  });

  // State check - compare derived state_code from FIPS
  checks.push({
    rule_code: 'header.state',
    rule_name: 'Header State Match',
    status: parsed.state_code === expectedState ? 'passed' : 'failed',
    expected: expectedState,
    actual: parsed.state_code || `FIPS ${parsed.submitting_state}`,
    message: parsed.state_code === expectedState
      ? 'State code in header matches submission'
      : `State mismatch: expected ${expectedState}, found ${parsed.state_code || 'unknown'} (FIPS: ${parsed.submitting_state})`
  });

  // Period check - compare start_period (format: YYYY-MM-DD) with expected YYYY-MM
  // Header has format "2024-04-01", expected is "2024-04" or "202404"
  const headerPeriod = parsed.start_period?.substring(0, 7) || ''; // "2024-04-01" -> "2024-04"
  const normalizedExpected = expectedPeriod.includes('-')
    ? expectedPeriod
    : `${expectedPeriod.substring(0, 4)}-${expectedPeriod.substring(4, 6)}`; // "202404" -> "2024-04"

  checks.push({
    rule_code: 'header.period',
    rule_name: 'Header Period Match',
    status: headerPeriod === normalizedExpected ? 'passed' : 'failed',
    expected: normalizedExpected,
    actual: headerPeriod || parsed.start_period || '',
    message: headerPeriod === normalizedExpected
      ? 'Period in header matches submission'
      : `Period mismatch: expected ${normalizedExpected}, found ${headerPeriod} (full: ${parsed.start_period})`
  });

  // File type check - compare file_type_code derived from record ID
  checks.push({
    rule_code: 'header.file_type',
    rule_name: 'Header File Type Match',
    status: parsed.file_type_code === expectedFileType ? 'passed' : 'failed',
    expected: expectedFileType,
    actual: parsed.file_type_code || '',
    message: parsed.file_type_code === expectedFileType
      ? 'File type in header matches expected'
      : `File type mismatch: expected ${expectedFileType}, found ${parsed.file_type_code}`
  });

  // Environment check - compare file_status (P/T) with expected environment
  checks.push({
    rule_code: 'header.environment',
    rule_name: 'Header Environment Match',
    status: parsed.file_status === expectedEnv ? 'passed' : 'failed',
    expected: `${expectedEnv} (${expectedEnv === 'P' ? 'Production' : 'Test'})`,
    actual: parsed.file_status ? `${parsed.file_status} (${parsed.file_status === 'P' ? 'Production' : 'Test'})` : '',
    message: parsed.file_status === expectedEnv
      ? 'Environment indicator in header matches submission'
      : `Environment mismatch: expected ${expectedEnv}, found ${parsed.file_status}`
  });

  // Record count check - verify header declares a valid record count
  // The tot_rec_cnt in header represents data records (excluding header line)
  // We validate that it's a positive number; actual line count verification
  // would require reading the entire file which is not done at this stage
  const headerRecordCount = parsed.tot_rec_cnt || 0;
  const hasValidRecordCount = headerRecordCount > 0;
  checks.push({
    rule_code: 'header.record_count',
    rule_name: 'Record Count Declared',
    status: hasValidRecordCount ? 'passed' : 'warning',
    expected: 'Positive record count',
    actual: headerRecordCount.toString(),
    message: hasValidRecordCount
      ? `Header declares ${headerRecordCount.toLocaleString()} data records`
      : 'Header does not declare a valid record count'
  });

  // Sequence number check
  checks.push({
    rule_code: 'header.sequence',
    rule_name: 'Header Sequence Match',
    status: parsed.sequence_number === ticketSequence ? 'passed' : 'failed',
    expected: ticketSequence.toString(),
    actual: (parsed.sequence_number || 0).toString(),
    message: parsed.sequence_number === ticketSequence
      ? 'Sequence number in header matches ticket'
      : `Sequence mismatch: ticket is submission #${ticketSequence}, but header has sequence ${parsed.sequence_number}`
  });

  // Submission type / action code validation
  // Sequence 1 = C (Create), Sequence 2+ = R (Replace) or U (Update)
  const expectedAction = ticketSequence === 1 ? 'C' : 'R/U';
  const actionValid = ticketSequence === 1
    ? parsed.submission_type === 'C'
    : (parsed.submission_type === 'R' || parsed.submission_type === 'U');

  checks.push({
    rule_code: 'header.action',
    rule_name: 'Header Action Code Valid',
    status: actionValid ? 'passed' : 'failed',
    expected: expectedAction,
    actual: parsed.submission_type || '',
    message: actionValid
      ? `Action code ${parsed.submission_type} is correct for sequence ${ticketSequence}`
      : `Action code mismatch: sequence ${ticketSequence} requires ${expectedAction}, found ${parsed.submission_type}`
  });

  // FILE-SUBMISSION-METHOD validation - only for ELG, MCR, PRV, TPL files
  // Claims (CLT, CIP, COT, CRX) and Financials (FTX) do NOT have this field
  if (FILE_TYPES_WITH_SUBMISSION_METHOD.includes(expectedFileType)) {
    const hasSubmissionMethod = parsed.file_submission_method && parsed.file_submission_method.trim() !== '';
    checks.push({
      rule_code: 'header.submission_method',
      rule_name: 'File Submission Method Present',
      status: hasSubmissionMethod ? 'passed' : 'warning',
      expected: 'Valid submission method code',
      actual: parsed.file_submission_method || 'Not provided',
      message: hasSubmissionMethod
        ? `File submission method '${parsed.file_submission_method}' is present`
        : `FILE-SUBMISSION-METHOD field is empty or missing (optional but recommended for ${expectedFileType} files)`
    });
  } else {
    // For claims and financials, note that this field is not applicable
    checks.push({
      rule_code: 'header.submission_method',
      rule_name: 'File Submission Method N/A',
      status: 'passed',
      expected: 'N/A for claims/financial files',
      actual: 'N/A',
      message: `FILE-SUBMISSION-METHOD field is not applicable for ${expectedFileType} (${CLAIMS_FILE_TYPES.includes(expectedFileType) ? 'claims' : 'financial'}) files`
    });
  }

  return checks;
}

/**
 * Run full validation pipeline for a submission
 * @param ticketId - The ticket ID to validate
 * @param selectedMonths - Optional array of YYYYMM periods for multi-month submissions
 */
export async function runValidationPipeline(
  ticketId: string,
  selectedMonths?: string[]
): Promise<ValidationPipelineResult> {
  // Get ticket details including sequence number
  const ticket = await queryOne<{
    id: string;
    state_code: string;
    environment: string;
    reporting_period_from: Date;
    reporting_period_to: Date | null;
    submission_type: string;
    sequence_number: number;
  }>(`
    SELECT id, state_code, environment, reporting_period_from, reporting_period_to, submission_type, sequence_number
    FROM core.tickets WHERE id = $1
  `, [ticketId]);

  if (!ticket) {
    throw new Error('Ticket not found');
  }

  // Determine valid periods for filename validation
  // For single month: use the reporting_period_from
  // For multi-month with selectedMonths: use those specific months
  // For multi-month without selectedMonths: derive from date range
  const periodDate = new Date(ticket.reporting_period_from);
  const basePeriod = `${periodDate.getFullYear()}${String(periodDate.getMonth() + 1).padStart(2, '0')}`;

  // Valid periods for filename validation
  let validPeriods: string[];
  if (selectedMonths && selectedMonths.length > 0) {
    // User explicitly selected months for multi-month submission
    validPeriods = selectedMonths;
  } else if (ticket.reporting_period_to) {
    // Multi-month submission - derive all months in range
    validPeriods = [];
    const fromDate = new Date(ticket.reporting_period_from);
    const toDate = new Date(ticket.reporting_period_to);
    let current = new Date(fromDate.getFullYear(), fromDate.getMonth(), 1);
    const end = new Date(toDate.getFullYear(), toDate.getMonth(), 1);

    while (current <= end) {
      const ym = `${current.getFullYear()}${String(current.getMonth() + 1).padStart(2, '0')}`;
      validPeriods.push(ym);
      current.setMonth(current.getMonth() + 1);
    }
  } else {
    // Single month submission
    validPeriods = [basePeriod];
  }

  // Step 1: File completeness check - pass selected months for multi-month validation
  const completeness = await validateFileCompleteness(ticketId, selectedMonths);

  // If completeness fails for full submission, don't proceed with file validation
  if (completeness.status === 'failed' && ticket.submission_type === 'full') {
    return {
      ticket_id: ticketId,
      status: 'failed',
      current_stage: 'completeness',
      completeness,
      file_validations: [],
      summary: {
        total_checks: 1,
        passed: 0,
        failed: 1,
        warnings: 0
      }
    };
  }

  // Get uploaded files with details (including header_content for validation)
  const files = await query<{
    id: string;
    file_type_code: string;
    original_filename: string;
    record_count: number;
    header_content: string | null;
  }>(`
    SELECT f.id, ft.code as file_type_code, f.original_filename, f.record_count, f.header_content
    FROM core.files f
    JOIN core.file_types ft ON ft.id = f.file_type_id
    WHERE f.ticket_id = $1
    ORDER BY ft.display_order
  `, [ticketId]);

  // Step 2 & 3: Validate each file (filename + header)
  const fileValidations: FileValidationResult[] = [];
  let totalChecks = 0;
  let passedChecks = 0;
  let failedChecks = 0;
  let warningChecks = 0;

  for (const file of files) {
    // Primary validation: filename - use validPeriods array and ticket sequence
    const primaryChecks = validateFilename(
      file.original_filename,
      ticket.environment,
      ticket.state_code,
      validPeriods,
      file.file_type_code,
      ticket.sequence_number || 1,
      ticket.submission_type
    );

    // Secondary validation: header
    // Use actual header_content if available, otherwise use mock validation
    const secondaryChecks = validateHeader(
      file.header_content, // Use actual header content from file upload
      ticket.state_code,
      basePeriod,
      file.file_type_code,
      file.record_count || 0,
      ticket.environment,
      ticket.sequence_number || 1
    );

    // Aggregate status
    const allChecks = [...primaryChecks, ...secondaryChecks];
    const hasFailures = allChecks.some(c => c.status === 'failed');
    const hasWarnings = allChecks.some(c => c.status === 'warning');

    fileValidations.push({
      file_id: file.id,
      file_type_code: file.file_type_code,
      original_filename: file.original_filename,
      status: hasFailures ? 'failed' : hasWarnings ? 'warning' : 'passed',
      primary_checks: primaryChecks,
      secondary_checks: secondaryChecks
    });

    // Count checks
    allChecks.forEach(c => {
      totalChecks++;
      if (c.status === 'passed') passedChecks++;
      else if (c.status === 'failed') failedChecks++;
      else warningChecks++;
    });
  }

  // Add completeness check to totals
  totalChecks++;
  if (completeness.status === 'passed') passedChecks++;
  else failedChecks++;

  // Determine overall status
  const hasAnyFailures = failedChecks > 0;
  const hasAnyWarnings = warningChecks > 0;

  return {
    ticket_id: ticketId,
    status: hasAnyFailures ? 'failed' : hasAnyWarnings ? 'warning' : 'passed',
    current_stage: hasAnyFailures ? 'primary' : 'completed',
    completeness,
    file_validations: fileValidations,
    summary: {
      total_checks: totalChecks,
      passed: passedChecks,
      failed: failedChecks,
      warnings: warningChecks
    }
  };
}

/**
 * Store validation results in database
 */
export async function storeValidationResults(
  ticketId: string,
  result: ValidationPipelineResult
): Promise<void> {
  // Update ticket validation timestamps
  await query(`
    UPDATE core.tickets
    SET validation_started_at = NOW(),
        validation_completed_at = NOW(),
        status = CASE WHEN $2 = 'passed' OR $2 = 'warning' THEN 'validating' ELSE 'failed' END,
        updated_at = NOW()
    WHERE id = $1
  `, [ticketId, result.status]);

  // Get stage IDs
  const stages = await query<{ id: string; code: string }>(`
    SELECT id, code FROM core.validation_stages WHERE code IN ('primary', 'secondary')
  `);

  const primaryStageId = stages.find(s => s.code === 'primary')?.id;
  const secondaryStageId = stages.find(s => s.code === 'secondary')?.id;

  if (!primaryStageId || !secondaryStageId) {
    console.error('Validation stages not found in database');
    return;
  }

  // Get validation rules
  const rules = await query<{ id: string; rule_code: string }>(`
    SELECT id, rule_code FROM core.validation_rules WHERE is_active = TRUE
  `);

  const ruleMap = new Map(rules.map(r => [r.rule_code, r.id]));

  // Store results for each file
  for (const fileVal of result.file_validations) {
    // Primary stage result
    const primaryFailed = fileVal.primary_checks.filter(c => c.status === 'failed').length;
    const primaryWarning = fileVal.primary_checks.filter(c => c.status === 'warning').length;
    const primaryPassed = fileVal.primary_checks.filter(c => c.status === 'passed').length;

    const primaryResultId = await queryOne<{ id: string }>(`
      INSERT INTO core.validation_results (
        file_id, stage_id, status, checks_total, checks_passed, checks_failed, checks_warning,
        started_at, completed_at, duration_ms
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW(), 150)
      RETURNING id
    `, [
      fileVal.file_id,
      primaryStageId,
      primaryFailed > 0 ? 'failed' : primaryWarning > 0 ? 'warning' : 'passed',
      fileVal.primary_checks.length,
      primaryPassed,
      primaryFailed,
      primaryWarning
    ]);

    // Store individual check results
    for (const check of fileVal.primary_checks) {
      const ruleId = ruleMap.get(check.rule_code);
      if (ruleId && primaryResultId) {
        await query(`
          INSERT INTO core.validation_check_results (
            validation_result_id, rule_id, status, expected_value, actual_value, message
          ) VALUES ($1, $2, $3, $4, $5, $6)
        `, [primaryResultId.id, ruleId, check.status, check.expected, check.actual, check.message]);
      }
    }

    // Secondary stage result
    const secondaryFailed = fileVal.secondary_checks.filter(c => c.status === 'failed').length;
    const secondaryWarning = fileVal.secondary_checks.filter(c => c.status === 'warning').length;
    const secondaryPassed = fileVal.secondary_checks.filter(c => c.status === 'passed').length;

    const secondaryResultId = await queryOne<{ id: string }>(`
      INSERT INTO core.validation_results (
        file_id, stage_id, status, checks_total, checks_passed, checks_failed, checks_warning,
        started_at, completed_at, duration_ms
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW(), 250)
      RETURNING id
    `, [
      fileVal.file_id,
      secondaryStageId,
      secondaryFailed > 0 ? 'failed' : secondaryWarning > 0 ? 'warning' : 'passed',
      fileVal.secondary_checks.length,
      secondaryPassed,
      secondaryFailed,
      secondaryWarning
    ]);

    // Store individual check results
    for (const check of fileVal.secondary_checks) {
      const ruleId = ruleMap.get(check.rule_code);
      if (ruleId && secondaryResultId) {
        await query(`
          INSERT INTO core.validation_check_results (
            validation_result_id, rule_id, status, expected_value, actual_value, message
          ) VALUES ($1, $2, $3, $4, $5, $6)
        `, [secondaryResultId.id, ruleId, check.status, check.expected, check.actual, check.message]);
      }
    }

    // Update file status
    await query(`
      UPDATE core.files
      SET status = $2,
          validation_started_at = NOW(),
          validation_completed_at = NOW(),
          updated_at = NOW()
      WHERE id = $1
    `, [fileVal.file_id, fileVal.status === 'passed' ? 'validated' : fileVal.status]);
  }
}
