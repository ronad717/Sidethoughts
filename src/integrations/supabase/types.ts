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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          account_number: string
          age: number | null
          age_edit_available: boolean
          ban_count: number
          created_at: string
          dms_consent: boolean
          fingerprint: string | null
          id: string
          ip: string | null
          is_creator: boolean
          is_moderator: boolean
          pronouns: string | null
          strikes: number
          text_color: string | null
          username: string
        }
        Insert: {
          account_number: string
          age?: number | null
          age_edit_available?: boolean
          ban_count?: number
          created_at?: string
          dms_consent?: boolean
          fingerprint?: string | null
          id?: string
          ip?: string | null
          is_creator?: boolean
          is_moderator?: boolean
          pronouns?: string | null
          strikes?: number
          text_color?: string | null
          username: string
        }
        Update: {
          account_number?: string
          age?: number | null
          age_edit_available?: boolean
          ban_count?: number
          created_at?: string
          dms_consent?: boolean
          fingerprint?: string | null
          id?: string
          ip?: string | null
          is_creator?: boolean
          is_moderator?: boolean
          pronouns?: string | null
          strikes?: number
          text_color?: string | null
          username?: string
        }
        Relationships: []
      }
      ban_appeals: {
        Row: {
          account_id: string | null
          archived: boolean
          ban_id: string | null
          content: string
          created_at: string
          id: string
          status: string
          username: string | null
        }
        Insert: {
          account_id?: string | null
          archived?: boolean
          ban_id?: string | null
          content: string
          created_at?: string
          id?: string
          status?: string
          username?: string | null
        }
        Update: {
          account_id?: string | null
          archived?: boolean
          ban_id?: string | null
          content?: string
          created_at?: string
          id?: string
          status?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ban_appeals_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ban_appeals_ban_id_fkey"
            columns: ["ban_id"]
            isOneToOne: false
            referencedRelation: "bans"
            referencedColumns: ["id"]
          },
        ]
      }
      bans: {
        Row: {
          account_id: string
          active: boolean
          banned_by: string | null
          created_at: string
          fingerprint: string | null
          id: string
          ip: string | null
          lift_at: string
          reason: string
        }
        Insert: {
          account_id: string
          active?: boolean
          banned_by?: string | null
          created_at?: string
          fingerprint?: string | null
          id?: string
          ip?: string | null
          lift_at: string
          reason: string
        }
        Update: {
          account_id?: string
          active?: boolean
          banned_by?: string | null
          created_at?: string
          fingerprint?: string | null
          id?: string
          ip?: string | null
          lift_at?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "bans_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          blocked_id: string
          blocked_username: string
          blocker_id: string
          created_at: string
          id: string
        }
        Insert: {
          blocked_id: string
          blocked_username: string
          blocker_id: string
          created_at?: string
          id?: string
        }
        Update: {
          blocked_id?: string
          blocked_username?: string
          blocker_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      chess_matches: {
        Row: {
          board: Json
          created_at: string
          guest_id: string
          guest_username: string
          host_id: string
          host_username: string
          id: string
          status: string
          turn: string
          updated_at: string
        }
        Insert: {
          board?: Json
          created_at?: string
          guest_id: string
          guest_username: string
          host_id: string
          host_username: string
          id?: string
          status?: string
          turn?: string
          updated_at?: string
        }
        Update: {
          board?: Json
          created_at?: string
          guest_id?: string
          guest_username?: string
          host_id?: string
          host_username?: string
          id?: string
          status?: string
          turn?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chess_matches_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chess_matches_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      dms: {
        Row: {
          content: string | null
          created_at: string
          gif_url: string | null
          id: string
          read: boolean
          recipient_id: string
          sender_id: string
          sender_username: string
        }
        Insert: {
          content?: string | null
          created_at?: string
          gif_url?: string | null
          id?: string
          read?: boolean
          recipient_id: string
          sender_id: string
          sender_username: string
        }
        Update: {
          content?: string | null
          created_at?: string
          gif_url?: string | null
          id?: string
          read?: boolean
          recipient_id?: string
          sender_id?: string
          sender_username?: string
        }
        Relationships: [
          {
            foreignKeyName: "dms_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dms_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          account_id: string | null
          content: string
          created_at: string
          id: string
          username: string | null
        }
        Insert: {
          account_id?: string | null
          content: string
          created_at?: string
          id?: string
          username?: string | null
        }
        Update: {
          account_id?: string | null
          content?: string
          created_at?: string
          id?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      friend_requests: {
        Row: {
          created_at: string
          from_id: string
          id: string
          status: string
          to_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          from_id: string
          id?: string
          status?: string
          to_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          from_id?: string
          id?: string
          status?: string
          to_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      game_saves: {
        Row: {
          account_id: string
          data: Json
          id: string
          slug: string
          updated_at: string
        }
        Insert: {
          account_id: string
          data?: Json
          id?: string
          slug: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          data?: Json
          id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_saves_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          account_id: string
          content: string | null
          created_at: string
          gif_url: string | null
          hidden_by_ban: boolean
          id: string
          is_creator: boolean
          is_moderator: boolean
          pronouns: string | null
          reactions: Json
          reply_snippet: string | null
          reply_to_id: string | null
          reply_username: string | null
          room: string
          text_color: string | null
          username: string
        }
        Insert: {
          account_id: string
          content?: string | null
          created_at?: string
          gif_url?: string | null
          hidden_by_ban?: boolean
          id?: string
          is_creator?: boolean
          is_moderator?: boolean
          pronouns?: string | null
          reactions?: Json
          reply_snippet?: string | null
          reply_to_id?: string | null
          reply_username?: string | null
          room: string
          text_color?: string | null
          username: string
        }
        Update: {
          account_id?: string
          content?: string | null
          created_at?: string
          gif_url?: string | null
          hidden_by_ban?: boolean
          id?: string
          is_creator?: boolean
          is_moderator?: boolean
          pronouns?: string | null
          reactions?: Json
          reply_snippet?: string | null
          reply_to_id?: string | null
          reply_username?: string | null
          room?: string
          text_color?: string | null
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      mod_messages: {
        Row: {
          account_id: string
          content: string | null
          created_at: string
          gif_url: string | null
          hidden_by_ban: boolean
          id: string
          is_creator: boolean
          is_moderator: boolean
          pronouns: string | null
          reactions: Json
          reply_snippet: string | null
          reply_to_id: string | null
          reply_username: string | null
          text_color: string | null
          username: string
        }
        Insert: {
          account_id: string
          content?: string | null
          created_at?: string
          gif_url?: string | null
          hidden_by_ban?: boolean
          id?: string
          is_creator?: boolean
          is_moderator?: boolean
          pronouns?: string | null
          reactions?: Json
          reply_snippet?: string | null
          reply_to_id?: string | null
          reply_username?: string | null
          text_color?: string | null
          username: string
        }
        Update: {
          account_id?: string
          content?: string | null
          created_at?: string
          gif_url?: string | null
          hidden_by_ban?: boolean
          id?: string
          is_creator?: boolean
          is_moderator?: boolean
          pronouns?: string | null
          reactions?: Json
          reply_snippet?: string | null
          reply_to_id?: string | null
          reply_username?: string | null
          text_color?: string | null
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "mod_messages_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      mod_team_messages: {
        Row: {
          account_id: string | null
          content: string
          created_at: string
          id: string
          username: string | null
        }
        Insert: {
          account_id?: string | null
          content: string
          created_at?: string
          id?: string
          username?: string | null
        }
        Update: {
          account_id?: string | null
          content?: string
          created_at?: string
          id?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mod_team_messages_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          account_id: string
          content: string
          created_at: string
          id: string
          read: boolean
        }
        Insert: {
          account_id: string
          content: string
          created_at?: string
          id?: string
          read?: boolean
        }
        Update: {
          account_id?: string
          content?: string
          created_at?: string
          id?: string
          read?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "notifications_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      presence: {
        Row: {
          account_id: string
          last_seen: string
          room: string | null
        }
        Insert: {
          account_id: string
          last_seen?: string
          room?: string | null
        }
        Update: {
          account_id?: string
          last_seen?: string
          room?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "presence_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          id: string
          reason: string
          reported_id: string | null
          reported_username: string | null
          reporter_id: string | null
          reporter_username: string | null
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          reason: string
          reported_id?: string | null
          reported_username?: string | null
          reporter_id?: string | null
          reporter_username?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          reported_id?: string | null
          reported_username?: string | null
          reporter_id?: string | null
          reporter_username?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_reported_id_fkey"
            columns: ["reported_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          announcement: string
          creator_notes: string
          id: number
          site_agent_config: Json
          updated_at: string
        }
        Insert: {
          announcement?: string
          creator_notes?: string
          id?: number
          site_agent_config?: Json
          updated_at?: string
        }
        Update: {
          announcement?: string
          creator_notes?: string
          id?: number
          site_agent_config?: Json
          updated_at?: string
        }
        Relationships: []
      }
      site_visits: {
        Row: {
          fingerprint: string | null
          first_at: string
          id: string
          last_at: string
          visit_count: number
        }
        Insert: {
          fingerprint?: string | null
          first_at?: string
          id?: string
          last_at?: string
          visit_count?: number
        }
        Update: {
          fingerprint?: string | null
          first_at?: string
          id?: string
          last_at?: string
          visit_count?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      heartbeat_site_session: {
        Args: { _country?: string; _fingerprint: string; _session_id: string }
        Returns: undefined
      }
      update_ban_reason: {
        Args: { _ban_id: string; _caller_code: string; _reason: string }
        Returns: undefined
      }
      list_my_ban_appeals: {
        Args: { _caller_code: string }
        Returns: {
          ban_id: string
          content: string
          created_at: string
          id: string
          moderator_reply: string
          replied_at: string
          replied_by: string
          status: string
        }[]
      }
      reply_ban_appeal: {
        Args: { _appeal_id: string; _caller_code: string; _reply: string }
        Returns: undefined
      }
      _caller: {
        Args: { _code: string }
        Returns: {
          account_number: string
          age: number | null
          age_edit_available: boolean
          ban_count: number
          created_at: string
          dms_consent: boolean
          fingerprint: string | null
          id: string
          ip: string | null
          is_creator: boolean
          is_moderator: boolean
          pronouns: string | null
          strikes: number
          text_color: string | null
          username: string
        }
        SetofOptions: {
          from: "*"
          to: "accounts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_strike: {
        Args: { _caller_code: string; _target_id: string }
        Returns: number
      }
      archive_ban_appeal: {
        Args: { _appeal_id: string; _caller_code: string }
        Returns: undefined
      }
      are_friends: { Args: { _a: string; _b: string }; Returns: boolean }
      check_fingerprint_ban: {
        Args: { _fingerprint: string }
        Returns: {
          active: boolean
          banned_by: string
          created_at: string
          id: string
          lift_at: string
          reason: string
        }[]
      }
      check_ip_ban: {
        Args: { _ip: string }
        Returns: {
          active: boolean
          banned_by: string
          created_at: string
          id: string
          lift_at: string
          reason: string
        }[]
      }
      clear_presence: { Args: { _caller_code: string }; Returns: undefined }
      count_pending_appeals: { Args: { _caller_code: string }; Returns: number }
      create_account: {
        Args: { _code: string; _fingerprint?: string; _username: string }
        Returns: {
          account_number: string
          age: number
          age_edit_available: boolean
          ban_count: number
          created_at: string
          dms_consent: boolean
          fingerprint: string
          id: string
          is_creator: boolean
          is_moderator: boolean
          pronouns: string
          strikes: number
          text_color: string
          username: string
        }[]
      }
      create_anon_account: {
        Args: { _fingerprint?: string; _ip?: string; _username: string }
        Returns: {
          account_number: string
          age: number
          age_edit_available: boolean
          ban_count: number
          created_at: string
          dms_consent: boolean
          fingerprint: string
          id: string
          is_creator: boolean
          is_moderator: boolean
          pronouns: string
          strikes: number
          text_color: string
          username: string
        }[]
      }
      create_ban: {
        Args: {
          _caller_code: string
          _lift_at: string
          _reason: string
          _target_id: string
        }
        Returns: string
      }
      decide_ban_appeal: {
        Args: { _appeal_id: string; _approve: boolean; _caller_code: string }
        Returns: undefined
      }
      delete_message: {
        Args: { _caller_code: string; _message_id: string }
        Returns: undefined
      }
      end_chess_match: {
        Args: { _caller_code: string; _match_id: string }
        Returns: undefined
      }
      get_account_by_code: {
        Args: { _code: string }
        Returns: {
          age: number
          age_edit_available: boolean
          ban_count: number
          created_at: string
          dms_consent: boolean
          fingerprint: string
          id: string
          is_creator: boolean
          is_moderator: boolean
          pronouns: string
          strikes: number
          text_color: string
          username: string
        }[]
      }
      get_public_site_config: { Args: never; Returns: Json }
      get_creator_notes: { Args: { _caller_code: string }; Returns: string }
      get_my_active_ban: {
        Args: { _caller_code: string }
        Returns: {
          active: boolean
          banned_by: string
          created_at: string
          id: string
          lift_at: string
          reason: string
        }[]
      }
      get_room_counts: {
        Args: never
        Returns: {
          count: number
          room: string
        }[]
      }
      get_settings_badges: {
        Args: { _caller_code: string; _mod_inbox_last_seen?: string }
        Returns: {
          mod_inbox_new: number
          open_reports: number
          pending_appeals: number
          pending_friend_requests: number
        }[]
      }
      get_site_analytics: { Args: { _caller_code: string }; Returns: Json }
      get_site_announcement: { Args: never; Returns: string }
      get_visit_stats: {
        Args: { _caller_code: string }
        Returns: {
          total_visits: number
          unique_visitors: number
        }[]
      }
      grant_age_edit: {
        Args: { _caller_code: string; _target_id: string }
        Returns: undefined
      }
      lift_ban: {
        Args: { _ban_id: string; _caller_code: string }
        Returns: undefined
      }
      list_active_bans: {
        Args: { _caller_code: string }
        Returns: {
          account_id: string
          banned_by: string
          created_at: string
          id: string
          lift_at: string
          reason: string
          username: string
        }[]
      }
      list_ban_appeals: {
        Args: { _caller_code: string }
        Returns: {
          ban_id: string
          content: string
          created_at: string
          id: string
          moderator_reply: string
          status: string
          username: string
        }[]
      }
      list_chess_matches: {
        Args: { _caller_code: string }
        Returns: {
          board: Json
          guest_id: string
          guest_username: string
          host_id: string
          host_username: string
          i_am_host: boolean
          id: string
          status: string
          turn: string
          updated_at: string
        }[]
      }
      list_dm_thread: {
        Args: { _caller_code: string; _other_id: string }
        Returns: {
          content: string | null
          created_at: string
          gif_url: string | null
          id: string
          read: boolean
          recipient_id: string
          sender_id: string
          sender_username: string
        }[]
        SetofOptions: {
          from: "*"
          to: "dms"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_feedback: {
        Args: { _caller_code: string }
        Returns: {
          content: string
          created_at: string
          id: string
          username: string
        }[]
      }
      list_friend_requests: {
        Args: { _caller_code: string }
        Returns: {
          created_at: string
          direction: string
          from_id: string
          from_username: string
          id: string
          status: string
          to_id: string
          to_username: string
        }[]
      }
      list_mod_messages: {
        Args: { _caller_code: string }
        Returns: {
          account_id: string
          content: string
          created_at: string
          gif_url: string
          hidden_by_ban: boolean
          id: string
          is_creator: boolean
          is_moderator: boolean
          pronouns: string
          reactions: Json
          reply_snippet: string
          reply_to_id: string
          reply_username: string
          room: string
          text_color: string
          username: string
        }[]
      }
      list_mod_team: {
        Args: never
        Returns: {
          id: string
          is_creator: boolean
          is_moderator: boolean
          username: string
        }[]
      }
      list_mod_team_messages: {
        Args: { _caller_code: string }
        Returns: {
          content: string
          created_at: string
          id: string
          username: string
        }[]
      }
      list_my_blocks: {
        Args: { _caller_code: string }
        Returns: {
          blocked_id: string
          blocked_username: string
          created_at: string
          id: string
        }[]
      }
      list_my_dms: {
        Args: { _caller_code: string }
        Returns: {
          content: string | null
          created_at: string
          gif_url: string | null
          id: string
          read: boolean
          recipient_id: string
          sender_id: string
          sender_username: string
        }[]
        SetofOptions: {
          from: "*"
          to: "dms"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_my_friends: {
        Args: { _caller_code: string }
        Returns: {
          ban_lift_at: string
          id: string
          is_banned: boolean
          last_at: string
          unread_count: number
          username: string
        }[]
      }
      list_my_notifications: {
        Args: { _caller_code: string }
        Returns: {
          content: string
          created_at: string
          id: string
        }[]
      }
      list_notification_center: {
        Args: { _caller_code: string }
        Returns: {
          content: string
          created_at: string
          id: string
          read: boolean
        }[]
      }
      list_reports: {
        Args: { _caller_code: string }
        Returns: {
          created_at: string
          id: string
          reason: string
          reported_id: string | null
          reported_username: string | null
          reporter_id: string | null
          reporter_username: string | null
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "reports"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      load_game_states: {
        Args: { _caller_code: string }
        Returns: {
          data: Json
          slug: string
          updated_at: string
        }[]
      }
      mark_dm_thread_read: {
        Args: { _caller_code: string; _other_id: string }
        Returns: undefined
      }
      mark_notifications_read: {
        Args: { _caller_code: string; _ids: string[] }
        Returns: undefined
      }
      play_chess_move: {
        Args: {
          _board: Json
          _caller_code: string
          _match_id: string
          _status?: string
          _turn: string
        }
        Returns: undefined
      }
      record_visit: { Args: { _country?: string; _fingerprint: string }; Returns: undefined }
      remove_strike: {
        Args: { _caller_code: string; _target_id: string }
        Returns: number
      }
      reset_strikes: {
        Args: { _caller_code: string; _target_id: string }
        Returns: undefined
      }
      respond_chess_invite: {
        Args: { _accept: boolean; _caller_code: string; _match_id: string }
        Returns: undefined
      }
      respond_friend_request: {
        Args: { _accept: boolean; _caller_code: string; _request_id: string }
        Returns: undefined
      }
      save_game_state: {
        Args: { _caller_code: string; _data: Json; _slug: string }
        Returns: undefined
      }
      search_users: {
        Args: { _caller_code: string; _q: string }
        Returns: {
          age: number
          age_edit_available: boolean
          ban_count: number
          created_at: string
          id: string
          is_creator: boolean
          is_moderator: boolean
          strikes: number
          username: string
        }[]
      }
      self_ban: {
        Args: { _caller_code: string; _lift_at: string; _reason: string }
        Returns: string
      }
      send_chess_invite: {
        Args: { _caller_code: string; _to_id: string }
        Returns: string
      }
      send_dm: {
        Args: {
          _caller_code: string
          _content: string
          _gif_url?: string
          _recipient_id: string
        }
        Returns: string
      }
      send_friend_request: {
        Args: { _caller_code: string; _to_id: string }
        Returns: string
      }
      send_mod_message: {
        Args: {
          _caller_code: string
          _content: string
          _gif_url: string
          _reply_snippet: string
          _reply_to_id: string
          _reply_username: string
        }
        Returns: {
          account_id: string
          content: string
          created_at: string
          gif_url: string
          hidden_by_ban: boolean
          id: string
          is_creator: boolean
          is_moderator: boolean
          pronouns: string
          reactions: Json
          reply_snippet: string
          reply_to_id: string
          reply_username: string
          room: string
          text_color: string
          username: string
        }[]
      }
      send_mod_team_message: {
        Args: { _caller_code: string; _content: string }
        Returns: string
      }
      set_age_from_birthdate: {
        Args: {
          _birth_day: number
          _birth_month: number
          _birth_year: number
          _caller_code: string
        }
        Returns: number
      }
      set_moderator: {
        Args: {
          _caller_code: string
          _make_moderator: boolean
          _target_id: string
        }
        Returns: undefined
      }
      submit_ban_appeal: {
        Args: { _ban_id: string; _caller_code: string; _content: string }
        Returns: string
      }
      toggle_reaction: {
        Args: { _caller_code: string; _emoji: string; _message_id: string }
        Returns: undefined
      }
      unblock_user: {
        Args: { _block_id: string; _caller_code: string }
        Returns: undefined
      }
      update_ban_duration: {
        Args: { _ban_id: string; _caller_code: string; _lift_at: string }
        Returns: undefined
      }
      update_creator_notes: {
        Args: { _caller_code: string; _notes: string }
        Returns: undefined
      }
      update_site_agent_config: {
        Args: { _caller_code: string; _config: Json }
        Returns: undefined
      }
      update_fingerprint: {
        Args: { _code: string; _fingerprint: string }
        Returns: undefined
      }
      update_ip: { Args: { _code: string; _ip: string }; Returns: undefined }
      update_profile: {
        Args: {
          _age: number
          _caller_code: string
          _dms_consent: boolean
          _pronouns: string
          _text_color: string
          _username: string
        }
        Returns: undefined
      }
      update_report_status: {
        Args: { _caller_code: string; _report_id: string; _status: string }
        Returns: undefined
      }
      update_site_announcement: {
        Args: { _caller_code: string; _text: string }
        Returns: undefined
      }
      upsert_presence: {
        Args: { _caller_code: string; _room: string }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
