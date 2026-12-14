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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      branches: {
        Row: {
          code: string
          created_at: string
          is_active: boolean
          is_home_branch: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          is_active?: boolean
          is_home_branch?: boolean
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          is_active?: boolean
          is_home_branch?: boolean
          name?: string
        }
        Relationships: []
      }
      daily_tasks: {
        Row: {
          created_at: string
          employee_id: string | null
          id: string
          schedule_id: string
          task_date: string
          task_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id?: string | null
          id?: string
          schedule_id: string
          task_date: string
          task_name?: string
        }
        Update: {
          created_at?: string
          employee_id?: string | null
          id?: string
          schedule_id?: string
          task_date?: string
          task_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_tasks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_tasks_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      divisions: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order: number
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      employees: {
        Row: {
          created_at: string
          default_shift: string | null
          division_id: string
          id: string
          is_active: boolean
          is_backup: boolean
          jobdesk: string
          jobdesk_id: string | null
          name: string
          pin_code: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_shift?: string | null
          division_id: string
          id?: string
          is_active?: boolean
          is_backup?: boolean
          jobdesk: string
          jobdesk_id?: string | null
          name: string
          pin_code?: string
          sort_order: number
        }
        Update: {
          created_at?: string
          default_shift?: string | null
          division_id?: string
          id?: string
          is_active?: boolean
          is_backup?: boolean
          jobdesk?: string
          jobdesk_id?: string | null
          name?: string
          pin_code?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "employees_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_jobdesk_id_fkey"
            columns: ["jobdesk_id"]
            isOneToOne: false
            referencedRelation: "jobdesks"
            referencedColumns: ["id"]
          },
        ]
      }
      jobdesks: {
        Row: {
          baking_priority: number | null
          can_cover_guide: boolean
          code: string
          created_at: string
          default_division_name: string | null
          default_shift_hint: string | null
          employment_type: string
          hierarchy_rank: number
          id: string
          is_active: boolean
          is_outlet_schedulable: boolean
          name: string
          supervisor_role: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baking_priority?: number | null
          can_cover_guide?: boolean
          code: string
          created_at?: string
          default_division_name?: string | null
          default_shift_hint?: string | null
          employment_type?: string
          hierarchy_rank?: number
          id?: string
          is_active?: boolean
          is_outlet_schedulable?: boolean
          name: string
          supervisor_role?: string | null
          updated_at?: string
        }
        Update: {
          baking_priority?: number | null
          can_cover_guide?: boolean
          code?: string
          created_at?: string
          default_division_name?: string | null
          default_shift_hint?: string | null
          employment_type?: string
          hierarchy_rank?: number
          id?: string
          is_active?: boolean
          is_outlet_schedulable?: boolean
          name?: string
          supervisor_role?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      schedules: {
        Row: {
          created_at: string
          created_by: string | null
          end_date: string
          id: string
          notes: string | null
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_date: string
          id?: string
          notes?: string | null
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_date?: string
          id?: string
          notes?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      shift_entries: {
        Row: {
          branch_code: string
          created_at: string
          employee_id: string
          id: string
          is_auto_filled: boolean
          schedule_id: string
          shift_code: string
          shift_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_code?: string
          created_at?: string
          employee_id: string
          id?: string
          is_auto_filled?: boolean
          schedule_id: string
          shift_code: string
          shift_date: string
          updated_at?: string
        }
        Update: {
          branch_code?: string
          created_at?: string
          employee_id?: string
          id?: string
          is_auto_filled?: boolean
          schedule_id?: string
          shift_code?: string
          shift_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_entries_branch_code_fkey"
            columns: ["branch_code"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "shift_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_entries_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_requests: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          reason: string | null
          request_type: string
          status: string
          target_date: string
          target_employee_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          reason?: string | null
          request_type: string
          status?: string
          target_date: string
          target_employee_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          reason?: string | null
          request_type?: string
          status?: string
          target_date?: string
          target_employee_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_requests_target_employee_id_fkey"
            columns: ["target_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_crew_swappable_dates: {
        Args: { p_employee_id: string }
        Returns: {
          branch_code: string
          schedule_status: string
          shift_code: string
          shift_date: string
        }[]
      }
      submit_verified_shift_request: {
        Args: {
          p_employee_id: string
          p_pin_code: string
          p_reason: string
          p_request_type: string
          p_target_date: string
          p_target_employee_id: string
        }
        Returns: string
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
