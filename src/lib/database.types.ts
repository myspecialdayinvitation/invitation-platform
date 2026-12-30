export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_email: string | null;
          actor_id: string | null;
          created_at: string;
          diff: Json | null;
          entity: string;
          entity_id: string | null;
          id: number;
          invitation_id: string | null;
          ip: string | null;
          summary: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_email?: string | null;
          actor_id?: string | null;
          created_at?: string;
          diff?: Json | null;
          entity: string;
          entity_id?: string | null;
          id?: never;
          invitation_id?: string | null;
          ip?: string | null;
          summary?: string | null;
        };
        Update: {
          action?: string;
          actor_email?: string | null;
          actor_id?: string | null;
          created_at?: string;
          diff?: Json | null;
          entity?: string;
          entity_id?: string | null;
          id?: never;
          invitation_id?: string | null;
          ip?: string | null;
          summary?: string | null;
        };
        Relationships: [];
      };
      client_rsvp_shares: {
        Row: {
          allow_check_in: boolean;
          allow_manual_rsvp: boolean;
          created_at: string;
          enabled: boolean;
          invitation_id: string;
          last_accessed_at: string | null;
          pin_hash: string;
          token: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allow_check_in?: boolean;
          allow_manual_rsvp?: boolean;
          created_at?: string;
          enabled?: boolean;
          invitation_id: string;
          last_accessed_at?: string | null;
          pin_hash: string;
          token: string;
          updated_at?: string;
        };
        Update: {
          allow_check_in?: boolean;
          allow_manual_rsvp?: boolean;
          created_at?: string;
          enabled?: boolean;
          invitation_id?: string;
          last_accessed_at?: string | null;
          pin_hash?: string;
          token?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'client_rsvp_shares_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: true;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
      event_categories: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          group_key: string;
          icon: string | null;
          id: string;
          is_system: boolean;
          name: string;
          recommended_sections: string[];
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          group_key: string;
          icon?: string | null;
          id?: string;
          is_system?: boolean;
          name: string;
          recommended_sections?: string[];
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          group_key?: string;
          icon?: string | null;
          id?: string;
          is_system?: boolean;
          name?: string;
          recommended_sections?: string[];
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'event_categories_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      event_details: {
        Row: {
          address: string | null;
          celebrant_name: string | null;
          contact_email: string | null;
          contact_name: string | null;
          contact_phone: string | null;
          couple_name_1: string | null;
          couple_name_2: string | null;
          created_at: string;
          dress_code: string | null;
          end_at: string | null;
          event_label: string | null;
          host_names: string | null;
          instructions: string | null;
          invitation_id: string;
          latitude: number | null;
          longitude: number | null;
          maps_url: string | null;
          message: string | null;
          motif: string | null;
          start_at: string | null;
          time_zone: string;
          updated_at: string;
          venue_name: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          celebrant_name?: string | null;
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          couple_name_1?: string | null;
          couple_name_2?: string | null;
          created_at?: string;
          dress_code?: string | null;
          end_at?: string | null;
          event_label?: string | null;
          host_names?: string | null;
          instructions?: string | null;
          invitation_id: string;
          latitude?: number | null;
          longitude?: number | null;
          maps_url?: string | null;
          message?: string | null;
          motif?: string | null;
          start_at?: string | null;
          time_zone?: string;
          updated_at?: string;
          venue_name?: string | null;
        };
        Update: {
          address?: string | null;
          celebrant_name?: string | null;
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          couple_name_1?: string | null;
          couple_name_2?: string | null;
          created_at?: string;
          dress_code?: string | null;
          end_at?: string | null;
          event_label?: string | null;
          host_names?: string | null;
          instructions?: string | null;
          invitation_id?: string;
          latitude?: number | null;
          longitude?: number | null;
          maps_url?: string | null;
          message?: string | null;
          motif?: string | null;
          start_at?: string | null;
          time_zone?: string;
          updated_at?: string;
          venue_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'event_details_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: true;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
      guests: {
        Row: {
          allowed_seats: number;
          checked_in_at: string | null;
          checked_in_count: number | null;
          code: string;
          created_at: string;
          email: string | null;
          group_name: string | null;
          id: string;
          invitation_id: string;
          name: string;
          notes: string | null;
          phone: string | null;
          plus_one_allowed: boolean;
          seat_label: string | null;
          table_name: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allowed_seats?: number;
          checked_in_at?: string | null;
          checked_in_count?: number | null;
          code?: string;
          created_at?: string;
          email?: string | null;
          group_name?: string | null;
          id?: string;
          invitation_id: string;
          name: string;
          notes?: string | null;
          phone?: string | null;
          plus_one_allowed?: boolean;
          seat_label?: string | null;
          table_name?: string | null;
          updated_at?: string;
        };
        Update: {
          allowed_seats?: number;
          checked_in_at?: string | null;
          checked_in_count?: number | null;
          code?: string;
          created_at?: string;
          email?: string | null;
          group_name?: string | null;
          id?: string;
          invitation_id?: string;
          name?: string;
          notes?: string | null;
          phone?: string | null;
          plus_one_allowed?: boolean;
          seat_label?: string | null;
          table_name?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'guests_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: false;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
      invitation_sections: {
        Row: {
          content: NonNullable<Json>;
          created_at: string;
          id: string;
          invitation_id: string;
          is_visible: boolean;
          sort_order: number;
          title: string | null;
          type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          content?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          invitation_id: string;
          is_visible?: boolean;
          sort_order?: number;
          title?: string | null;
          type: string;
          updated_at?: string;
        };
        Update: {
          content?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          invitation_id?: string;
          is_visible?: boolean;
          sort_order?: number;
          title?: string | null;
          type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invitation_sections_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: false;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
      invitations: {
        Row: {
          archived_at: string | null;
          category_id: string | null;
          created_at: string;
          deleted_at: string | null;
          guest_data_purged_at: string | null;
          id: string;
          owner_id: string | null;
          published_at: string | null;
          slug: string;
          status: Database['public']['Enums']['invitation_status'];
          template_id: string | null;
          title: string;
          updated_at: string;
          visibility: Database['public']['Enums']['invitation_visibility'];
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          category_id?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          guest_data_purged_at?: string | null;
          id?: string;
          owner_id?: string | null;
          published_at?: string | null;
          slug: string;
          status?: Database['public']['Enums']['invitation_status'];
          template_id?: string | null;
          title: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['invitation_visibility'];
        };
        Update: {
          archived_at?: string | null;
          category_id?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          guest_data_purged_at?: string | null;
          id?: string;
          owner_id?: string | null;
          published_at?: string | null;
          slug?: string;
          status?: Database['public']['Enums']['invitation_status'];
          template_id?: string | null;
          title?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['invitation_visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'invitations_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'event_categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invitations_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invitations_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'templates';
            referencedColumns: ['id'];
          },
        ];
      };
      media_files: {
        Row: {
          alt_text: string | null;
          caption: string | null;
          created_at: string;
          duration_seconds: number | null;
          embed_url: string | null;
          height: number | null;
          id: string;
          kind: Database['public']['Enums']['media_kind'];
          mime_type: string | null;
          original_name: string | null;
          size_bytes: number | null;
          storage_bucket: string;
          storage_key: string | null;
          updated_at: string;
          uploader_id: string | null;
          variants: NonNullable<Json>;
          width: number | null;
        };
        ComputedFields: never;
        Insert: {
          alt_text?: string | null;
          caption?: string | null;
          created_at?: string;
          duration_seconds?: number | null;
          embed_url?: string | null;
          height?: number | null;
          id?: string;
          kind: Database['public']['Enums']['media_kind'];
          mime_type?: string | null;
          original_name?: string | null;
          size_bytes?: number | null;
          storage_bucket?: string;
          storage_key?: string | null;
          updated_at?: string;
          uploader_id?: string | null;
          variants?: NonNullable<Json>;
          width?: number | null;
        };
        Update: {
          alt_text?: string | null;
          caption?: string | null;
          created_at?: string;
          duration_seconds?: number | null;
          embed_url?: string | null;
          height?: number | null;
          id?: string;
          kind?: Database['public']['Enums']['media_kind'];
          mime_type?: string | null;
          original_name?: string | null;
          size_bytes?: number | null;
          storage_bucket?: string;
          storage_key?: string | null;
          updated_at?: string;
          uploader_id?: string | null;
          variants?: NonNullable<Json>;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'media_files_uploader_id_fkey';
            columns: ['uploader_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      media_usages: {
        Row: {
          caption_override: string | null;
          created_at: string;
          crop: Json | null;
          focal_point: Json | null;
          id: string;
          invitation_id: string;
          media_id: string;
          role: string;
          section_id: string | null;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          caption_override?: string | null;
          created_at?: string;
          crop?: Json | null;
          focal_point?: Json | null;
          id?: string;
          invitation_id: string;
          media_id: string;
          role: string;
          section_id?: string | null;
          sort_order?: number;
        };
        Update: {
          caption_override?: string | null;
          created_at?: string;
          crop?: Json | null;
          focal_point?: Json | null;
          id?: string;
          invitation_id?: string;
          media_id?: string;
          role?: string;
          section_id?: string | null;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'media_usages_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: false;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'media_usages_media_id_fkey';
            columns: ['media_id'];
            isOneToOne: false;
            referencedRelation: 'media_files';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'media_usages_section_id_invitation_id_fkey';
            columns: ['section_id', 'invitation_id'];
            isOneToOne: false;
            referencedRelation: 'invitation_sections';
            referencedColumns: ['id', 'invitation_id'];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          id: string;
          invitation_id: string | null;
          payload: NonNullable<Json>;
          read_at: string | null;
          recipient_id: string | null;
          title: string;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          id?: string;
          invitation_id?: string | null;
          payload?: NonNullable<Json>;
          read_at?: string | null;
          recipient_id?: string | null;
          title: string;
          type: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          id?: string;
          invitation_id?: string | null;
          payload?: NonNullable<Json>;
          read_at?: string | null;
          recipient_id?: string | null;
          title?: string;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: false;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_recipient_id_fkey';
            columns: ['recipient_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          email: string;
          id: string;
          role: Database['public']['Enums']['app_role'];
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name?: string | null;
          email: string;
          id: string;
          role?: Database['public']['Enums']['app_role'];
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          email?: string;
          id?: string;
          role?: Database['public']['Enums']['app_role'];
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      program_items: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          image_media_id: string | null;
          image_url: string | null;
          invitation_id: string;
          location: string | null;
          sort_order: number;
          starts_at: string | null;
          time_label: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          image_media_id?: string | null;
          image_url?: string | null;
          invitation_id: string;
          location?: string | null;
          sort_order?: number;
          starts_at?: string | null;
          time_label?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          image_media_id?: string | null;
          image_url?: string | null;
          invitation_id?: string;
          location?: string | null;
          sort_order?: number;
          starts_at?: string | null;
          time_label?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'program_items_image_media_id_fkey';
            columns: ['image_media_id'];
            isOneToOne: false;
            referencedRelation: 'media_files';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'program_items_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: false;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
      rsvp_rate_events: {
        Row: {
          bucket: string;
          created_at: string;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          created_at?: string;
          id?: never;
        };
        Update: {
          bucket?: string;
          created_at?: string;
          id?: never;
        };
        Relationships: [];
      };
      rsvp_responses: {
        Row: {
          answers: NonNullable<Json>;
          attendance: Database['public']['Enums']['rsvp_attendance'];
          attendee_count: number;
          companions: NonNullable<Json>;
          consent_at: string | null;
          created_at: string;
          deleted_at: string | null;
          device_hash: string | null;
          dietary: string | null;
          email_norm: string | null;
          guest_id: string | null;
          id: string;
          invitation_id: string;
          ip_hash: string | null;
          is_test: boolean;
          meal: string | null;
          message: string | null;
          phone_norm: string | null;
          requests: string | null;
          respondent_email: string | null;
          respondent_name: string;
          respondent_phone: string | null;
          source: Database['public']['Enums']['rsvp_source'];
          submitted_at: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          attendance: Database['public']['Enums']['rsvp_attendance'];
          attendee_count?: number;
          companions?: NonNullable<Json>;
          consent_at?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          device_hash?: string | null;
          dietary?: string | null;
          email_norm?: never;
          guest_id?: string | null;
          id?: string;
          invitation_id: string;
          ip_hash?: string | null;
          is_test?: boolean;
          meal?: string | null;
          message?: string | null;
          phone_norm?: never;
          requests?: string | null;
          respondent_email?: string | null;
          respondent_name: string;
          respondent_phone?: string | null;
          source?: Database['public']['Enums']['rsvp_source'];
          submitted_at?: string;
          updated_at?: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          attendance?: Database['public']['Enums']['rsvp_attendance'];
          attendee_count?: number;
          companions?: NonNullable<Json>;
          consent_at?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          device_hash?: string | null;
          dietary?: string | null;
          email_norm?: never;
          guest_id?: string | null;
          id?: string;
          invitation_id?: string;
          ip_hash?: string | null;
          is_test?: boolean;
          meal?: string | null;
          message?: string | null;
          phone_norm?: never;
          requests?: string | null;
          respondent_email?: string | null;
          respondent_name?: string;
          respondent_phone?: string | null;
          source?: Database['public']['Enums']['rsvp_source'];
          submitted_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'rsvp_responses_guest_id_invitation_id_fkey';
            columns: ['guest_id', 'invitation_id'];
            isOneToOne: false;
            referencedRelation: 'guests';
            referencedColumns: ['id', 'invitation_id'];
          },
          {
            foreignKeyName: 'rsvp_responses_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: false;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
      rsvp_settings: {
        Row: {
          allow_plus_one: boolean;
          attendance_options: Database['public']['Enums']['rsvp_attendance'][];
          collect_dietary: boolean;
          collect_email: boolean;
          collect_meal: boolean;
          collect_message: boolean;
          collect_phone: boolean;
          collect_requests: boolean;
          confirmation_message: string | null;
          created_at: string;
          custom_questions: NonNullable<Json>;
          deadline: string | null;
          email_guest_confirmation: boolean;
          enabled: boolean;
          invitation_id: string;
          max_per_guest: number;
          meal_options: string[];
          privacy_notice: string | null;
          require_guest_code: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allow_plus_one?: boolean;
          attendance_options?: Database['public']['Enums']['rsvp_attendance'][];
          collect_dietary?: boolean;
          collect_email?: boolean;
          collect_meal?: boolean;
          collect_message?: boolean;
          collect_phone?: boolean;
          collect_requests?: boolean;
          confirmation_message?: string | null;
          created_at?: string;
          custom_questions?: NonNullable<Json>;
          deadline?: string | null;
          email_guest_confirmation?: boolean;
          enabled?: boolean;
          invitation_id: string;
          max_per_guest?: number;
          meal_options?: string[];
          privacy_notice?: string | null;
          require_guest_code?: boolean;
          updated_at?: string;
        };
        Update: {
          allow_plus_one?: boolean;
          attendance_options?: Database['public']['Enums']['rsvp_attendance'][];
          collect_dietary?: boolean;
          collect_email?: boolean;
          collect_meal?: boolean;
          collect_message?: boolean;
          collect_phone?: boolean;
          collect_requests?: boolean;
          confirmation_message?: string | null;
          created_at?: string;
          custom_questions?: NonNullable<Json>;
          deadline?: string | null;
          email_guest_confirmation?: boolean;
          enabled?: boolean;
          invitation_id?: string;
          max_per_guest?: number;
          meal_options?: string[];
          privacy_notice?: string | null;
          require_guest_code?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'rsvp_settings_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: true;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
      section_snippets: {
        Row: {
          content: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          title: string | null;
          type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          content?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          title?: string | null;
          type: string;
          updated_at?: string;
        };
        Update: {
          content?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          title?: string | null;
          type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'section_snippets_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      site_rebuild_requests: {
        Row: {
          detail: string | null;
          id: number;
          outcome: string;
          reason: string | null;
          requested_at: string;
          requested_by: string | null;
          slug: string | null;
        };
        ComputedFields: never;
        Insert: {
          detail?: string | null;
          id?: never;
          outcome: string;
          reason?: string | null;
          requested_at?: string;
          requested_by?: string | null;
          slug?: string | null;
        };
        Update: {
          detail?: string | null;
          id?: never;
          outcome?: string;
          reason?: string | null;
          requested_at?: string;
          requested_by?: string | null;
          slug?: string | null;
        };
        Relationships: [];
      };
      templates: {
        Row: {
          category_id: string | null;
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          is_system: boolean;
          name: string;
          preview_image_url: string | null;
          sections_json: NonNullable<Json>;
          slug: string;
          sort_order: number;
          tags: string[];
          theme_json: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          is_system?: boolean;
          name: string;
          preview_image_url?: string | null;
          sections_json?: NonNullable<Json>;
          slug: string;
          sort_order?: number;
          tags?: string[];
          theme_json?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          category_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          is_system?: boolean;
          name?: string;
          preview_image_url?: string | null;
          sections_json?: NonNullable<Json>;
          slug?: string;
          sort_order?: number;
          tags?: string[];
          theme_json?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'templates_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'event_categories';
            referencedColumns: ['id'];
          },
        ];
      };
      theme_settings: {
        Row: {
          advanced_typography: Json | null;
          animation_level: string;
          background: NonNullable<Json>;
          button_style: string;
          created_at: string;
          decorations: NonNullable<Json>;
          font_pair_preset: string;
          invitation_id: string;
          options: NonNullable<Json>;
          palette: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          advanced_typography?: Json | null;
          animation_level?: string;
          background?: NonNullable<Json>;
          button_style?: string;
          created_at?: string;
          decorations?: NonNullable<Json>;
          font_pair_preset?: string;
          invitation_id: string;
          options?: NonNullable<Json>;
          palette?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          advanced_typography?: Json | null;
          animation_level?: string;
          background?: NonNullable<Json>;
          button_style?: string;
          created_at?: string;
          decorations?: NonNullable<Json>;
          font_pair_preset?: string;
          invitation_id?: string;
          options?: NonNullable<Json>;
          palette?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'theme_settings_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: true;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
      wishes: {
        Row: {
          created_at: string;
          guest_id: string | null;
          id: string;
          invitation_id: string;
          ip_hash: string | null;
          message: string;
          moderated_at: string | null;
          moderated_by: string | null;
          name: string;
          status: Database['public']['Enums']['wish_status'];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          guest_id?: string | null;
          id?: string;
          invitation_id: string;
          ip_hash?: string | null;
          message: string;
          moderated_at?: string | null;
          moderated_by?: string | null;
          name: string;
          status?: Database['public']['Enums']['wish_status'];
        };
        Update: {
          created_at?: string;
          guest_id?: string | null;
          id?: string;
          invitation_id?: string;
          ip_hash?: string | null;
          message?: string;
          moderated_at?: string | null;
          moderated_by?: string | null;
          name?: string;
          status?: Database['public']['Enums']['wish_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'wishes_guest_id_invitation_id_fkey';
            columns: ['guest_id', 'invitation_id'];
            isOneToOne: false;
            referencedRelation: 'guests';
            referencedColumns: ['id', 'invitation_id'];
          },
          {
            foreignKeyName: 'wishes_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: false;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      _client_rsvp_payload: {
        Args: { p_allow_check_in: boolean; p_allow_manual: boolean; p_invitation_id: string };
        Returns: Json;
      };
      admin_revoke_client_rsvp_share: { Args: { p_invitation_id: string }; Returns: undefined };
      admin_upsert_client_rsvp_share: {
        Args: {
          p_allow_check_in?: boolean;
          p_allow_manual_rsvp?: boolean;
          p_invitation_id: string;
          p_pin?: string;
          p_regenerate_token?: boolean;
        };
        Returns: Json;
      };
      backup_remap_column: {
        Args: { p_col: string; p_map: Json; p_null_missing: boolean; p_rows: Json };
        Returns: Json;
      };
      clear_test_rsvps: { Args: { p_invitation_id: string }; Returns: number };
      client_rsvp_check_in: {
        Args: { p_checked_in: boolean; p_count?: number; p_guest_id: string; p_pin: string; p_token: string };
        Returns: Json;
      };
      client_rsvp_meta: { Args: { p_token: string }; Returns: Json };
      client_rsvp_record_manual: {
        Args: {
          p_attendance: string;
          p_attendee_count?: number;
          p_dietary?: string;
          p_message?: string;
          p_name: string;
          p_phone?: string;
          p_pin: string;
          p_token: string;
        };
        Returns: Json;
      };
      client_rsvp_unlock: { Args: { p_pin: string; p_token: string }; Returns: Json };
      dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      duplicate_invitation: { Args: { new_slug: string; src: string }; Returns: string };
      erase_guest_data: { Args: { p_guest_id?: string; p_response_id?: string }; Returns: Json };
      generate_guest_code: { Args: { p_length?: number }; Returns: string };
      get_invitation_for_guest_core: { Args: { p_code: string; p_slug: string }; Returns: Json };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_invitation_public: { Args: { p_invitation_id: string }; Returns: boolean };
      is_media_public: { Args: { p_media_id: string }; Returns: boolean };
      lookup_test_rsvp: { Args: { p_code: string; p_invitation_id: string }; Returns: Json };
      media_replace_file: {
        Args: {
          p_duration: number;
          p_height: number;
          p_media_id: string;
          p_mime_type: string;
          p_original_name: string;
          p_size_bytes: number;
          p_storage_key: string;
          p_url_map: Json;
          p_variants: Json;
          p_width: number;
        };
        Returns: number;
      };
      media_where_used: {
        Args: { p_media_id: string };
        Returns: {
          deleted: boolean;
          invitation_id: string;
          role: string;
          section_type: string;
          slug: string;
          status: Database['public']['Enums']['invitation_status'];
          title: string;
        }[];
      };
      purge_guest_pii: { Args: { p_days: number; p_dry_run?: boolean }; Returns: Json };
      refresh_section_media: { Args: { p_section_id: string }; Returns: undefined };
      restore_backup: { Args: { p_data: Json; p_dry_run?: boolean; p_strategy: string }; Returns: Json };
      restore_backup_table: { Args: { p_rows: Json; p_strategy: string; p_table: string }; Returns: Json };
      rsvp_clean_text: { Args: { p: string; p_max: number }; Returns: string };
      rsvp_lookup_core: { Args: { p: Json }; Returns: Json };
      rsvp_max_attendees: {
        Args: {
          p_guest: Omit<
            Database['public']['Tables']['guests']['Row'],
            Database['public']['Tables']['guests']['ComputedFields']
          >;
          p_settings: Omit<
            Database['public']['Tables']['rsvp_settings']['Row'],
            Database['public']['Tables']['rsvp_settings']['ComputedFields']
          >;
        };
        Returns: number;
      };
      rsvp_rate_hit: {
        Args: { p_bucket: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      rsvp_response_json: { Args: { p_id: string }; Returns: Json };
      rsvp_stats: { Args: { p_invitation_id?: string }; Returns: Json };
      rsvp_submit_core: { Args: { p: Json }; Returns: Json };
      save_invitation: { Args: { p_data: Json; p_id: string }; Returns: string };
      submit_test_rsvp: { Args: { p: Json; p_invitation_id: string }; Returns: Json };
      wish_submit_core: { Args: { p: Json }; Returns: Json };
    };
    Enums: {
      app_role: 'super_admin' | 'admin' | 'editor' | 'viewer';
      invitation_status: 'draft' | 'published' | 'archived';
      invitation_visibility: 'public' | 'private';
      media_kind: 'image' | 'video' | 'audio' | 'embed';
      rsvp_attendance: 'accept' | 'decline' | 'maybe';
      rsvp_source: 'guest' | 'manual';
      wish_status: 'pending' | 'approved' | 'hidden';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ['super_admin', 'admin', 'editor', 'viewer'],
      invitation_status: ['draft', 'published', 'archived'],
      invitation_visibility: ['public', 'private'],
      media_kind: ['image', 'video', 'audio', 'embed'],
      rsvp_attendance: ['accept', 'decline', 'maybe'],
      rsvp_source: ['guest', 'manual'],
      wish_status: ['pending', 'approved', 'hidden'],
    },
  },
} as const;
