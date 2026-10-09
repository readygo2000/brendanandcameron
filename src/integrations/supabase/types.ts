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
      app_settings: {
        Row: {
          created_at: string
          id: string
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          created_at?: string
          id?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      automations: {
        Row: {
          actions: Json
          created_at: string
          created_by: string
          default_for_new_users: boolean
          enabled: boolean
          id: string
          name: string
          schedule_days: number[]
          schedule_time: string
          trigger_type: string
          updated_at: string
        }
        Insert: {
          actions?: Json
          created_at?: string
          created_by: string
          default_for_new_users?: boolean
          enabled?: boolean
          id?: string
          name: string
          schedule_days?: number[]
          schedule_time: string
          trigger_type?: string
          updated_at?: string
        }
        Update: {
          actions?: Json
          created_at?: string
          created_by?: string
          default_for_new_users?: boolean
          enabled?: boolean
          id?: string
          name?: string
          schedule_days?: number[]
          schedule_time?: string
          trigger_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      device_action_logs: {
        Row: {
          action_type: string
          automation_id: string | null
          created_at: string
          device_id: string
          id: string
          performer_name: string | null
          user_id: string
        }
        Insert: {
          action_type: string
          automation_id?: string | null
          created_at?: string
          device_id: string
          id?: string
          performer_name?: string | null
          user_id: string
        }
        Update: {
          action_type?: string
          automation_id?: string | null
          created_at?: string
          device_id?: string
          id?: string
          performer_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_action_logs_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_action_logs_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      device_options: {
        Row: {
          created_at: string
          id: string
          option_type: string
          sort_order: number
          updated_at: string
          value: string
        }
        Insert: {
          created_at?: string
          id?: string
          option_type: string
          sort_order?: number
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          option_type?: string
          sort_order?: number
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      devices: {
        Row: {
          category: string
          created_at: string
          dashboard_visibility: string
          device_type: string | null
          external_id: string
          id: string
          last_updated: string
          name: string
          platform: string
          room: string | null
          state: Json
          status: string
          user_id: string | null
        }
        Insert: {
          category: string
          created_at?: string
          dashboard_visibility?: string
          device_type?: string | null
          external_id: string
          id?: string
          last_updated?: string
          name: string
          platform: string
          room?: string | null
          state?: Json
          status?: string
          user_id?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          dashboard_visibility?: string
          device_type?: string | null
          external_id?: string
          id?: string
          last_updated?: string
          name?: string
          platform?: string
          room?: string | null
          state?: Json
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      guide_sections: {
        Row: {
          content: string
          created_at: string
          default_for_new_users: boolean
          id: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          default_for_new_users?: boolean
          id?: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          default_for_new_users?: boolean
          id?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      help_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_connections: {
        Row: {
          connected: boolean
          created_at: string
          credentials: Json
          id: string
          last_sync: string | null
          platform: string
          updated_at: string
          user_id: string
        }
        Insert: {
          connected?: boolean
          created_at?: string
          credentials?: Json
          id?: string
          last_sync?: string | null
          platform: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connected?: boolean
          created_at?: string
          credentials?: Json
          id?: string
          last_sync?: string | null
          platform?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          access_expires_at: string | null
          approved: boolean
          avatar_url: string | null
          created_at: string
          email: string | null
          first_name: string | null
          front_door_code: string | null
          front_door_code_expires_at: string | null
          id: string
          last_name: string | null
          pin: string | null
          preview_only: boolean
          updated_at: string
          user_id: string | null
        }
        Insert: {
          access_expires_at?: string | null
          approved?: boolean
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          front_door_code?: string | null
          front_door_code_expires_at?: string | null
          id?: string
          last_name?: string | null
          pin?: string | null
          preview_only?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          access_expires_at?: string | null
          approved?: boolean
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          front_door_code?: string | null
          front_door_code_expires_at?: string | null
          id?: string
          last_name?: string | null
          pin?: string | null
          preview_only?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      transit_guide: {
        Row: {
          content: string
          id: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          content?: string
          id?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content?: string
          id?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      transit_stops: {
        Row: {
          created_at: string
          created_by: string | null
          default_for_new_users: boolean
          destination: string | null
          direction: string
          google_maps_url: string | null
          id: string
          name: string
          route_id: string
          route_name: string | null
          schedule_url: string | null
          sort_order: number
          stop_id: string
          transit_type: string
          updated_at: string
          walking_time_minutes: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          default_for_new_users?: boolean
          destination?: string | null
          direction: string
          google_maps_url?: string | null
          id?: string
          name: string
          route_id: string
          route_name?: string | null
          schedule_url?: string | null
          sort_order?: number
          stop_id: string
          transit_type: string
          updated_at?: string
          walking_time_minutes?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          default_for_new_users?: boolean
          destination?: string | null
          direction?: string
          google_maps_url?: string | null
          id?: string
          name?: string
          route_id?: string
          route_name?: string | null
          schedule_url?: string | null
          sort_order?: number
          stop_id?: string
          transit_type?: string
          updated_at?: string
          walking_time_minutes?: number
        }
        Relationships: []
      }
      user_activity_logs: {
        Row: {
          activity_type: string
          created_at: string
          id: string
          metadata: Json | null
          user_id: string
        }
        Insert: {
          activity_type: string
          created_at?: string
          id?: string
          metadata?: Json | null
          user_id: string
        }
        Update: {
          activity_type?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      user_device_favorites: {
        Row: {
          created_at: string
          device_id: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          device_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_device_favorites_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      user_guide_favorites: {
        Row: {
          created_at: string
          id: string
          section_id: string
          show_on_dashboard: boolean
          sort_order: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          section_id: string
          show_on_dashboard?: boolean
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          section_id?: string
          show_on_dashboard?: boolean
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_guide_favorites_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "guide_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          created_at: string
          dashboard_section_order: string[]
          default_landing_page: string
          device_view_mode: string
          id: string
          page_size: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          dashboard_section_order?: string[]
          default_landing_page?: string
          device_view_mode?: string
          id?: string
          page_size?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dashboard_section_order?: string[]
          default_landing_page?: string
          device_view_mode?: string
          id?: string
          page_size?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_shortcuts: {
        Row: {
          action_type: string | null
          automation_id: string | null
          created_at: string
          device_id: string | null
          id: string
          shortcut_type: string
          sort_order: number
          user_id: string
        }
        Insert: {
          action_type?: string | null
          automation_id?: string | null
          created_at?: string
          device_id?: string | null
          id?: string
          shortcut_type: string
          sort_order?: number
          user_id: string
        }
        Update: {
          action_type?: string | null
          automation_id?: string | null
          created_at?: string
          device_id?: string | null
          id?: string
          shortcut_type?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_shortcuts_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_shortcuts_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      user_transit_favorites: {
        Row: {
          created_at: string
          id: string
          sort_order: number
          stop_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          sort_order?: number
          stop_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          sort_order?: number
          stop_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_transit_favorites_stop_id_fkey"
            columns: ["stop_id"]
            isOneToOne: false
            referencedRelation: "transit_stops"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_public_profiles: {
        Args: { user_ids: string[] }
        Returns: {
          avatar_url: string
          first_name: string
          last_name: string
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_access_valid: { Args: { _user_id: string }; Returns: boolean }
      is_user_approved: { Args: { _user_id: string }; Returns: boolean }
      lookup_pin: { Args: { _pin: string }; Returns: Json }
      push_default_guide_favorites_to_user: {
        Args: { _user_id: string }
        Returns: undefined
      }
      push_default_shortcuts_to_user: {
        Args: { _user_id: string }
        Returns: undefined
      }
      push_default_transit_favorites_to_user: {
        Args: { _user_id: string }
        Returns: undefined
      }
      push_device_favorites_to_user: {
        Args: { _is_admin: boolean; _user_id: string }
        Returns: undefined
      }
      validate_pin_and_claim: {
        Args: { _email: string; _pin: string; _user_id: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
