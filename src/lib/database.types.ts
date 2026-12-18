// Automatisch aus dem Supabase-Schema abgeleitet (supabase gen types).
// Bei Schemaänderungen neu generieren: npx supabase gen types typescript --project-id <ref>

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  __InternalSupabase: { PostgrestVersion: "17.2" }
  public: {
    Tables: {
      profiles: {
        Row: { birth_date: string | null; calorie_goal: number | null; carbs_goal: number | null; created_at: string; default_rest_seconds: number; display_name: string | null; fat_goal: number | null; gender: string | null; height_cm: number | null; id: string; protein_goal: number | null; updated_at: string; weekly_workout_goal: number }
        Insert: { birth_date?: string | null; calorie_goal?: number | null; carbs_goal?: number | null; created_at?: string; default_rest_seconds?: number; display_name?: string | null; fat_goal?: number | null; gender?: string | null; height_cm?: number | null; id: string; protein_goal?: number | null; updated_at?: string; weekly_workout_goal?: number }
        Update: { birth_date?: string | null; calorie_goal?: number | null; carbs_goal?: number | null; created_at?: string; default_rest_seconds?: number; display_name?: string | null; fat_goal?: number | null; gender?: string | null; height_cm?: number | null; id?: string; protein_goal?: number | null; updated_at?: string; weekly_workout_goal?: number }
        Relationships: []
      }
      exercises: {
        Row: { created_at: string; description: string | null; equipment: string; id: string; image_path: string | null; name: string; primary_muscle: string; secondary_muscles: string[]; updated_at: string; user_id: string | null }
        Insert: { created_at?: string; description?: string | null; equipment: string; id?: string; image_path?: string | null; name: string; primary_muscle: string; secondary_muscles?: string[]; updated_at?: string; user_id?: string | null }
        Update: { created_at?: string; description?: string | null; equipment?: string; id?: string; image_path?: string | null; name?: string; primary_muscle?: string; secondary_muscles?: string[]; updated_at?: string; user_id?: string | null }
        Relationships: []
      }
      exercise_notes: {
        Row: { created_at: string; exercise_id: string; note: string | null; updated_at: string; user_id: string; working_weight: number | null }
        Insert: { created_at?: string; exercise_id: string; note?: string | null; updated_at?: string; user_id?: string; working_weight?: number | null }
        Update: { created_at?: string; exercise_id?: string; note?: string | null; updated_at?: string; user_id?: string; working_weight?: number | null }
        Relationships: [
          { foreignKeyName: "exercise_notes_exercise_id_fkey"; columns: ["exercise_id"]; isOneToOne: false; referencedRelation: "exercises"; referencedColumns: ["id"] },
        ]
      }
      strength_log: {
        Row: { created_at: string; date: string; exercise_id: string; id: string; note: string | null; reps: number | null; updated_at: string; user_id: string; weight: number }
        Insert: { created_at?: string; date?: string; exercise_id: string; id?: string; note?: string | null; reps?: number | null; updated_at?: string; user_id?: string; weight: number }
        Update: { created_at?: string; date?: string; exercise_id?: string; id?: string; note?: string | null; reps?: number | null; updated_at?: string; user_id?: string; weight?: number }
        Relationships: [
          { foreignKeyName: "strength_log_exercise_id_fkey"; columns: ["exercise_id"]; isOneToOne: false; referencedRelation: "exercises"; referencedColumns: ["id"] },
        ]
      }
      weekly_schedule: {
        Row: { created_at: string; plan_id: string | null; type: string; updated_at: string; user_id: string; weekday: number }
        Insert: { created_at?: string; plan_id?: string | null; type: string; updated_at?: string; user_id?: string; weekday: number }
        Update: { created_at?: string; plan_id?: string | null; type?: string; updated_at?: string; user_id?: string; weekday?: number }
        Relationships: [
          { foreignKeyName: "weekly_schedule_plan_id_user_id_fkey"; columns: ["plan_id", "user_id"]; isOneToOne: false; referencedRelation: "training_plans"; referencedColumns: ["id", "user_id"] },
        ]
      }
      training_plans: {
        Row: { color: string; created_at: string; description: string | null; id: string; muscle_groups: string[]; name: string; updated_at: string; user_id: string }
        Insert: { color?: string; created_at?: string; description?: string | null; id?: string; muscle_groups?: string[]; name: string; updated_at?: string; user_id?: string }
        Update: { color?: string; created_at?: string; description?: string | null; id?: string; muscle_groups?: string[]; name?: string; updated_at?: string; user_id?: string }
        Relationships: []
      }
      plan_exercises: {
        Row: { created_at: string; exercise_id: string; id: string; notes: string | null; plan_id: string; position: number; rest_seconds: number; target_reps: number; target_sets: number; target_weight: number | null; user_id: string }
        Insert: { created_at?: string; exercise_id: string; id?: string; notes?: string | null; plan_id: string; position?: number; rest_seconds?: number; target_reps?: number; target_sets?: number; target_weight?: number | null; user_id?: string }
        Update: { created_at?: string; exercise_id?: string; id?: string; notes?: string | null; plan_id?: string; position?: number; rest_seconds?: number; target_reps?: number; target_sets?: number; target_weight?: number | null; user_id?: string }
        Relationships: [
          { foreignKeyName: "plan_exercises_exercise_id_fkey"; columns: ["exercise_id"]; isOneToOne: false; referencedRelation: "exercises"; referencedColumns: ["id"] },
          { foreignKeyName: "plan_exercises_plan_id_user_id_fkey"; columns: ["plan_id", "user_id"]; isOneToOne: false; referencedRelation: "training_plans"; referencedColumns: ["id", "user_id"] },
        ]
      }
      workout_sessions: {
        Row: { created_at: string; duration_seconds: number; ended_at: string; id: string; name: string; notes: string | null; plan_id: string | null; started_at: string; total_volume: number; updated_at: string; user_id: string }
        Insert: { created_at?: string; duration_seconds?: number; ended_at: string; id: string; name: string; notes?: string | null; plan_id?: string | null; started_at: string; total_volume?: number; updated_at?: string; user_id?: string }
        Update: { created_at?: string; duration_seconds?: number; ended_at?: string; id?: string; name?: string; notes?: string | null; plan_id?: string | null; started_at?: string; total_volume?: number; updated_at?: string; user_id?: string }
        Relationships: [
          { foreignKeyName: "workout_sessions_plan_id_fkey"; columns: ["plan_id"]; isOneToOne: false; referencedRelation: "training_plans"; referencedColumns: ["id"] },
        ]
      }
      workout_exercises: {
        Row: { completed: boolean; created_at: string; exercise_id: string | null; exercise_name: string; id: string; notes: string | null; position: number; primary_muscle: string; session_id: string; user_id: string }
        Insert: { completed?: boolean; created_at?: string; exercise_id?: string | null; exercise_name: string; id: string; notes?: string | null; position?: number; primary_muscle: string; session_id: string; user_id?: string }
        Update: { completed?: boolean; created_at?: string; exercise_id?: string | null; exercise_name?: string; id?: string; notes?: string | null; position?: number; primary_muscle?: string; session_id?: string; user_id?: string }
        Relationships: [
          { foreignKeyName: "workout_exercises_exercise_id_fkey"; columns: ["exercise_id"]; isOneToOne: false; referencedRelation: "exercises"; referencedColumns: ["id"] },
          { foreignKeyName: "workout_exercises_session_id_user_id_fkey"; columns: ["session_id", "user_id"]; isOneToOne: false; referencedRelation: "workout_sessions"; referencedColumns: ["id", "user_id"] },
        ]
      }
      workout_sets: {
        Row: { completed: boolean; created_at: string; id: string; is_warmup: boolean; position: number; reps: number; user_id: string; weight: number; workout_exercise_id: string }
        Insert: { completed?: boolean; created_at?: string; id: string; is_warmup?: boolean; position?: number; reps?: number; user_id?: string; weight?: number; workout_exercise_id: string }
        Update: { completed?: boolean; created_at?: string; id?: string; is_warmup?: boolean; position?: number; reps?: number; user_id?: string; weight?: number; workout_exercise_id?: string }
        Relationships: [
          { foreignKeyName: "workout_sets_workout_exercise_id_user_id_fkey"; columns: ["workout_exercise_id", "user_id"]; isOneToOne: false; referencedRelation: "workout_exercises"; referencedColumns: ["id", "user_id"] },
        ]
      }
      body_weight_entries: {
        Row: { created_at: string; date: string; id: string; note: string | null; updated_at: string; user_id: string; weight: number }
        Insert: { created_at?: string; date: string; id?: string; note?: string | null; updated_at?: string; user_id?: string; weight: number }
        Update: { created_at?: string; date?: string; id?: string; note?: string | null; updated_at?: string; user_id?: string; weight?: number }
        Relationships: []
      }
      body_measurements: {
        Row: { arm_left: number | null; arm_right: number | null; calf_left: number | null; calf_right: number | null; chest: number | null; created_at: string; custom: Json; date: string; hips: number | null; id: string; neck: number | null; note: string | null; shoulders: number | null; thigh_left: number | null; thigh_right: number | null; updated_at: string; user_id: string; waist: number | null }
        Insert: { arm_left?: number | null; arm_right?: number | null; calf_left?: number | null; calf_right?: number | null; chest?: number | null; created_at?: string; custom?: Json; date: string; hips?: number | null; id?: string; neck?: number | null; note?: string | null; shoulders?: number | null; thigh_left?: number | null; thigh_right?: number | null; updated_at?: string; user_id?: string; waist?: number | null }
        Update: { arm_left?: number | null; arm_right?: number | null; calf_left?: number | null; calf_right?: number | null; chest?: number | null; created_at?: string; custom?: Json; date?: string; hips?: number | null; id?: string; neck?: number | null; note?: string | null; shoulders?: number | null; thigh_left?: number | null; thigh_right?: number | null; updated_at?: string; user_id?: string; waist?: number | null }
        Relationships: []
      }
      calendar_events: {
        Row: { created_at: string; date: string; id: string; note: string | null; plan_id: string | null; title: string | null; type: string; updated_at: string; user_id: string }
        Insert: { created_at?: string; date: string; id?: string; note?: string | null; plan_id?: string | null; title?: string | null; type: string; updated_at?: string; user_id?: string }
        Update: { created_at?: string; date?: string; id?: string; note?: string | null; plan_id?: string | null; title?: string | null; type?: string; updated_at?: string; user_id?: string }
        Relationships: [
          { foreignKeyName: "calendar_events_plan_id_fkey"; columns: ["plan_id"]; isOneToOne: false; referencedRelation: "training_plans"; referencedColumns: ["id"] },
        ]
      }
      personal_goals: {
        Row: { achieved_at: string | null; created_at: string; current_value: number | null; deadline: string | null; exercise_id: string | null; goal_type: string; id: string; start_value: number | null; target_value: number; title: string; unit: string | null; updated_at: string; user_id: string }
        Insert: { achieved_at?: string | null; created_at?: string; current_value?: number | null; deadline?: string | null; exercise_id?: string | null; goal_type: string; id?: string; start_value?: number | null; target_value: number; title: string; unit?: string | null; updated_at?: string; user_id?: string }
        Update: { achieved_at?: string | null; created_at?: string; current_value?: number | null; deadline?: string | null; exercise_id?: string | null; goal_type?: string; id?: string; start_value?: number | null; target_value?: number; title?: string; unit?: string | null; updated_at?: string; user_id?: string }
        Relationships: [
          { foreignKeyName: "personal_goals_exercise_id_fkey"; columns: ["exercise_id"]; isOneToOne: false; referencedRelation: "exercises"; referencedColumns: ["id"] },
        ]
      }
      personal_records: {
        Row: { achieved_at: string; created_at: string; exercise_id: string; id: string; previous_value: number | null; record_type: string; reps: number | null; session_id: string; user_id: string; value: number; weight: number | null }
        Insert: { achieved_at: string; created_at?: string; exercise_id: string; id?: string; previous_value?: number | null; record_type: string; reps?: number | null; session_id: string; user_id?: string; value: number; weight?: number | null }
        Update: { achieved_at?: string; created_at?: string; exercise_id?: string; id?: string; previous_value?: number | null; record_type?: string; reps?: number | null; session_id?: string; user_id?: string; value?: number; weight?: number | null }
        Relationships: [
          { foreignKeyName: "personal_records_exercise_id_fkey"; columns: ["exercise_id"]; isOneToOne: false; referencedRelation: "exercises"; referencedColumns: ["id"] },
          { foreignKeyName: "personal_records_session_id_user_id_fkey"; columns: ["session_id", "user_id"]; isOneToOne: false; referencedRelation: "workout_sessions"; referencedColumns: ["id", "user_id"] },
        ]
      }
      progress_photos: {
        Row: { created_at: string; id: string; note: string | null; pose: string; storage_path: string; taken_on: string; user_id: string }
        Insert: { created_at?: string; id?: string; note?: string | null; pose?: string; storage_path: string; taken_on: string; user_id?: string }
        Update: { created_at?: string; id?: string; note?: string | null; pose?: string; storage_path?: string; taken_on?: string; user_id?: string }
        Relationships: []
      }
      nutrition_entries: {
        Row: { calories: number; carbs: number; created_at: string; date: string; fat: number; id: string; label: string | null; protein: number; user_id: string }
        Insert: { calories?: number; carbs?: number; created_at?: string; date: string; fat?: number; id?: string; label?: string | null; protein?: number; user_id?: string }
        Update: { calories?: number; carbs?: number; created_at?: string; date?: string; fat?: number; id?: string; label?: string | null; protein?: number; user_id?: string }
        Relationships: []
      }
    }
    Views: {
      current_records: {
        Row: { achieved_at: string | null; exercise_id: string | null; exercise_name: string | null; id: string | null; previous_value: number | null; primary_muscle: string | null; record_type: string | null; reps: number | null; session_id: string | null; user_id: string | null; value: number | null; weight: number | null }
        Relationships: [
          { foreignKeyName: "personal_records_exercise_id_fkey"; columns: ["exercise_id"]; isOneToOne: false; referencedRelation: "exercises"; referencedColumns: ["id"] },
          { foreignKeyName: "personal_records_session_id_user_id_fkey"; columns: ["session_id", "user_id"]; isOneToOne: false; referencedRelation: "workout_sessions"; referencedColumns: ["id", "user_id"] },
        ]
      }
      workout_set_facts: {
        Row: { exercise_id: string | null; exercise_name: string | null; is_warmup: boolean | null; plan_id: string | null; position: number | null; primary_muscle: string | null; reps: number | null; secondary_muscles: string[] | null; session_id: string | null; set_id: string | null; started_at: string | null; user_id: string | null; volume: number | null; weight: number | null; workout_exercise_id: string | null }
        Relationships: [
          { foreignKeyName: "workout_exercises_exercise_id_fkey"; columns: ["exercise_id"]; isOneToOne: false; referencedRelation: "exercises"; referencedColumns: ["id"] },
          { foreignKeyName: "workout_sessions_plan_id_fkey"; columns: ["plan_id"]; isOneToOne: false; referencedRelation: "training_plans"; referencedColumns: ["id"] },
        ]
      }
    }
    Functions: {
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined }
      last_performance: {
        Args: { exercise_ids: string[] }
        Returns: { exercise_id: string; reps: number; session_id: string; set_position: number; started_at: string; weight: number }[]
      }
      muscle_groups: { Args: Record<PropertyKey, never>; Returns: string[] }
      save_workout: { Args: { payload: Json }; Returns: Json }
      save_push_subscription: { Args: { p_endpoint: string; p_p256dh: string; p_auth: string }; Returns: undefined }
      set_rest_alarm: { Args: { p_fire_at: string; p_label?: string }; Returns: undefined }
      clear_rest_alarm: { Args: Record<PropertyKey, never>; Returns: undefined }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicSchema = Database["public"]
export type Tables<T extends keyof (PublicSchema["Tables"] & PublicSchema["Views"])> =
  (PublicSchema["Tables"] & PublicSchema["Views"])[T] extends { Row: infer R } ? R : never
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
