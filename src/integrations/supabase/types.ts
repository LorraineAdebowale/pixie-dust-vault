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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      asset_tags: {
        Row: {
          created_at: string
          file_id: string
          id: string
          tag_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          file_id: string
          id?: string
          tag_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_id?: string
          id?: string
          tag_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_tags_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      files: {
        Row: {
          blog_mode: boolean
          body: string | null
          created_at: string
          favorite: boolean | null
          hero_image_url: string | null
          hero_prompt: string | null
          id: string
          kind: string
          locked: boolean
          name: string
          size: number
          slug: string | null
          status: string
          storage_path: string
          tags: string[] | null
          thumbnail_path: string | null
          type: string
          updated_at: string
          url: string | null
          user_id: string
        }
        Insert: {
          blog_mode?: boolean
          body?: string | null
          created_at?: string
          favorite?: boolean | null
          hero_image_url?: string | null
          hero_prompt?: string | null
          id?: string
          kind?: string
          locked?: boolean
          name: string
          size: number
          slug?: string | null
          status?: string
          storage_path: string
          tags?: string[] | null
          thumbnail_path?: string | null
          type: string
          updated_at?: string
          url?: string | null
          user_id: string
        }
        Update: {
          blog_mode?: boolean
          body?: string | null
          created_at?: string
          favorite?: boolean | null
          hero_image_url?: string | null
          hero_prompt?: string | null
          id?: string
          kind?: string
          locked?: boolean
          name?: string
          size?: number
          slug?: string | null
          status?: string
          storage_path?: string
          tags?: string[] | null
          thumbnail_path?: string | null
          type?: string
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mood_boards: {
        Row: {
          created_at: string
          id: string
          items: Json
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          items?: Json
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          items?: Json
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      playlist_items: {
        Row: {
          created_at: string
          file_id: string
          id: string
          playlist_id: string
          position: number
          user_id: string
        }
        Insert: {
          created_at?: string
          file_id: string
          id?: string
          playlist_id: string
          position?: number
          user_id: string
        }
        Update: {
          created_at?: string
          file_id?: string
          id?: string
          playlist_id?: string
          position?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "playlist_items_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playlist_items_playlist_id_fkey"
            columns: ["playlist_id"]
            isOneToOne: false
            referencedRelation: "playlists"
            referencedColumns: ["id"]
          },
        ]
      }
      playlists: {
        Row: {
          color: string
          created_at: string
          description: string | null
          icon: string
          id: string
          pinned: boolean
          smart_type: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          pinned?: boolean
          smart_type?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          pinned?: boolean
          smart_type?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      shared_subjects: {
        Row: {
          color: string
          created_at: string
          description: string | null
          icon: string
          id: string
          invite_code: string
          name: string
          owner_id: string
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          invite_code: string
          name: string
          owner_id: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          invite_code?: string
          name?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      subject_subscriptions: {
        Row: {
          created_at: string
          id: string
          subject_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          subject_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          subject_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subject_subscriptions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "shared_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      subject_tags: {
        Row: {
          created_at: string
          id: string
          subject_id: string
          tag: string
        }
        Insert: {
          created_at?: string
          id?: string
          subject_id: string
          tag: string
        }
        Update: {
          created_at?: string
          id?: string
          subject_id?: string
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "subject_tags_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "shared_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      tag_inheritance_rules: {
        Row: {
          child_tag: string
          created_at: string
          id: string
          parent_tag: string
          user_id: string
        }
        Insert: {
          child_tag: string
          created_at?: string
          id?: string
          parent_tag: string
          user_id: string
        }
        Update: {
          child_tag?: string
          created_at?: string
          id?: string
          parent_tag?: string
          user_id?: string
        }
        Relationships: []
      }
      tags: {
        Row: {
          category: string
          color: string | null
          created_at: string
          description: string | null
          id: string
          locked: boolean
          name: string
          user_id: string
        }
        Insert: {
          category?: string
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          locked?: boolean
          name: string
          user_id: string
        }
        Update: {
          category?: string
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          locked?: boolean
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      topic_assets: {
        Row: {
          created_at: string
          file_id: string
          id: string
          position: number
          topic_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          file_id: string
          id?: string
          position?: number
          topic_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_id?: string
          id?: string
          position?: number
          topic_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topic_assets_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topic_subscriptions: {
        Row: {
          created_at: string
          id: string
          topic_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          topic_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          topic_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topic_subscriptions_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topic_tags: {
        Row: {
          created_at: string
          id: string
          tag: string
          topic_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          tag: string
          topic_id: string
        }
        Update: {
          created_at?: string
          id?: string
          tag?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topic_tags_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          color: string
          created_at: string
          description: string | null
          icon: string
          id: string
          invite_code: string | null
          legacy_playlist_id: string | null
          legacy_subject_id: string | null
          name: string
          pinned: boolean
          slug: string | null
          smart_type: string | null
          updated_at: string
          user_id: string
          visibility: string
        }
        Insert: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          invite_code?: string | null
          legacy_playlist_id?: string | null
          legacy_subject_id?: string | null
          name: string
          pinned?: boolean
          slug?: string | null
          smart_type?: string | null
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          invite_code?: string | null
          legacy_playlist_id?: string | null
          legacy_subject_id?: string | null
          name?: string
          pinned?: boolean
          slug?: string | null
          smart_type?: string | null
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: []
      }
      vault_settings: {
        Row: {
          created_at: string
          pin_hash: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          pin_hash: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          pin_hash?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      expand_tags_with_parents: {
        Args: { _tags: string[]; _user_id: string }
        Returns: string[]
      }
      generate_invite_code: { Args: { _name: string }; Returns: string }
      generate_topic_invite_code: { Args: { _name: string }; Returns: string }
      is_subject_owner: {
        Args: { _subject_id: string; _user_id: string }
        Returns: boolean
      }
      is_subject_subscriber: {
        Args: { _subject_id: string; _user_id: string }
        Returns: boolean
      }
      is_topic_owner: {
        Args: { _topic_id: string; _user_id: string }
        Returns: boolean
      }
      is_topic_subscriber: {
        Args: { _topic_id: string; _user_id: string }
        Returns: boolean
      }
      preview_subject_by_code: {
        Args: { _code: string }
        Returns: {
          color: string
          description: string
          icon: string
          id: string
          name: string
          owner_id: string
          subscriber_count: number
          tag_count: number
        }[]
      }
      preview_topic_by_code: {
        Args: { _code: string }
        Returns: {
          asset_count: number
          color: string
          description: string
          icon: string
          id: string
          name: string
          owner_id: string
          slug: string
          subscriber_count: number
        }[]
      }
      redeem_subject_invite: {
        Args: { _code: string }
        Returns: {
          already_subscribed: boolean
          name: string
          subject_id: string
        }[]
      }
      redeem_topic_invite: {
        Args: { _code: string }
        Returns: {
          already_subscribed: boolean
          name: string
          slug: string
          topic_id: string
        }[]
      }
      slugify: { Args: { _input: string }; Returns: string }
      suggest_default_status: {
        Args: { _tag_names: string[]; _user_id: string }
        Returns: string
      }
      tags_have_personal: {
        Args: { _tag_names: string[]; _user_id: string }
        Returns: boolean
      }
      user_accessible_owner_tags: {
        Args: { _user_id: string }
        Returns: {
          owner_id: string
          tag: string
        }[]
      }
      user_accessible_topic_owner_tags: {
        Args: { _user_id: string }
        Returns: {
          owner_id: string
          tag: string
        }[]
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
