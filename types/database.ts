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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          detail: Json
          id: number
          target_user_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          detail?: Json
          id?: never
          target_user_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          detail?: Json
          id?: never
          target_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_generations: {
        Row: {
          block_id: string
          cost_krw: number
          created_at: string
          error_code: string | null
          finished_at: string | null
          id: string
          input: Json
          input_tokens: number
          is_featured: boolean
          is_saved: boolean
          model: string | null
          output: Json | null
          output_tokens: number
          post_id: string | null
          source_hash: string
          status: string
          user_id: string | null
        }
        Insert: {
          block_id: string
          cost_krw?: number
          created_at?: string
          error_code?: string | null
          finished_at?: string | null
          id?: string
          input?: Json
          input_tokens?: number
          is_featured?: boolean
          is_saved?: boolean
          model?: string | null
          output?: Json | null
          output_tokens?: number
          post_id?: string | null
          source_hash: string
          status?: string
          user_id?: string | null
        }
        Update: {
          block_id?: string
          cost_krw?: number
          created_at?: string
          error_code?: string | null
          finished_at?: string | null
          id?: string
          input?: Json
          input_tokens?: number
          is_featured?: boolean
          is_saved?: boolean
          model?: string | null
          output?: Json | null
          output_tokens?: number
          post_id?: string | null
          source_hash?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_generations_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_generations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          created_at: string
          file_name: string
          id: string
          mime_type: string
          post_id: string | null
          size_bytes: number
          storage_path: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          mime_type: string
          post_id?: string | null
          size_bytes: number
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string
          post_id?: string | null
          size_bytes?: number
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attachments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          deleted_at: string | null
          depth: number
          hidden_at: string | null
          id: string
          parent_id: string | null
          post_id: string
          score: number
          updated_at: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          deleted_at?: string | null
          depth?: number
          hidden_at?: string | null
          id?: string
          parent_id?: string | null
          post_id: string
          score?: number
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          deleted_at?: string | null
          depth?: number
          hidden_at?: string | null
          id?: string
          parent_id?: string | null
          post_id?: string
          score?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      guardian_consents: {
        Row: {
          consented_at: string | null
          created_at: string
          expires_at: string
          guardian_email: string
          id: string
          profile_id: string
          revoked_at: string | null
          token_hash: string
        }
        Insert: {
          consented_at?: string | null
          created_at?: string
          expires_at: string
          guardian_email: string
          id?: string
          profile_id: string
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          consented_at?: string | null
          created_at?: string
          expires_at?: string
          guardian_email?: string
          id?: string
          profile_id?: string
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "guardian_consents_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_contest_participants: {
        Row: {
          added_at: string
          contest_id: number
          user_id: string
        }
        Insert: {
          added_at?: string
          contest_id: number
          user_id: string
        }
        Update: {
          added_at?: string
          contest_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "judge_contest_participants_contest_id_fkey"
            columns: ["contest_id"]
            isOneToOne: false
            referencedRelation: "judge_contests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "judge_contest_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_contest_problems: {
        Row: {
          contest_id: number
          label: string
          problem_id: number
          sort_order: number
        }
        Insert: {
          contest_id: number
          label: string
          problem_id: number
          sort_order?: number
        }
        Update: {
          contest_id?: number
          label?: string
          problem_id?: number
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "judge_contest_problems_contest_id_fkey"
            columns: ["contest_id"]
            isOneToOne: false
            referencedRelation: "judge_contests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "judge_contest_problems_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "judge_problem_stats"
            referencedColumns: ["problem_id"]
          },
          {
            foreignKeyName: "judge_contest_problems_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "judge_problems"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_contests: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          end_at: string
          id: number
          is_public: boolean
          start_at: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string
          end_at: string
          id?: never
          is_public?: boolean
          start_at: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          end_at?: string
          id?: never
          is_public?: boolean
          start_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "judge_contests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_problems: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          difficulty: number
          id: number
          input_format: string
          is_public: boolean
          memory_limit_kb: number
          output_format: string
          time_limit_ms: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          difficulty?: number
          id?: number
          input_format?: string
          is_public?: boolean
          memory_limit_kb?: number
          output_format?: string
          time_limit_ms?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          difficulty?: number
          id?: number
          input_format?: string
          is_public?: boolean
          memory_limit_kb?: number
          output_format?: string
          time_limit_ms?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "judge_problems_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_solves: {
        Row: {
          first_solved_at: string
          problem_id: number
          submission_id: string | null
          user_id: string
          xp_awarded: number
        }
        Insert: {
          first_solved_at?: string
          problem_id: number
          submission_id?: string | null
          user_id: string
          xp_awarded: number
        }
        Update: {
          first_solved_at?: string
          problem_id?: number
          submission_id?: string | null
          user_id?: string
          xp_awarded?: number
        }
        Relationships: [
          {
            foreignKeyName: "judge_solves_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "judge_problem_stats"
            referencedColumns: ["problem_id"]
          },
          {
            foreignKeyName: "judge_solves_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "judge_problems"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "judge_solves_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "judge_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "judge_solves_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "judge_submissions_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "judge_solves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_submissions: {
        Row: {
          claimed_at: string | null
          contest_id: number | null
          created_at: string
          error_message: string | null
          id: string
          judge_attempts: number
          judged_at: string | null
          language: string
          memory_kb: number | null
          problem_id: number
          source_code: string
          status: string
          time_ms: number | null
          user_id: string
        }
        Insert: {
          claimed_at?: string | null
          contest_id?: number | null
          created_at?: string
          error_message?: string | null
          id?: string
          judge_attempts?: number
          judged_at?: string | null
          language?: string
          memory_kb?: number | null
          problem_id: number
          source_code: string
          status?: string
          time_ms?: number | null
          user_id: string
        }
        Update: {
          claimed_at?: string | null
          contest_id?: number | null
          created_at?: string
          error_message?: string | null
          id?: string
          judge_attempts?: number
          judged_at?: string | null
          language?: string
          memory_kb?: number | null
          problem_id?: number
          source_code?: string
          status?: string
          time_ms?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "judge_submissions_contest_id_fkey"
            columns: ["contest_id"]
            isOneToOne: false
            referencedRelation: "judge_contests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "judge_submissions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "judge_problem_stats"
            referencedColumns: ["problem_id"]
          },
          {
            foreignKeyName: "judge_submissions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "judge_problems"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "judge_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_test_cases: {
        Row: {
          created_at: string
          expected_output: string
          id: number
          input: string
          is_sample: boolean
          problem_id: number
          sort_order: number
        }
        Insert: {
          created_at?: string
          expected_output?: string
          id?: never
          input?: string
          is_sample?: boolean
          problem_id: number
          sort_order?: number
        }
        Update: {
          created_at?: string
          expected_output?: string
          id?: never
          input?: string
          is_sample?: boolean
          problem_id?: number
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "judge_test_cases_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "judge_problems"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_user_stats: {
        Row: {
          last_solved_at: string | null
          solved_count: number
          submit_count: number
          updated_at: string
          user_id: string
          xp: number
        }
        Insert: {
          last_solved_at?: string | null
          solved_count?: number
          submit_count?: number
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          last_solved_at?: string | null
          solved_count?: number
          submit_count?: number
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "judge_user_stats_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_worker_heartbeat: {
        Row: {
          id: number
          last_seen_at: string
          version: string
        }
        Insert: {
          id?: number
          last_seen_at?: string
          version?: string
        }
        Update: {
          id?: number
          last_seen_at?: string
          version?: string
        }
        Relationships: []
      }
      menus: {
        Row: {
          board_allow_comments: boolean
          board_allow_votes: boolean
          board_layout: string
          board_write_role: string | null
          created_at: string
          external_url: string | null
          id: string
          is_active: boolean
          parent_id: string | null
          slug: string
          sort_order: number
          title: string
          type: string
          updated_at: string
        }
        Insert: {
          board_allow_comments?: boolean
          board_allow_votes?: boolean
          board_layout?: string
          board_write_role?: string | null
          created_at?: string
          external_url?: string | null
          id?: string
          is_active?: boolean
          parent_id?: string | null
          slug: string
          sort_order?: number
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          board_allow_comments?: boolean
          board_allow_votes?: boolean
          board_layout?: string
          board_write_role?: string | null
          created_at?: string
          external_url?: string | null
          id?: string
          is_active?: boolean
          parent_id?: string | null
          slug?: string
          sort_order?: number
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menus_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "menus"
            referencedColumns: ["id"]
          },
        ]
      }
      otp_attempts: {
        Row: {
          email_hash: string
          fail_count: number
          issued_at: string
          updated_at: string
        }
        Insert: {
          email_hash: string
          fail_count?: number
          issued_at?: string
          updated_at?: string
        }
        Update: {
          email_hash?: string
          fail_count?: number
          issued_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      post_revisions: {
        Row: {
          content: Json
          created_at: string
          editor_id: string | null
          id: string
          post_id: string
          title: string
        }
        Insert: {
          content: Json
          created_at?: string
          editor_id?: string | null
          id?: string
          post_id: string
          title: string
        }
        Update: {
          content?: Json
          created_at?: string
          editor_id?: string | null
          id?: string
          post_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_revisions_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_revisions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          ai_discussion_enabled: boolean
          author_id: string | null
          category: string | null
          comment_count: number
          content: Json
          content_text: string
          cover_image: string | null
          created_at: string
          deleted_at: string | null
          draft_content: Json | null
          draft_saved_at: string | null
          draft_title: string | null
          hidden_at: string | null
          hot_rank: number | null
          id: string
          is_pinned: boolean
          lesson_no: number | null
          menu_id: string | null
          published_at: string | null
          score: number
          slug: string
          sort_order: number
          status: string
          summary: string | null
          title: string
          updated_at: string
        }
        Insert: {
          ai_discussion_enabled?: boolean
          author_id?: string | null
          category?: string | null
          comment_count?: number
          content?: Json
          content_text?: string
          cover_image?: string | null
          created_at?: string
          deleted_at?: string | null
          draft_content?: Json | null
          draft_saved_at?: string | null
          draft_title?: string | null
          hidden_at?: string | null
          hot_rank?: number | null
          id?: string
          is_pinned?: boolean
          lesson_no?: number | null
          menu_id?: string | null
          published_at?: string | null
          score?: number
          slug: string
          sort_order?: number
          status?: string
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          ai_discussion_enabled?: boolean
          author_id?: string | null
          category?: string | null
          comment_count?: number
          content?: Json
          content_text?: string
          cover_image?: string | null
          created_at?: string
          deleted_at?: string | null
          draft_content?: Json | null
          draft_saved_at?: string | null
          draft_title?: string | null
          hidden_at?: string | null
          hot_rank?: number | null
          id?: string
          is_pinned?: boolean
          lesson_no?: number | null
          menu_id?: string | null
          published_at?: string | null
          score?: number
          slug?: string
          sort_order?: number
          status?: string
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_menu_id_fkey"
            columns: ["menu_id"]
            isOneToOne: false
            referencedRelation: "menus"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          guardian_consented_at: string | null
          guardian_email: string | null
          id: string
          is_under_14: boolean
          last_login_at: string | null
          name: string | null
          nickname: string
          privacy_agreed_at: string
          role: string
          status: string
          teacher_position: string | null
          teacher_reject_reason: string | null
          teacher_requested_at: string | null
          teacher_reviewed_at: string | null
          teacher_school: string | null
          teacher_status: string
          teacher_subject: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          guardian_consented_at?: string | null
          guardian_email?: string | null
          id: string
          is_under_14: boolean
          last_login_at?: string | null
          name?: string | null
          nickname: string
          privacy_agreed_at: string
          role?: string
          status?: string
          teacher_position?: string | null
          teacher_reject_reason?: string | null
          teacher_requested_at?: string | null
          teacher_reviewed_at?: string | null
          teacher_school?: string | null
          teacher_status?: string
          teacher_subject?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          guardian_consented_at?: string | null
          guardian_email?: string | null
          id?: string
          is_under_14?: boolean
          last_login_at?: string | null
          name?: string | null
          nickname?: string
          privacy_agreed_at?: string
          role?: string
          status?: string
          teacher_position?: string | null
          teacher_reject_reason?: string | null
          teacher_requested_at?: string | null
          teacher_reviewed_at?: string | null
          teacher_school?: string | null
          teacher_status?: string
          teacher_subject?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          detail: string | null
          id: string
          reason: string
          reporter_id: string | null
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          target_id: string
          target_type: string
        }
        Insert: {
          created_at?: string
          detail?: string | null
          id?: string
          reason: string
          reporter_id?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: string
          reason?: string
          reporter_id?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      votes: {
        Row: {
          created_at: string
          target_id: string
          target_type: string
          user_id: string
          value: number
        }
        Insert: {
          created_at?: string
          target_id: string
          target_type: string
          user_id: string
          value: number
        }
        Update: {
          created_at?: string
          target_id?: string
          target_type?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      judge_problem_stats: {
        Row: {
          problem_id: number | null
          solver_count: number | null
        }
        Insert: {
          problem_id?: number | null
          solver_count?: never
        }
        Update: {
          problem_id?: number | null
          solver_count?: never
        }
        Relationships: []
      }
      judge_ranking: {
        Row: {
          is_mine: boolean | null
          last_solved_at: string | null
          nickname: string | null
          rank: number | null
          solved_count: number | null
          xp: number | null
        }
        Relationships: []
      }
      judge_submissions_public: {
        Row: {
          code_bytes: number | null
          contest_id: number | null
          created_at: string | null
          id: string | null
          is_mine: boolean | null
          judged_at: string | null
          language: string | null
          memory_kb: number | null
          nickname: string | null
          problem_id: number | null
          problem_title: string | null
          status: string | null
          time_ms: number | null
        }
        Relationships: [
          {
            foreignKeyName: "judge_submissions_contest_id_fkey"
            columns: ["contest_id"]
            isOneToOne: false
            referencedRelation: "judge_contests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "judge_submissions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "judge_problem_stats"
            referencedColumns: ["problem_id"]
          },
          {
            foreignKeyName: "judge_submissions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "judge_problems"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_log_guardian_resend: {
        Args: { p_user: string }
        Returns: undefined
      }
      admin_prepare_withdraw: { Args: { p_user: string }; Returns: undefined }
      admin_review_teachers: {
        Args: { p_approve: boolean; p_ids: string[]; p_reason?: string }
        Returns: {
          email: string
          id: string
          nickname: string
        }[]
      }
      admin_set_role: {
        Args: { p_role: string; p_user: string }
        Returns: undefined
      }
      admin_set_status: {
        Args: { p_status: string; p_user: string }
        Returns: undefined
      }
      ai_finish_generation: {
        Args: {
          p_cost_krw: number
          p_error_code: string
          p_id: string
          p_input_tokens: number
          p_model: string
          p_output: Json
          p_output_tokens: number
          p_status: string
        }
        Returns: undefined
      }
      ai_is_enabled: { Args: never; Returns: boolean }
      ai_kst_day_start: { Args: never; Returns: string }
      ai_kst_month_start: { Args: never; Returns: string }
      ai_month_cost_krw: { Args: never; Returns: number }
      ai_reserve_generation: {
        Args: {
          p_block_id: string
          p_input: Json
          p_model: string
          p_post_id: string
          p_source_hash: string
        }
        Returns: {
          generation_id: string
          output: Json
          status: string
        }[]
      }
      ai_set_featured: {
        Args: { p_featured: boolean; p_id: string }
        Returns: undefined
      }
      ai_setting_number: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      board_content_problem: {
        Args: { p_blocks: Json; p_depth?: number; p_rich?: boolean; p_uid: string }
        Returns: string
      }
      board_cover_problem: {
        Args: { p_uid: string; p_url: string }
        Returns: string
      }
      board_inline_problem: {
        Args: { p_allow_links: boolean; p_content: Json }
        Returns: string
      }
      board_target_post_id: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: string
      }
      board_upload_daily_limit: { Args: never; Returns: number }
      can_comment: { Args: { p_post_id: string }; Returns: boolean }
      can_report: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: boolean
      }
      can_vote: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: boolean
      }
      can_write_board: { Args: { p_menu_id: string }; Returns: boolean }
      cast_vote: {
        Args: { p_target_id: string; p_target_type: string; p_value: number }
        Returns: {
          my_vote: number
          score: number
        }[]
      }
      consume_otp_attempt: {
        Args: { p_delta?: number; p_email_hash: string }
        Returns: number
      }
      create_board_post: {
        Args: {
          p_category?: string
          p_content: Json
          p_content_text: string
          p_cover_image?: string
          p_menu_id: string
          p_slug: string
          p_summary?: string
          p_title: string
          p_upload_paths: string[]
        }
        Returns: string
      }
      current_user_role: { Args: never; Returns: string }
      get_post_editor_content: {
        Args: { p_post_id: string }
        Returns: {
          content: Json
          draft_content: Json
          draft_title: string
        }[]
      }
      give_guardian_consent: { Args: { p_token_hash: string }; Returns: string }
      is_active_member: { Args: never; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      is_short_text_array: {
        Args: { p_max_items: number; p_max_len: number; p_value: Json }
        Returns: boolean
      }
      is_valid_post_category: {
        Args: { p_category: string; p_menu_id: string }
        Returns: boolean
      }
      is_member_request: { Args: never; Returns: boolean }
      issue_guardian_token: {
        Args: {
          p_cooldown_seconds: number
          p_daily_limit: number
          p_expires_at: string
          p_profile_id: string
          p_token_hash: string
        }
        Returns: string
      }
      judge_admin_bulk_create: { Args: { p_problems: Json }; Returns: number }
      judge_admin_save_problem: {
        Args: { p_id: number | null; p_problem: Json; p_test_cases: Json }
        Returns: number
      }
      judge_claim_next: { Args: never; Returns: Json }
      judge_can_access_contest: {
        Args: { p_contest_id: number }
        Returns: boolean
      }
      judge_can_submit_contest: {
        Args: { p_contest_id: number; p_problem_id: number }
        Returns: boolean
      }
      judge_can_view_contest_problems: {
        Args: { p_contest_id: number }
        Returns: boolean
      }
      judge_contest_scoreboard: {
        Args: { p_contest_id: number }
        Returns: {
          is_mine: boolean
          label: string
          nickname: string
          status: string
          submitted_at: string
          user_key: string
        }[]
      }
      judge_finish: {
        Args: {
          p_error_message: string
          p_id: string
          p_memory_kb: number
          p_status: string
          p_time_ms: number
        }
        Returns: boolean
      }
      judge_heartbeat: { Args: { p_version: string }; Returns: undefined }
      judge_requeue_stale: { Args: { p_minutes?: number }; Returns: number }
      judge_is_contest_participant: {
        Args: { p_contest_id: number }
        Returns: boolean
      }
      judge_problem_visible_via_contest: {
        Args: { p_problem_id: number }
        Returns: boolean
      }
      judge_xp_for_difficulty: {
        Args: { p_difficulty: number }
        Returns: number
      }
      open_board_post_menu: {
        Args: { p_post_id: string }
        Returns: {
          allow_comments: boolean
          allow_votes: boolean
        }[]
      }
      other_active_admin_exists: { Args: { p_user: string }; Returns: boolean }
      post_hot_rank: {
        Args: { p_created_at: string; p_score: number }
        Returns: number
      }
      purge_expired_accounts: { Args: never; Returns: undefined }
      reorder_menus: {
        Args: { p_ids: string[]; p_parent_id?: string }
        Returns: undefined
      }
      reorder_posts: {
        Args: { p_ids: string[]; p_menu_id: string }
        Returns: undefined
      }
      require_admin: { Args: never; Returns: string }
      resolve_report: {
        Args: { p_action: string; p_report_id: string }
        Returns: undefined
      }
      role_rank: { Args: { p_role: string }; Returns: number }
      search_posts: {
        Args: { p_limit?: number; p_menu_id?: string; p_query: string }
        Returns: {
          id: string
          lesson_no: number
          menu_id: string
          published_at: string
          slug: string
          snippet: string
          summary: string
          title: string
          title_match: boolean
        }[]
      }
      update_board_post: {
        Args: {
          p_category?: string
          p_content: Json
          p_content_text: string
          p_cover_image?: string
          p_post_id: string
          p_summary?: string
          p_title: string
          p_upload_paths: string[]
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
