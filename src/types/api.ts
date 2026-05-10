export interface TrackedCaseRow {
  id: string;
  owner_user_id?: string | null;
  external_provider: "sae";
  external_case_id?: string | null;
  case_number: string;
  caption: string;
  court?: string | null;
  jurisdiction?: string | null;
  instance_level?: string | null;
  subject_matter?: string | null;
  procedural_status?: string | null;
  internal_status: string;
  priority: string;
  is_favorite: boolean;
  tracked_since: string;
  last_synced_at?: string | null;
  last_activity_at?: string | null;
  last_reviewed_at?: string | null;
  archived_at?: string | null;
  archived_by?: string | null;
  follow_up_enabled: boolean;
  notes?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CasePartyRow {
  id: string;
  tracked_case_id: string;
  role: string;
  name: string;
  document_id?: string | null;
  extra_data: Record<string, unknown>;
  created_at: string;
}

export interface CaseMovementRow {
  id: string;
  tracked_case_id: string;
  external_id?: string | null;
  movement_date: string;
  title: string;
  body?: string | null;
  movement_type?: string | null;
  source: "sae";
  source_url?: string | null;
  fingerprint: string;
  raw_payload: Record<string, unknown>;
  is_reviewed?: boolean | null;
  review_status?: string | null;
  reviewed_at?: string | null;
  import_sync_log_id?: string | null;
  detected_at: string;
  created_at: string;
}

export interface CaseNotificationRow {
  id: string;
  tracked_case_id: string;
  related_movement_id?: string | null;
  external_id?: string | null;
  notification_date: string;
  subject: string;
  body?: string | null;
  notification_type?: string | null;
  issuing_body?: string | null;
  source: "sae";
  source_url?: string | null;
  fingerprint: string;
  is_reviewed: boolean;
  review_status: string;
  alert_status: string;
  raw_payload: Record<string, unknown>;
  detected_at: string;
  created_at: string;
}

export interface CaseDocumentRow {
  id: string;
  tracked_case_id: string;
  related_movement_id?: string | null;
  related_notification_id?: string | null;
  external_provider: "sae";
  external_document_id?: string | null;
  external_case_id?: string | null;
  name: string;
  document_type?: string | null;
  mime_type?: string | null;
  file_extension?: string | null;
  external_url?: string | null;
  has_binary_available?: boolean | null;
  storage_path?: string | null;
  storage_bucket?: string | null;
  file_size_bytes?: number | string | null;
  fingerprint: string;
  download_status: string;
  source_label?: string | null;
  raw_payload: Record<string, unknown>;
  detected_at: string;
  downloaded_at?: string | null;
  created_at: string;
}

export interface CaseTaskRow {
  id: string;
  tracked_case_id: string;
  related_movement_id?: string | null;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  due_at?: string | null;
  completed_at?: string | null;
  created_by?: string | null;
  assigned_to?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface OperationalActionSuggestionRow {
  id: string;
  tracked_case_id: string;
  related_movement_id?: string | null;
  source_sync_log_id?: string | null;
  accepted_task_id?: string | null;
  reviewed_by?: string | null;
  source: "ai_brief";
  reason: "next_step" | "attention_point" | "suggested_task";
  title: string;
  description?: string | null;
  priority: string;
  suggested_for?: string | null;
  status: "pending_review" | "accepted" | "dismissed" | "converted_to_task";
  fingerprint: string;
  raw_payload: Record<string, unknown>;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OperationalEventRow {
  id: string;
  owner_user_id?: string | null;
  tracked_case_id: string;
  source_type: "movement" | "document" | "ai" | "sync";
  source_movement_id?: string | null;
  source_document_id?: string | null;
  source_notification_id?: string | null;
  related_movement_id?: string | null;
  event_type:
    | "new_movement"
    | "important_movement"
    | "new_document"
    | "state_change"
    | "ai_attention"
    | "task_suggestion";
  title: string;
  summary?: string | null;
  why_it_matters?: string | null;
  suggested_action?: string | null;
  urgency: string;
  attention_score: number;
  status:
    | "new"
    | "in_review"
    | "accepted"
    | "converted_to_task"
    | "dismissed"
    | "auto_resolved";
  ai_generated: boolean;
  dedupe_key: string;
  detected_at: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  converted_task_id?: string | null;
  dismissed_reason?: string | null;
  expires_at?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface AlertDeliveryRow {
  id: string;
  tracked_case_id: string;
  notification_id?: string | null;
  channel: "email";
  recipient: string;
  summary: string;
  sent_at: string;
  status: string;
  result?: string | null;
}

export interface IntegrationAccountRow {
  id: string;
  owner_user_id?: string | null;
  provider: "sae";
  username: string;
  encrypted_secret: string;
  status: string;
  last_login_at?: string | null;
  last_sync_at?: string | null;
  last_error?: string | null;
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface BulkSyncRunRow {
  id: string;
  owner_user_id?: string | null;
  provider: "sae";
  trigger_type: "manual" | "scheduled";
  status: "running" | "success" | "partial" | "failed";
  started_at: string;
  finished_at?: string | null;
  processed_cases: number;
  cases_with_news: number;
  total_movements_read: number;
  total_new_movements: number;
  total_duplicate_movements: number;
  failures: Array<{
    trackedCaseId: string;
    caseNumber: string;
    caption: string;
    message: string;
  }>;
  raw_meta: Record<string, unknown>;
  created_at: string;
}

export interface SyncLogRow {
  id: string;
  owner_user_id?: string | null;
  tracked_case_id?: string | null;
  provider: "sae";
  connector_mode: "request" | "browser" | "auto";
  sync_scope: string;
  status: "started" | "success" | "partial" | "failed";
  started_at: string;
  finished_at?: string | null;
  items_read: number;
  new_movements: number;
  new_notifications: number;
  new_documents: number;
  error_message?: string | null;
  raw_meta: Record<string, unknown>;
  created_at: string;
}

export interface UserReviewStateRow {
  user_id: string;
  last_seen_at?: string | null;
  updated_at: string;
}
