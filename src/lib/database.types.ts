
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "app_settings": {
                  Row: {
                    "id": boolean,"reminder_time": string,"timezone": string,"work_days": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"reminder_time"?: string,"timezone"?: string,"work_days"?: (number)[]
                  }
                  Update: {
                    "id"?: boolean,"reminder_time"?: string,"timezone"?: string,"work_days"?: (number)[]
                  }
                  Relationships: [
                    
                  ]
                },"attachments": {
                  Row: {
                    "created_at": string,"id": string,"mime_type": string,"name": string,"path": string,"size_bytes": number,"task_id": string,"uploader_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"mime_type"?: string,"name": string,"path": string,"size_bytes": number,"task_id": string,"uploader_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"mime_type"?: string,"name"?: string,"path"?: string,"size_bytes"?: number,"task_id"?: string,"uploader_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attachments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attachments_uploader_id_fkey"
      columns: ["uploader_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_reports": {
                  Row: {
                    "approved_at": string | null,"author_id": string,"created_at": string,"id": string,"report_date": string,"snapshot": Json | null,"status": Database["public"]['Enums']["report_status"],"summary": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"author_id"?: string,"created_at"?: string,"id"?: string,"report_date": string,"snapshot"?: Json | null,"status"?: Database["public"]['Enums']["report_status"],"summary"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"author_id"?: string,"created_at"?: string,"id"?: string,"report_date"?: string,"snapshot"?: Json | null,"status"?: Database["public"]['Enums']["report_status"],"summary"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_reports_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notes": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"id": string,"is_resolved": boolean,"kind": Database["public"]['Enums']["note_kind"],"resolved_at": string | null,"resolved_by": string | null,"task_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"created_at"?: string,"id"?: string,"is_resolved"?: boolean,"kind"?: Database["public"]['Enums']["note_kind"],"resolved_at"?: string | null,"resolved_by"?: string | null,"task_id"?: string | null
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"is_resolved"?: boolean,"kind"?: Database["public"]['Enums']["note_kind"],"resolved_at"?: string | null,"resolved_by"?: string | null,"task_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"dedupe_key": string | null,"id": number,"kind": Database["public"]['Enums']["notification_kind"],"payload": NonNullable<Json>,"read_at": string | null,"task_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dedupe_key"?: string | null,"id"?: never,"kind": Database["public"]['Enums']["notification_kind"],"payload"?: NonNullable<Json>,"read_at"?: string | null,"task_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"dedupe_key"?: string | null,"id"?: never,"kind"?: Database["public"]['Enums']["notification_kind"],"payload"?: NonNullable<Json>,"read_at"?: string | null,"task_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"job_title": string,"must_change_password": boolean,"role": Database["public"]['Enums']["user_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name": string,"id": string,"is_active"?: boolean,"job_title"?: string,"must_change_password"?: boolean,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"job_title"?: string,"must_change_password"?: boolean,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"task_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"field": string,"id": number,"new_value": string | null,"old_value": string | null,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"field": string,"id"?: never,"new_value"?: string | null,"old_value"?: string | null,"task_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"field"?: string,"id"?: never,"new_value"?: string | null,"old_value"?: string | null,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_events_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "approval": Database["public"]['Enums']["approval_status"],"assignee_id": string | null,"assigner_id": string,"completed_at": string | null,"created_at": string,"description": string,"due_on": string | null,"id": string,"number": number,"origin": Database["public"]['Enums']["task_origin"],"priority": Database["public"]['Enums']["task_priority"],"progress": number,"received_on": string,"review_note": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approval"?: Database["public"]['Enums']["approval_status"],"assignee_id"?: string | null,"assigner_id"?: string,"completed_at"?: string | null,"created_at"?: string,"description"?: string,"due_on"?: string | null,"id"?: string,"number"?: never,"origin"?: Database["public"]['Enums']["task_origin"],"priority"?: Database["public"]['Enums']["task_priority"],"progress"?: number,"received_on"?: string,"review_note"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "approval"?: Database["public"]['Enums']["approval_status"],"assignee_id"?: string | null,"assigner_id"?: string,"completed_at"?: string | null,"created_at"?: string,"description"?: string,"due_on"?: string | null,"id"?: string,"number"?: never,"origin"?: Database["public"]['Enums']["task_origin"],"priority"?: Database["public"]['Enums']["task_priority"],"progress"?: number,"received_on"?: string,"review_note"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_assigner_id_fkey"
      columns: ["assigner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "approve_report":
{ Args: { "p_date": string,"p_summary": string }; Returns: string
                           },
"claim_task":
{ Args: { "p_task": string }; Returns: undefined
                           },
"dashboard":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"release_task":
{ Args: { "p_task": string }; Returns: undefined
                           },
"report_preview":
{ Args: { "p_date": string }; Returns: Json
                           },
"review_task":
{ Args: { "p_decision": Database["public"]['Enums']["approval_status"],"p_note": string,"p_task": string }; Returns: undefined
                           },
"save_report_draft":
{ Args: { "p_date": string,"p_summary": string }; Returns: undefined
                           }
          }
          Enums: {
            "approval_status": "not_required"|"pending"|"changes_requested"|"approved"|"rejected","note_kind": "note"|"blocker"|"support","notification_kind": "task_assigned"|"task_completed"|"task_paused"|"task_overdue"|"note_added"|"blocker_added"|"support_requested"|"note_resolved"|"report_reminder"|"task_available"|"task_claimed"|"task_released"|"self_task_created"|"proposal_submitted"|"proposal_approved"|"proposal_returned"|"proposal_rejected","report_status": "draft"|"approved","task_origin": "assigned"|"available"|"self"|"proposed","task_priority": "low"|"medium"|"high"|"urgent","task_status": "not_started"|"in_progress"|"paused"|"completed","user_role": "admin"|"supervisor"|"developer"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "approval_status": ["not_required", "pending", "changes_requested", "approved", "rejected"],"note_kind": ["note", "blocker", "support"],"notification_kind": ["task_assigned", "task_completed", "task_paused", "task_overdue", "note_added", "blocker_added", "support_requested", "note_resolved", "report_reminder", "task_available", "task_claimed", "task_released", "self_task_created", "proposal_submitted", "proposal_approved", "proposal_returned", "proposal_rejected"],"report_status": ["draft", "approved"],"task_origin": ["assigned", "available", "self", "proposed"],"task_priority": ["low", "medium", "high", "urgent"],"task_status": ["not_started", "in_progress", "paused", "completed"],"user_role": ["admin", "supervisor", "developer"]
          }
        }
} as const
