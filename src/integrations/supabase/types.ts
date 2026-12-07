export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      agent_instructions: {
        Row: {
          agent_reply: string | null
          applied_at: string | null
          contact_id: string | null
          conversation_id: string
          created_at: string
          id: string
          kind: string
          note: string | null
          return_at: string | null
          return_mode: string | null
          status: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_reply?: string | null
          applied_at?: string | null
          contact_id?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          return_at?: string | null
          return_mode?: string | null
          status?: string
          text: string
          user_id: string
        }
        Update: {
          agent_reply?: string | null
          applied_at?: string | null
          contact_id?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          return_at?: string | null
          return_mode?: string | null
          status?: string
          text?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_analysis_jobs: {
        Row: {
          attempts: number
          claimed_at: string | null
          contact_id: string
          conversation_id: string | null
          created_at: string
          finished_at: string | null
          id: string
          last_error: string | null
          reason: string
          requested_at: string
          status: Database["public"]["Enums"]["ai_job_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          contact_id: string
          conversation_id?: string | null
          created_at?: string
          finished_at?: string | null
          id?: string
          last_error?: string | null
          reason?: string
          requested_at?: string
          status?: Database["public"]["Enums"]["ai_job_status"]
          user_id: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          contact_id?: string
          conversation_id?: string | null
          created_at?: string
          finished_at?: string | null
          id?: string
          last_error?: string | null
          reason?: string
          requested_at?: string
          status?: Database["public"]["Enums"]["ai_job_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_analysis_jobs_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_analysis_jobs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_events: {
        Row: {
          contact_id: string | null
          created_at: string
          duration_ms: number | null
          error_message: string | null
          estimated_cost_usd: number | null
          id: string
          input_tokens: number | null
          model: string
          output_tokens: number | null
          prompt_version: string
          purpose: string
          status: string
          total_tokens: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          estimated_cost_usd?: number | null
          id?: string
          input_tokens?: number | null
          model: string
          output_tokens?: number | null
          prompt_version: string
          purpose?: string
          status?: string
          total_tokens?: number | null
          user_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          estimated_cost_usd?: number | null
          id?: string
          input_tokens?: number | null
          model?: string
          output_tokens?: number | null
          prompt_version?: string
          purpose?: string
          status?: string
          total_tokens?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      attention_items: {
        Row: {
          blocks_automation: boolean
          bucket: string
          contact_id: string | null
          conversation_id: string | null
          created_at: string
          dedupe_key: string
          first_detected_at: string
          id: string
          kind: string
          last_detected_at: string
          metadata: NonNullable<Json>
          occurrences: number
          opportunity_id: string | null
          priority: Database["public"]["Enums"]["attention_priority"]
          priority_score: number
          reason: string
          resolution_note: string | null
          resolved_at: string | null
          score_factors: NonNullable<Json>
          snoozed_until: string | null
          status: Database["public"]["Enums"]["attention_status"]
          suggested_action: string | null
          suggested_action_kind: string | null
          suggested_action_source: string
          summary: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocks_automation?: boolean
          bucket?: string
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          dedupe_key: string
          first_detected_at?: string
          id?: string
          kind: string
          last_detected_at?: string
          metadata?: NonNullable<Json>
          occurrences?: number
          opportunity_id?: string | null
          priority?: Database["public"]["Enums"]["attention_priority"]
          priority_score?: number
          reason: string
          resolution_note?: string | null
          resolved_at?: string | null
          score_factors?: NonNullable<Json>
          snoozed_until?: string | null
          status?: Database["public"]["Enums"]["attention_status"]
          suggested_action?: string | null
          suggested_action_kind?: string | null
          suggested_action_source?: string
          summary?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          blocks_automation?: boolean
          bucket?: string
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          dedupe_key?: string
          first_detected_at?: string
          id?: string
          kind?: string
          last_detected_at?: string
          metadata?: NonNullable<Json>
          occurrences?: number
          opportunity_id?: string | null
          priority?: Database["public"]["Enums"]["attention_priority"]
          priority_score?: number
          reason?: string
          resolution_note?: string | null
          resolved_at?: string | null
          score_factors?: NonNullable<Json>
          snoozed_until?: string | null
          status?: Database["public"]["Enums"]["attention_status"]
          suggested_action?: string | null
          suggested_action_kind?: string | null
          suggested_action_source?: string
          summary?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attention_items_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attention_items_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attention_items_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor: string
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          metadata: NonNullable<Json>
          severity: string
          summary: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: NonNullable<Json>
          severity?: string
          summary: string
          user_id: string
        }
        Update: {
          action?: string
          actor?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: NonNullable<Json>
          severity?: string
          summary?: string
          user_id?: string
        }
        Relationships: []
      }
      automation_decisions: {
        Row: {
          blocked_by: string | null
          confidence: number | null
          contact_id: string | null
          context: NonNullable<Json>
          conversation_id: string | null
          created_at: string
          decision: Database["public"]["Enums"]["automation_decision"]
          flow_run_id: string | null
          flow_step_id: string | null
          id: string
          model: string | null
          opportunity_id: string | null
          prompt_version: string | null
          reason: string
          rules: NonNullable<Json>
          scheduled_action_id: string | null
          strategy_id: string | null
          strategy_name: string | null
          strategy_version: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_by?: string | null
          confidence?: number | null
          contact_id?: string | null
          context?: NonNullable<Json>
          conversation_id?: string | null
          created_at?: string
          decision: Database["public"]["Enums"]["automation_decision"]
          flow_run_id?: string | null
          flow_step_id?: string | null
          id?: string
          model?: string | null
          opportunity_id?: string | null
          prompt_version?: string | null
          reason: string
          rules?: NonNullable<Json>
          scheduled_action_id?: string | null
          strategy_id?: string | null
          strategy_name?: string | null
          strategy_version?: number | null
          user_id: string
        }
        Update: {
          blocked_by?: string | null
          confidence?: number | null
          contact_id?: string | null
          context?: NonNullable<Json>
          conversation_id?: string | null
          created_at?: string
          decision?: Database["public"]["Enums"]["automation_decision"]
          flow_run_id?: string | null
          flow_step_id?: string | null
          id?: string
          model?: string | null
          opportunity_id?: string | null
          prompt_version?: string | null
          reason?: string
          rules?: NonNullable<Json>
          scheduled_action_id?: string | null
          strategy_id?: string | null
          strategy_name?: string | null
          strategy_version?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_decisions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_decisions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_decisions_flow_run_id_fkey"
            columns: ["flow_run_id"]
            isOneToOne: false
            referencedRelation: "followup_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_decisions_flow_step_id_fkey"
            columns: ["flow_step_id"]
            isOneToOne: false
            referencedRelation: "followup_flow_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_decisions_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_decisions_scheduled_action_id_fkey"
            columns: ["scheduled_action_id"]
            isOneToOne: false
            referencedRelation: "scheduled_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_decisions_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "message_strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_conditions: {
        Row: {
          audience: string | null
          created_at: string
          discount_percent: number | null
          id: string
          is_active: boolean
          issuance_days: number | null
          notes: string | null
          operator: string
          title: string
          updated_at: string
          user_id: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string | null
          created_at?: string
          discount_percent?: number | null
          id?: string
          is_active?: boolean
          issuance_days?: number | null
          notes?: string | null
          operator: string
          title: string
          updated_at?: string
          user_id?: string
          valid_until?: string | null
        }
        Update: {
          audience?: string | null
          created_at?: string
          discount_percent?: number | null
          id?: string
          is_active?: boolean
          issuance_days?: number | null
          notes?: string | null
          operator?: string
          title?: string
          updated_at?: string
          user_id?: string
          valid_until?: string | null
        }
        Relationships: []
      }
      commitments: {
        Row: {
          commitment_type: string
          confidence: number
          contact_id: string | null
          conversation_id: string | null
          created_at: string
          dedupe_key: string | null
          description: string
          due_at: string | null
          due_window_end: string | null
          id: string
          is_ambiguous: boolean
          opportunity_id: string | null
          responsible: string
          source: string
          source_message_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          commitment_type: string
          confidence?: number
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          description: string
          due_at?: string | null
          due_window_end?: string | null
          id?: string
          is_ambiguous?: boolean
          opportunity_id?: string | null
          responsible: string
          source?: string
          source_message_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          commitment_type?: string
          confidence?: number
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          description?: string
          due_at?: string | null
          due_window_end?: string | null
          id?: string
          is_ambiguous?: boolean
          opportunity_id?: string | null
          responsible?: string
          source?: string
          source_message_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commitments_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitments_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitments_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitments_source_message_id_fkey"
            columns: ["source_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_preferences: {
        Row: {
          automation_allowed: boolean
          contact_id: string
          contact_not_before: string | null
          created_at: string
          do_not_contact: boolean
          do_not_contact_reason: string | null
          do_not_contact_source: string
          max_automations_per_day: number | null
          updated_at: string
          user_id: string
          whatsapp_allowed: boolean
        }
        ComputedFields: never
        Insert: {
          automation_allowed?: boolean
          contact_id: string
          contact_not_before?: string | null
          created_at?: string
          do_not_contact?: boolean
          do_not_contact_reason?: string | null
          do_not_contact_source?: string
          max_automations_per_day?: number | null
          updated_at?: string
          user_id: string
          whatsapp_allowed?: boolean
        }
        Update: {
          automation_allowed?: boolean
          contact_id?: string
          contact_not_before?: string | null
          created_at?: string
          do_not_contact?: boolean
          do_not_contact_reason?: string | null
          do_not_contact_source?: string
          max_automations_per_day?: number | null
          updated_at?: string
          user_id?: string
          whatsapp_allowed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "contact_preferences_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: true
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          created_at: string
          email: string | null
          id: string
          is_archived: boolean
          name: string
          notes: string | null
          phone: string | null
          source: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          is_archived?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          source?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          is_archived?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          source?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      content_assets: {
        Row: {
          body: string | null
          created_at: string
          description: string | null
          duration_seconds: number | null
          filename: string | null
          id: string
          is_active: boolean
          mime_type: string | null
          name: string
          purpose: string | null
          storage_reference: string | null
          tags: string[]
          transcript: string | null
          type: Database["public"]["Enums"]["content_asset_type"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          filename?: string | null
          id?: string
          is_active?: boolean
          mime_type?: string | null
          name: string
          purpose?: string | null
          storage_reference?: string | null
          tags?: string[]
          transcript?: string | null
          type: Database["public"]["Enums"]["content_asset_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          filename?: string | null
          id?: string
          is_active?: boolean
          mime_type?: string | null
          name?: string
          purpose?: string | null
          storage_reference?: string | null
          tags?: string[]
          transcript?: string | null
          type?: Database["public"]["Enums"]["content_asset_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      conversation_control: {
        Row: {
          audio_context_unknown: boolean
          buying_stage: string
          confidence: number | null
          context_updated_at: string | null
          context_version: number
          conversation_id: string
          cooldown_waived_at: string | null
          created_at: string
          decision_reason: string | null
          force_approval_next: boolean
          handoff_at: string | null
          handoff_kind: string | null
          handoff_reason: string | null
          interest_score: number | null
          last_alerted_inbound_at: string | null
          last_analyzed_message_id: string | null
          last_automation_at: string | null
          last_human_message_at: string | null
          last_inbound_at: string | null
          last_stuck_alert_at: string | null
          next_responsible: string
          next_responsible_at: string | null
          next_responsible_reason: string | null
          owner: string
          pressure_factors: NonNullable<Json>
          pressure_score: number
          primary_objection: string | null
          response_probability: number | null
          return_at: string | null
          return_check_at: string | null
          return_mode: string | null
          return_reason: string | null
          return_source: string | null
          sensitive_since_handoff: boolean
          state: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          audio_context_unknown?: boolean
          buying_stage?: string
          confidence?: number | null
          context_updated_at?: string | null
          context_version?: number
          conversation_id: string
          cooldown_waived_at?: string | null
          created_at?: string
          decision_reason?: string | null
          force_approval_next?: boolean
          handoff_at?: string | null
          handoff_kind?: string | null
          handoff_reason?: string | null
          interest_score?: number | null
          last_alerted_inbound_at?: string | null
          last_analyzed_message_id?: string | null
          last_automation_at?: string | null
          last_human_message_at?: string | null
          last_inbound_at?: string | null
          last_stuck_alert_at?: string | null
          next_responsible?: string
          next_responsible_at?: string | null
          next_responsible_reason?: string | null
          owner?: string
          pressure_factors?: NonNullable<Json>
          pressure_score?: number
          primary_objection?: string | null
          response_probability?: number | null
          return_at?: string | null
          return_check_at?: string | null
          return_mode?: string | null
          return_reason?: string | null
          return_source?: string | null
          sensitive_since_handoff?: boolean
          state?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          audio_context_unknown?: boolean
          buying_stage?: string
          confidence?: number | null
          context_updated_at?: string | null
          context_version?: number
          conversation_id?: string
          cooldown_waived_at?: string | null
          created_at?: string
          decision_reason?: string | null
          force_approval_next?: boolean
          handoff_at?: string | null
          handoff_kind?: string | null
          handoff_reason?: string | null
          interest_score?: number | null
          last_alerted_inbound_at?: string | null
          last_analyzed_message_id?: string | null
          last_automation_at?: string | null
          last_human_message_at?: string | null
          last_inbound_at?: string | null
          last_stuck_alert_at?: string | null
          next_responsible?: string
          next_responsible_at?: string | null
          next_responsible_reason?: string | null
          owner?: string
          pressure_factors?: NonNullable<Json>
          pressure_score?: number
          primary_objection?: string | null
          response_probability?: number | null
          return_at?: string | null
          return_check_at?: string | null
          return_mode?: string | null
          return_reason?: string | null
          return_source?: string | null
          sensitive_since_handoff?: boolean
          state?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_control_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_insights: {
        Row: {
          confidence: number
          contact_id: string
          content: string
          conversation_id: string | null
          created_at: string
          dedupe_key: string | null
          id: string
          insight_type: string
          metadata: NonNullable<Json>
          opportunity_id: string | null
          source: Database["public"]["Enums"]["memory_source"]
          source_message_id: string | null
          status: Database["public"]["Enums"]["insight_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          confidence?: number
          contact_id: string
          content: string
          conversation_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          id?: string
          insight_type: string
          metadata?: NonNullable<Json>
          opportunity_id?: string | null
          source?: Database["public"]["Enums"]["memory_source"]
          source_message_id?: string | null
          status?: Database["public"]["Enums"]["insight_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          confidence?: number
          contact_id?: string
          content?: string
          conversation_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          id?: string
          insight_type?: string
          metadata?: NonNullable<Json>
          opportunity_id?: string | null
          source?: Database["public"]["Enums"]["memory_source"]
          source_message_id?: string | null
          status?: Database["public"]["Enums"]["insight_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_insights_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_insights_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_insights_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_insights_source_message_id_fkey"
            columns: ["source_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          contact_id: string | null
          created_at: string
          display_name: string | null
          external_chat_id: string
          id: string
          is_archived: boolean
          last_message_at: string | null
          last_message_preview: string | null
          metadata: NonNullable<Json>
          phone_number: string | null
          unread_count: number
          updated_at: string
          user_id: string
          whatsapp_connection_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          display_name?: string | null
          external_chat_id: string
          id?: string
          is_archived?: boolean
          last_message_at?: string | null
          last_message_preview?: string | null
          metadata?: NonNullable<Json>
          phone_number?: string | null
          unread_count?: number
          updated_at?: string
          user_id: string
          whatsapp_connection_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          display_name?: string | null
          external_chat_id?: string
          id?: string
          is_archived?: boolean
          last_message_at?: string | null
          last_message_preview?: string | null
          metadata?: NonNullable<Json>
          phone_number?: string | null
          unread_count?: number
          updated_at?: string
          user_id?: string
          whatsapp_connection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_memory: {
        Row: {
          analysis_status: string
          competitors: NonNullable<Json>
          confidence: number
          contact_id: string
          created_at: string
          current_summary: string | null
          customer_commitments: NonNullable<Json>
          customer_intent: string
          deal_stage: string
          decision_factors: NonNullable<Json>
          decision_maker: string | null
          do_not_contact: boolean
          field_sources: NonNullable<Json>
          id: string
          important_dates: NonNullable<Json>
          interest_level: string
          last_analyzed_at: string | null
          last_analyzed_message_id: string | null
          last_error: string | null
          main_objections: NonNullable<Json>
          message_cursor_at: string | null
          message_cursor_id: string | null
          model: string | null
          next_step_detected: string | null
          opportunity_id: string | null
          pending_information: NonNullable<Json>
          products_or_services: NonNullable<Json>
          prompt_version: string | null
          quoted_lives: number | null
          quoted_operator: string | null
          quoted_plan: string | null
          quoted_value: number | null
          relevant_values: NonNullable<Json>
          seller_commitments: NonNullable<Json>
          sentiment: string
          temperature: string
          temperature_reason: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analysis_status?: string
          competitors?: NonNullable<Json>
          confidence?: number
          contact_id: string
          created_at?: string
          current_summary?: string | null
          customer_commitments?: NonNullable<Json>
          customer_intent?: string
          deal_stage?: string
          decision_factors?: NonNullable<Json>
          decision_maker?: string | null
          do_not_contact?: boolean
          field_sources?: NonNullable<Json>
          id?: string
          important_dates?: NonNullable<Json>
          interest_level?: string
          last_analyzed_at?: string | null
          last_analyzed_message_id?: string | null
          last_error?: string | null
          main_objections?: NonNullable<Json>
          message_cursor_at?: string | null
          message_cursor_id?: string | null
          model?: string | null
          next_step_detected?: string | null
          opportunity_id?: string | null
          pending_information?: NonNullable<Json>
          products_or_services?: NonNullable<Json>
          prompt_version?: string | null
          quoted_lives?: number | null
          quoted_operator?: string | null
          quoted_plan?: string | null
          quoted_value?: number | null
          relevant_values?: NonNullable<Json>
          seller_commitments?: NonNullable<Json>
          sentiment?: string
          temperature?: string
          temperature_reason?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          analysis_status?: string
          competitors?: NonNullable<Json>
          confidence?: number
          contact_id?: string
          created_at?: string
          current_summary?: string | null
          customer_commitments?: NonNullable<Json>
          customer_intent?: string
          deal_stage?: string
          decision_factors?: NonNullable<Json>
          decision_maker?: string | null
          do_not_contact?: boolean
          field_sources?: NonNullable<Json>
          id?: string
          important_dates?: NonNullable<Json>
          interest_level?: string
          last_analyzed_at?: string | null
          last_analyzed_message_id?: string | null
          last_error?: string | null
          main_objections?: NonNullable<Json>
          message_cursor_at?: string | null
          message_cursor_id?: string | null
          model?: string | null
          next_step_detected?: string | null
          opportunity_id?: string | null
          pending_information?: NonNullable<Json>
          products_or_services?: NonNullable<Json>
          prompt_version?: string | null
          quoted_lives?: number | null
          quoted_operator?: string | null
          quoted_plan?: string | null
          quoted_value?: number | null
          relevant_values?: NonNullable<Json>
          seller_commitments?: NonNullable<Json>
          sentiment?: string
          temperature?: string
          temperature_reason?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_memory_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memory_last_analyzed_message_id_fkey"
            columns: ["last_analyzed_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memory_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_flow_steps: {
        Row: {
          action_type: Database["public"]["Enums"]["followup_action_type"]
          asset_id: string | null
          content: string | null
          content_mode: Database["public"]["Enums"]["followup_content_mode"]
          created_at: string
          delay_unit: Database["public"]["Enums"]["followup_delay_unit"]
          delay_value: number
          flow_id: string
          id: string
          media_filename: string | null
          media_mime_type: string | null
          media_reference: string | null
          objective: string | null
          position: number
          preferred_time_end: string | null
          preferred_time_start: string | null
          strategy_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type?: Database["public"]["Enums"]["followup_action_type"]
          asset_id?: string | null
          content?: string | null
          content_mode?: Database["public"]["Enums"]["followup_content_mode"]
          created_at?: string
          delay_unit?: Database["public"]["Enums"]["followup_delay_unit"]
          delay_value?: number
          flow_id: string
          id?: string
          media_filename?: string | null
          media_mime_type?: string | null
          media_reference?: string | null
          objective?: string | null
          position: number
          preferred_time_end?: string | null
          preferred_time_start?: string | null
          strategy_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          action_type?: Database["public"]["Enums"]["followup_action_type"]
          asset_id?: string | null
          content?: string | null
          content_mode?: Database["public"]["Enums"]["followup_content_mode"]
          created_at?: string
          delay_unit?: Database["public"]["Enums"]["followup_delay_unit"]
          delay_value?: number
          flow_id?: string
          id?: string
          media_filename?: string | null
          media_mime_type?: string | null
          media_reference?: string | null
          objective?: string | null
          position?: number
          preferred_time_end?: string | null
          preferred_time_start?: string | null
          strategy_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_flow_steps_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "content_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_flow_steps_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "followup_flows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_flow_steps_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "message_strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_flows: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          kind: string
          name: string
          policy_key: string | null
          stop_on_reply: boolean
          updated_at: string
          user_id: string
          window_end: string | null
          window_start: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          name: string
          policy_key?: string | null
          stop_on_reply?: boolean
          updated_at?: string
          user_id: string
          window_end?: string | null
          window_start?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          policy_key?: string | null
          stop_on_reply?: boolean
          updated_at?: string
          user_id?: string
          window_end?: string | null
          window_start?: string | null
        }
        Relationships: []
      }
      followup_runs: {
        Row: {
          completed_at: string | null
          contact_id: string
          contacts_done: number
          conversation_id: string
          created_at: string
          current_step_id: string | null
          deadline_at: string | null
          evaluation_lease_until: string | null
          evaluation_token: string | null
          flow_id: string
          id: string
          last_contact_accepted_at: string | null
          next_contact_at: string | null
          next_contact_reason: string | null
          next_contact_responsible: string | null
          next_evaluation_at: string | null
          opportunity_id: string | null
          paused_at: string | null
          policy_activated_at: string | null
          policy_key: string | null
          policy_version: number | null
          post_quote_context_note: string | null
          smart_state: string | null
          started_at: string
          status: Database["public"]["Enums"]["followup_run_status"]
          stop_reason: string | null
          stopped_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          contact_id: string
          contacts_done?: number
          conversation_id: string
          created_at?: string
          current_step_id?: string | null
          deadline_at?: string | null
          evaluation_lease_until?: string | null
          evaluation_token?: string | null
          flow_id: string
          id?: string
          last_contact_accepted_at?: string | null
          next_contact_at?: string | null
          next_contact_reason?: string | null
          next_contact_responsible?: string | null
          next_evaluation_at?: string | null
          opportunity_id?: string | null
          paused_at?: string | null
          policy_activated_at?: string | null
          policy_key?: string | null
          policy_version?: number | null
          post_quote_context_note?: string | null
          smart_state?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["followup_run_status"]
          stop_reason?: string | null
          stopped_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          contact_id?: string
          contacts_done?: number
          conversation_id?: string
          created_at?: string
          current_step_id?: string | null
          deadline_at?: string | null
          evaluation_lease_until?: string | null
          evaluation_token?: string | null
          flow_id?: string
          id?: string
          last_contact_accepted_at?: string | null
          next_contact_at?: string | null
          next_contact_reason?: string | null
          next_contact_responsible?: string | null
          next_evaluation_at?: string | null
          opportunity_id?: string | null
          paused_at?: string | null
          policy_activated_at?: string | null
          policy_key?: string | null
          policy_version?: number | null
          post_quote_context_note?: string | null
          smart_state?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["followup_run_status"]
          stop_reason?: string | null
          stopped_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_runs_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_runs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_runs_current_step_id_fkey"
            columns: ["current_step_id"]
            isOneToOne: false
            referencedRelation: "followup_flow_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_runs_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "followup_flows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_runs_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      message_drafts: {
        Row: {
          approved_at: string | null
          asset_rationale: string | null
          contact_id: string | null
          context_snapshot: NonNullable<Json>
          conversation_id: string | null
          created_at: string
          edited_content: string | null
          generated_content: string
          id: string
          is_preview: boolean
          message_id: string | null
          model: string | null
          opportunity_id: string | null
          original_content: string
          prompt_version: string | null
          rejection_reason: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["draft_status"]
          strategy_id: string | null
          strategy_name: string | null
          strategy_version: number | null
          suggested_asset_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          asset_rationale?: string | null
          contact_id?: string | null
          context_snapshot?: NonNullable<Json>
          conversation_id?: string | null
          created_at?: string
          edited_content?: string | null
          generated_content: string
          id?: string
          is_preview?: boolean
          message_id?: string | null
          model?: string | null
          opportunity_id?: string | null
          original_content: string
          prompt_version?: string | null
          rejection_reason?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["draft_status"]
          strategy_id?: string | null
          strategy_name?: string | null
          strategy_version?: number | null
          suggested_asset_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          asset_rationale?: string | null
          contact_id?: string | null
          context_snapshot?: NonNullable<Json>
          conversation_id?: string | null
          created_at?: string
          edited_content?: string | null
          generated_content?: string
          id?: string
          is_preview?: boolean
          message_id?: string | null
          model?: string | null
          opportunity_id?: string | null
          original_content?: string
          prompt_version?: string | null
          rejection_reason?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["draft_status"]
          strategy_id?: string | null
          strategy_name?: string | null
          strategy_version?: number | null
          suggested_asset_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_drafts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_drafts_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_drafts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_drafts_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_drafts_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "message_strategies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_drafts_suggested_asset_id_fkey"
            columns: ["suggested_asset_id"]
            isOneToOne: false
            referencedRelation: "content_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      message_strategies: {
        Row: {
          allowed_asset_types: Database["public"]["Enums"]["content_asset_type"][]
          allowed_assets: string[]
          autonomy_mode: Database["public"]["Enums"]["strategy_autonomy"]
          channel: string
          created_at: string
          forbidden_behaviors: string[]
          id: string
          instructions: string | null
          is_active: boolean
          max_length: number
          name: string
          objective: string
          should_avoid: string | null
          should_mention: string | null
          tone: string
          updated_at: string
          user_id: string
          version: number
          when_to_use: string | null
        }
        ComputedFields: never
        Insert: {
          allowed_asset_types?: Database["public"]["Enums"]["content_asset_type"][]
          allowed_assets?: string[]
          autonomy_mode?: Database["public"]["Enums"]["strategy_autonomy"]
          channel?: string
          created_at?: string
          forbidden_behaviors?: string[]
          id?: string
          instructions?: string | null
          is_active?: boolean
          max_length?: number
          name: string
          objective: string
          should_avoid?: string | null
          should_mention?: string | null
          tone?: string
          updated_at?: string
          user_id: string
          version?: number
          when_to_use?: string | null
        }
        Update: {
          allowed_asset_types?: Database["public"]["Enums"]["content_asset_type"][]
          allowed_assets?: string[]
          autonomy_mode?: Database["public"]["Enums"]["strategy_autonomy"]
          channel?: string
          created_at?: string
          forbidden_behaviors?: string[]
          id?: string
          instructions?: string | null
          is_active?: boolean
          max_length?: number
          name?: string
          objective?: string
          should_avoid?: string | null
          should_mention?: string | null
          tone?: string
          updated_at?: string
          user_id?: string
          version?: number
          when_to_use?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          contact_id: string | null
          conversation_id: string
          created_at: string
          delivered_at: string | null
          direction: Database["public"]["Enums"]["message_direction"]
          external_message_id: string | null
          id: string
          media_duration: number | null
          media_filename: string | null
          media_mime_type: string | null
          media_url: string | null
          message_type: Database["public"]["Enums"]["message_type"]
          metadata: NonNullable<Json>
          read_at: string | null
          recipient_phone: string | null
          sender_phone: string | null
          sent_at: string
          status: Database["public"]["Enums"]["message_status"]
          text_content: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          conversation_id: string
          created_at?: string
          delivered_at?: string | null
          direction: Database["public"]["Enums"]["message_direction"]
          external_message_id?: string | null
          id?: string
          media_duration?: number | null
          media_filename?: string | null
          media_mime_type?: string | null
          media_url?: string | null
          message_type?: Database["public"]["Enums"]["message_type"]
          metadata?: NonNullable<Json>
          read_at?: string | null
          recipient_phone?: string | null
          sender_phone?: string | null
          sent_at?: string
          status?: Database["public"]["Enums"]["message_status"]
          text_content?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          contact_id?: string | null
          conversation_id?: string
          created_at?: string
          delivered_at?: string | null
          direction?: Database["public"]["Enums"]["message_direction"]
          external_message_id?: string | null
          id?: string
          media_duration?: number | null
          media_filename?: string | null
          media_mime_type?: string | null
          media_url?: string | null
          message_type?: Database["public"]["Enums"]["message_type"]
          metadata?: NonNullable<Json>
          read_at?: string | null
          recipient_phone?: string | null
          sender_phone?: string | null
          sent_at?: string
          status?: Database["public"]["Enums"]["message_status"]
          text_content?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunities: {
        Row: {
          contact_id: string
          created_at: string
          estimated_value: number | null
          id: string
          next_action_at: string | null
          next_action_description: string | null
          notes: string | null
          pipeline_stage_id: string
          post_quote_next_at: string | null
          post_quote_next_reason: string | null
          post_quote_run_id: string | null
          post_sale_due_on: string | null
          post_sale_effective_on: string | null
          post_sale_note: string | null
          post_sale_stage: string | null
          post_sale_version: number
          status: Database["public"]["Enums"]["opportunity_status"]
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          created_at?: string
          estimated_value?: number | null
          id?: string
          next_action_at?: string | null
          next_action_description?: string | null
          notes?: string | null
          pipeline_stage_id: string
          post_quote_next_at?: string | null
          post_quote_next_reason?: string | null
          post_quote_run_id?: string | null
          post_sale_due_on?: string | null
          post_sale_effective_on?: string | null
          post_sale_note?: string | null
          post_sale_stage?: string | null
          post_sale_version?: number
          status?: Database["public"]["Enums"]["opportunity_status"]
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          estimated_value?: number | null
          id?: string
          next_action_at?: string | null
          next_action_description?: string | null
          notes?: string | null
          pipeline_stage_id?: string
          post_quote_next_at?: string | null
          post_quote_next_reason?: string | null
          post_quote_run_id?: string | null
          post_sale_due_on?: string | null
          post_sale_effective_on?: string | null
          post_sale_note?: string | null
          post_sale_stage?: string | null
          post_sale_version?: number
          status?: Database["public"]["Enums"]["opportunity_status"]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_pipeline_stage_id_fkey"
            columns: ["pipeline_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_alerts: {
        Row: {
          attempts: number
          body: string
          contact_id: string | null
          conversation_id: string | null
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          last_error: string | null
          send_after: string
          sent_at: string | null
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body: string
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          dedupe_key: string
          id?: string
          kind: string
          last_error?: string | null
          send_after?: string
          sent_at?: string | null
          status?: string
          title: string
          user_id: string
        }
        Update: {
          attempts?: number
          body?: string
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          dedupe_key?: string
          id?: string
          kind?: string
          last_error?: string | null
          send_after?: string
          sent_at?: string | null
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      pipeline_stages: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          position?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      scheduled_actions: {
        Row: {
          action_type: Database["public"]["Enums"]["followup_action_type"]
          analyzed_message_ids: NonNullable<Json>
          analyzed_through_at: string | null
          attempts: number
          cancel_on_reply: boolean
          contact_id: string | null
          content: string | null
          content_mode: Database["public"]["Enums"]["followup_content_mode"]
          context_version: number | null
          conversation_id: string
          created_at: string
          decision_reason: string | null
          dispatch_approved_at: string | null
          draft_id: string | null
          executed_at: string | null
          external_message_id: string | null
          flow_run_id: string | null
          flow_step_id: string | null
          generated_at: string | null
          id: string
          idempotency_key: string
          last_error: string | null
          logical_contact: number | null
          media_filename: string | null
          media_mime_type: string | null
          media_reference: string | null
          message_id: string | null
          opportunity_id: string | null
          requires_approval: boolean
          scheduled_for: string
          send_started_at: string | null
          send_state: string | null
          simulated_at: string | null
          smart_strategy: string | null
          status: Database["public"]["Enums"]["scheduled_action_status"]
          strategy_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type?: Database["public"]["Enums"]["followup_action_type"]
          analyzed_message_ids?: NonNullable<Json>
          analyzed_through_at?: string | null
          attempts?: number
          cancel_on_reply?: boolean
          contact_id?: string | null
          content?: string | null
          content_mode?: Database["public"]["Enums"]["followup_content_mode"]
          context_version?: number | null
          conversation_id: string
          created_at?: string
          decision_reason?: string | null
          dispatch_approved_at?: string | null
          draft_id?: string | null
          executed_at?: string | null
          external_message_id?: string | null
          flow_run_id?: string | null
          flow_step_id?: string | null
          generated_at?: string | null
          id?: string
          idempotency_key: string
          last_error?: string | null
          logical_contact?: number | null
          media_filename?: string | null
          media_mime_type?: string | null
          media_reference?: string | null
          message_id?: string | null
          opportunity_id?: string | null
          requires_approval?: boolean
          scheduled_for: string
          send_started_at?: string | null
          send_state?: string | null
          simulated_at?: string | null
          smart_strategy?: string | null
          status?: Database["public"]["Enums"]["scheduled_action_status"]
          strategy_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          action_type?: Database["public"]["Enums"]["followup_action_type"]
          analyzed_message_ids?: NonNullable<Json>
          analyzed_through_at?: string | null
          attempts?: number
          cancel_on_reply?: boolean
          contact_id?: string | null
          content?: string | null
          content_mode?: Database["public"]["Enums"]["followup_content_mode"]
          context_version?: number | null
          conversation_id?: string
          created_at?: string
          decision_reason?: string | null
          dispatch_approved_at?: string | null
          draft_id?: string | null
          executed_at?: string | null
          external_message_id?: string | null
          flow_run_id?: string | null
          flow_step_id?: string | null
          generated_at?: string | null
          id?: string
          idempotency_key?: string
          last_error?: string | null
          logical_contact?: number | null
          media_filename?: string | null
          media_mime_type?: string | null
          media_reference?: string | null
          message_id?: string | null
          opportunity_id?: string | null
          requires_approval?: boolean
          scheduled_for?: string
          send_started_at?: string | null
          send_state?: string | null
          simulated_at?: string | null
          smart_strategy?: string | null
          status?: Database["public"]["Enums"]["scheduled_action_status"]
          strategy_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_actions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_actions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_actions_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "message_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_actions_flow_run_id_fkey"
            columns: ["flow_run_id"]
            isOneToOne: false
            referencedRelation: "followup_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_actions_flow_step_id_fkey"
            columns: ["flow_step_id"]
            isOneToOne: false
            referencedRelation: "followup_flow_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_actions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_actions_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_actions_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "message_strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      smart_flow_configs: {
        Row: {
          allowed_media: string[]
          allowed_strategies: string[]
          autonomy: string
          completion_criteria: string | null
          confidence_min: number
          created_at: string
          flow_id: string
          goal: string
          handoff_situations: string[]
          max_actions_per_week: number
          max_duration_days: number
          max_pressure: number
          min_hours_between_actions: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed_media?: string[]
          allowed_strategies?: string[]
          autonomy?: string
          completion_criteria?: string | null
          confidence_min?: number
          created_at?: string
          flow_id: string
          goal: string
          handoff_situations?: string[]
          max_actions_per_week?: number
          max_duration_days?: number
          max_pressure?: number
          min_hours_between_actions?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          allowed_media?: string[]
          allowed_strategies?: string[]
          autonomy?: string
          completion_criteria?: string | null
          confidence_min?: number
          created_at?: string
          flow_id?: string
          goal?: string
          handoff_situations?: string[]
          max_actions_per_week?: number
          max_duration_days?: number
          max_pressure?: number
          min_hours_between_actions?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "smart_flow_configs_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: true
            referencedRelation: "followup_flows"
            referencedColumns: ["id"]
          },
        ]
      }
      smart_strategy_usage: {
        Row: {
          channel: string
          contact_id: string | null
          content_preview: string | null
          conversation_id: string | null
          created_at: string
          flow_run_id: string | null
          got_reply: boolean
          id: string
          message_id: string | null
          outcome: string
          reply_after_minutes: number | null
          scheduled_action_id: string | null
          sentiment_after: string | null
          strategy: string
          updated_at: string
          used_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          contact_id?: string | null
          content_preview?: string | null
          conversation_id?: string | null
          created_at?: string
          flow_run_id?: string | null
          got_reply?: boolean
          id?: string
          message_id?: string | null
          outcome?: string
          reply_after_minutes?: number | null
          scheduled_action_id?: string | null
          sentiment_after?: string | null
          strategy: string
          updated_at?: string
          used_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          contact_id?: string | null
          content_preview?: string | null
          conversation_id?: string | null
          created_at?: string
          flow_run_id?: string | null
          got_reply?: boolean
          id?: string
          message_id?: string | null
          outcome?: string
          reply_after_minutes?: number | null
          scheduled_action_id?: string | null
          sentiment_after?: string | null
          strategy?: string
          updated_at?: string
          used_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "smart_strategy_usage_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "smart_strategy_usage_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "smart_strategy_usage_flow_run_id_fkey"
            columns: ["flow_run_id"]
            isOneToOne: false
            referencedRelation: "followup_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "smart_strategy_usage_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "smart_strategy_usage_scheduled_action_id_fkey"
            columns: ["scheduled_action_id"]
            isOneToOne: false
            referencedRelation: "scheduled_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      timeline_events: {
        Row: {
          contact_id: string | null
          created_at: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          opportunity_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          opportunity_id?: string | null
          user_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          opportunity_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timeline_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_events_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      user_settings: {
        Row: {
          active_conversation_minutes: number
          alert_phone: string | null
          alert_waiting_minutes: number
          automation_paused: boolean
          automation_paused_at: string | null
          confidence_approval_min: number
          confidence_auto_min: number
          conversation_cooldown_minutes: number
          created_at: string
          manual_message_cooldown_minutes: number
          max_automations_per_day: number
          max_flow_automations_per_day: number
          notify_approvals: boolean
          notify_attention: boolean
          notify_failures: boolean
          pause_automation_on_handoff: boolean
          require_approval_all: boolean
          send_window_end: string
          send_window_start: string
          test_mode: boolean
          test_mode_allowlist: string[]
          test_mode_phone: string | null
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_conversation_minutes?: number
          alert_phone?: string | null
          alert_waiting_minutes?: number
          automation_paused?: boolean
          automation_paused_at?: string | null
          confidence_approval_min?: number
          confidence_auto_min?: number
          conversation_cooldown_minutes?: number
          created_at?: string
          manual_message_cooldown_minutes?: number
          max_automations_per_day?: number
          max_flow_automations_per_day?: number
          notify_approvals?: boolean
          notify_attention?: boolean
          notify_failures?: boolean
          pause_automation_on_handoff?: boolean
          require_approval_all?: boolean
          send_window_end?: string
          send_window_start?: string
          test_mode?: boolean
          test_mode_allowlist?: string[]
          test_mode_phone?: string | null
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active_conversation_minutes?: number
          alert_phone?: string | null
          alert_waiting_minutes?: number
          automation_paused?: boolean
          automation_paused_at?: string | null
          confidence_approval_min?: number
          confidence_auto_min?: number
          conversation_cooldown_minutes?: number
          created_at?: string
          manual_message_cooldown_minutes?: number
          max_automations_per_day?: number
          max_flow_automations_per_day?: number
          notify_approvals?: boolean
          notify_attention?: boolean
          notify_failures?: boolean
          pause_automation_on_handoff?: boolean
          require_approval_all?: boolean
          send_window_end?: string
          send_window_start?: string
          test_mode?: boolean
          test_mode_allowlist?: string[]
          test_mode_phone?: string | null
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_connections: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          instance_identifier: string | null
          last_connected_at: string | null
          last_error: string | null
          last_event_at: string | null
          last_sync_status: string | null
          last_synced_at: string | null
          metadata: NonNullable<Json>
          phone_number: string | null
          provider: string
          status: Database["public"]["Enums"]["whatsapp_connection_status"]
          updated_at: string
          user_id: string
          webhook_secret: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id?: string
          instance_identifier?: string | null
          last_connected_at?: string | null
          last_error?: string | null
          last_event_at?: string | null
          last_sync_status?: string | null
          last_synced_at?: string | null
          metadata?: NonNullable<Json>
          phone_number?: string | null
          provider?: string
          status?: Database["public"]["Enums"]["whatsapp_connection_status"]
          updated_at?: string
          user_id: string
          webhook_secret?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          instance_identifier?: string | null
          last_connected_at?: string | null
          last_error?: string | null
          last_event_at?: string | null
          last_sync_status?: string | null
          last_synced_at?: string | null
          metadata?: NonNullable<Json>
          phone_number?: string | null
          provider?: string
          status?: Database["public"]["Enums"]["whatsapp_connection_status"]
          updated_at?: string
          user_id?: string
          webhook_secret?: string
        }
        Relationships: []
      }
      whatsapp_credentials: {
        Row: {
          base_url: string
          connection_id: string
          created_at: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_url: string
          connection_id: string
          created_at?: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          base_url?: string
          connection_id?: string
          created_at?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_credentials_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_post_quote_contact: {
        Args: {
          p_action: string
          p_at: string
          p_message: string
          p_next: string
          p_reason: string
        }
        Returns: boolean
      }
      adopt_legacy_post_quote_run: {
        Args: {
          p_expected_done: number
          p_expected_updated_at: string
          p_min_started: string
          p_next: string
          p_now: string
          p_opportunity: string
          p_reason: string
          p_responsible: string
          p_run: string
          p_smart_state: string
          p_stage: string
          p_status: string
          p_title: string
          p_user: string
        }
        Returns: Json
      }
      analytics_flows: { Args: { _from: string; _to: string }; Returns: Json }
      analytics_funnel: { Args: { _from: string; _to: string }; Returns: Json }
      analytics_health: { Args: Record<PropertyKey, never>; Returns: Json }
      analytics_overview: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      analytics_strategies: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      begin_automation_dispatch: {
        Args: { p_action: string; p_message: string; p_user: string }
        Returns: boolean
      }
      patch_conversation_control: {
        Args: { p_bump?: boolean; p_conversation: string; p_patch: Json }
        Returns: undefined
      }
      schedule_smart_action: { Args: { p_action: Json }; Returns: string }
    }
    Enums: {
      ai_job_status: "pending" | "processing" | "done" | "failed"
      attention_priority: "critical" | "high" | "medium" | "low"
      attention_status: "open" | "snoozed" | "resolved" | "dismissed"
      automation_decision:
        | "allowed"
        | "blocked"
        | "deferred"
        | "simulated"
        | "approval_required"
        | "handoff"
      content_asset_type: "text" | "audio" | "image" | "document"
      draft_status: "generated" | "edited" | "approved" | "rejected" | "sent"
      followup_action_type: "text_message" | "audio" | "image" | "document"
      followup_content_mode:
        | "fixed_content"
        | "ai_generated"
        | "asset_selection"
        | "human_required"
      followup_delay_unit: "minutes" | "hours" | "days"
      followup_run_status:
        | "active"
        | "paused"
        | "stopped"
        | "completed"
        | "cancelled"
        | "failed"
      insight_status: "open" | "accepted" | "dismissed"
      memory_source: "ai" | "human" | "system"
      message_direction: "inbound" | "outbound"
      message_status:
        | "pending"
        | "sent"
        | "delivered"
        | "read"
        | "failed"
        | "received"
      message_type:
        | "text"
        | "audio"
        | "image"
        | "document"
        | "video"
        | "unsupported"
      opportunity_status: "open" | "won" | "lost" | "archived"
      scheduled_action_status:
        | "scheduled"
        | "processing"
        | "sent"
        | "cancelled"
        | "failed"
        | "skipped"
        | "blocked"
        | "simulated"
        | "needs_approval"
        | "stale"
      strategy_autonomy: "manual" | "approval_required" | "automatic"
      whatsapp_connection_status:
        | "not_configured"
        | "disconnected"
        | "connecting"
        | "connected"
        | "error"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      ai_job_status: ["pending", "processing", "done", "failed"],
      attention_priority: ["critical", "high", "medium", "low"],
      attention_status: ["open", "snoozed", "resolved", "dismissed"],
      automation_decision: [
        "allowed",
        "blocked",
        "deferred",
        "simulated",
        "approval_required",
        "handoff",
      ],
      content_asset_type: ["text", "audio", "image", "document"],
      draft_status: ["generated", "edited", "approved", "rejected", "sent"],
      followup_action_type: ["text_message", "audio", "image", "document"],
      followup_content_mode: [
        "fixed_content",
        "ai_generated",
        "asset_selection",
        "human_required",
      ],
      followup_delay_unit: ["minutes", "hours", "days"],
      followup_run_status: [
        "active",
        "paused",
        "stopped",
        "completed",
        "cancelled",
        "failed",
      ],
      insight_status: ["open", "accepted", "dismissed"],
      memory_source: ["ai", "human", "system"],
      message_direction: ["inbound", "outbound"],
      message_status: [
        "pending",
        "sent",
        "delivered",
        "read",
        "failed",
        "received",
      ],
      message_type: [
        "text",
        "audio",
        "image",
        "document",
        "video",
        "unsupported",
      ],
      opportunity_status: ["open", "won", "lost", "archived"],
      scheduled_action_status: [
        "scheduled",
        "processing",
        "sent",
        "cancelled",
        "failed",
        "skipped",
        "blocked",
        "simulated",
        "needs_approval",
        "stale",
      ],
      strategy_autonomy: ["manual", "approval_required", "automatic"],
      whatsapp_connection_status: [
        "not_configured",
        "disconnected",
        "connecting",
        "connected",
        "error",
      ],
    },
  },
} as const
