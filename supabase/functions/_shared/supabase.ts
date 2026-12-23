export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '13.0.4'
  }
  public: {
    Tables: {
      card_enrichment_attempts: {
        Row: {
          best_score: number | null
          card_id: string
          created_at: string
          error: string | null
          id: number
          image_url: string | null
          matched_title: string | null
          outcome: string
          results: number | null
          run_id: string
          vendor: string | null
          with_image: number | null
        }
        ComputedFields: never
        Insert: {
          best_score?: number | null
          card_id: string
          created_at?: string
          error?: string | null
          id?: never
          image_url?: string | null
          matched_title?: string | null
          outcome: string
          results?: number | null
          run_id: string
          vendor?: string | null
          with_image?: number | null
        }
        Update: {
          best_score?: number | null
          card_id?: string
          created_at?: string
          error?: string | null
          id?: never
          image_url?: string | null
          matched_title?: string | null
          outcome?: string
          results?: number | null
          run_id?: string
          vendor?: string | null
          with_image?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'card_enrichment_attempts_card_id_fkey'
            columns: ['card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'card_enrichment_attempts_run_id_fkey'
            columns: ['run_id']
            isOneToOne: false
            referencedRelation: 'enrichment_runs'
            referencedColumns: ['id']
          },
        ]
      }
      card_images: {
        Row: {
          bytes: number | null
          card_id: string | null
          content_type: string | null
          created_at: string
          height: number | null
          id: string
          image_cache_id: string | null
          is_primary: boolean
          kind: string | null
          legacy_key: string | null
          provider: string | null
          quality_score: number | null
          source_url: string | null
          status: string
          storage_path: string | null
          updated_at: string
          url_hash: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          bytes?: number | null
          card_id?: string | null
          content_type?: string | null
          created_at?: string
          height?: number | null
          id?: string
          image_cache_id?: string | null
          is_primary?: boolean
          kind?: string | null
          legacy_key?: string | null
          provider?: string | null
          quality_score?: number | null
          source_url?: string | null
          status?: string
          storage_path?: string | null
          updated_at?: string
          url_hash?: string | null
          width?: number | null
        }
        Update: {
          bytes?: number | null
          card_id?: string | null
          content_type?: string | null
          created_at?: string
          height?: number | null
          id?: string
          image_cache_id?: string | null
          is_primary?: boolean
          kind?: string | null
          legacy_key?: string | null
          provider?: string | null
          quality_score?: number | null
          source_url?: string | null
          status?: string
          storage_path?: string | null
          updated_at?: string
          url_hash?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'card_images_card_id_fkey'
            columns: ['card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'card_images_image_cache_id_fkey'
            columns: ['image_cache_id']
            isOneToOne: false
            referencedRelation: 'image_cache'
            referencedColumns: ['id']
          },
        ]
      }
      card_price_history: {
        Row: {
          card_id: string
          grade: string
          id: string
          price_cents: number
          recorded_at: string
          recorded_date: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          grade: string
          id?: string
          price_cents: number
          recorded_at?: string
          recorded_date?: never
        }
        Update: {
          card_id?: string
          grade?: string
          id?: string
          price_cents?: number
          recorded_at?: string
          recorded_date?: never
        }
        Relationships: [
          {
            foreignKeyName: 'card_price_history_card_id_fkey'
            columns: ['card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
        ]
      }
      card_price_refresh_attempts: {
        Row: {
          card_id: string
          cardhedge_id: string | null
          created_at: string
          error: string | null
          grades: number | null
          id: number
          match_confidence: number | null
          matched_description: string | null
          outcome: string
          run_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          cardhedge_id?: string | null
          created_at?: string
          error?: string | null
          grades?: number | null
          id?: never
          match_confidence?: number | null
          matched_description?: string | null
          outcome: string
          run_id: string
        }
        Update: {
          card_id?: string
          cardhedge_id?: string | null
          created_at?: string
          error?: string | null
          grades?: number | null
          id?: never
          match_confidence?: number | null
          matched_description?: string | null
          outcome?: string
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'card_price_refresh_attempts_card_id_fkey'
            columns: ['card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'card_price_refresh_attempts_run_id_fkey'
            columns: ['run_id']
            isOneToOne: false
            referencedRelation: 'price_refresh_runs'
            referencedColumns: ['id']
          },
        ]
      }
      card_variants: {
        Row: {
          card_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          card_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: 'card_variants_card_id_fkey'
            columns: ['card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
        ]
      }
      cardhedger_budget: {
        Row: {
          daily_limit: number
          endpoint_class: string
          scheduled_share: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          daily_limit: number
          endpoint_class: string
          scheduled_share?: number
          updated_at?: string
        }
        Update: {
          daily_limit?: number
          endpoint_class?: string
          scheduled_share?: number
          updated_at?: string
        }
        Relationships: []
      }
      cardhedger_calls: {
        Row: {
          budget_denied: boolean
          called_at: string
          caller: string
          duration_ms: number | null
          endpoint: string
          endpoint_class: string
          error: string | null
          id: number
          rate_limited: boolean
          retries: number
          scheduled: boolean
          status: number | null
        }
        ComputedFields: never
        Insert: {
          budget_denied?: boolean
          called_at?: string
          caller: string
          duration_ms?: number | null
          endpoint: string
          endpoint_class: string
          error?: string | null
          id?: never
          rate_limited?: boolean
          retries?: number
          scheduled?: boolean
          status?: number | null
        }
        Update: {
          budget_denied?: boolean
          called_at?: string
          caller?: string
          duration_ms?: number | null
          endpoint?: string
          endpoint_class?: string
          error?: string | null
          id?: never
          rate_limited?: boolean
          retries?: number
          scheduled?: boolean
          status?: number | null
        }
        Relationships: []
      }
      cardhedger_usage: {
        Row: {
          day: string
          denied: number
          endpoint_class: string
          scheduled_used: number
          used: number
        }
        ComputedFields: never
        Insert: {
          day: string
          denied?: number
          endpoint_class: string
          scheduled_used?: number
          used?: number
        }
        Update: {
          day?: string
          denied?: number
          endpoint_class?: string
          scheduled_used?: number
          used?: number
        }
        Relationships: [
          {
            foreignKeyName: 'cardhedger_usage_endpoint_class_fkey'
            columns: ['endpoint_class']
            isOneToOne: false
            referencedRelation: 'cardhedger_budget'
            referencedColumns: ['endpoint_class']
          },
        ]
      }
      cards: {
        Row: {
          back_id: string | null
          back_image_id: string | null
          card_number: string | null
          created_at: string | null
          created_by: string | null
          enriched_at: string | null
          enrichment_locked_at: string | null
          extra_image_ids: string[] | null
          extras: string[] | null
          front_id: string | null
          front_image_id: string | null
          genre: string
          grades_prices: NonNullable<Json>
          id: string
          is_manual: boolean
          last_updated: string
          latest_price: number | null
          name: string
          parallel: string | null
          player: string | null
          price_refresh_attempted_at: string | null
          price_refresh_locked_at: string | null
          price_refresh_status: string | null
          prices_refreshed_at: string | null
          release_date: string | null
          sealed: boolean
          search_vector: unknown
          set_name: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          back_id?: string | null
          back_image_id?: string | null
          card_number?: string | null
          created_at?: string | null
          created_by?: string | null
          enriched_at?: string | null
          enrichment_locked_at?: string | null
          extra_image_ids?: string[] | null
          extras?: string[] | null
          front_id?: string | null
          front_image_id?: string | null
          genre: string
          grades_prices?: NonNullable<Json>
          id?: string
          is_manual?: boolean
          last_updated?: string
          latest_price?: number | null
          name: string
          parallel?: string | null
          player?: string | null
          price_refresh_attempted_at?: string | null
          price_refresh_locked_at?: string | null
          price_refresh_status?: string | null
          prices_refreshed_at?: string | null
          release_date?: string | null
          sealed?: boolean
          search_vector?: never
          set_name: string
          year?: number | null
        }
        Update: {
          back_id?: string | null
          back_image_id?: string | null
          card_number?: string | null
          created_at?: string | null
          created_by?: string | null
          enriched_at?: string | null
          enrichment_locked_at?: string | null
          extra_image_ids?: string[] | null
          extras?: string[] | null
          front_id?: string | null
          front_image_id?: string | null
          genre?: string
          grades_prices?: NonNullable<Json>
          id?: string
          is_manual?: boolean
          last_updated?: string
          latest_price?: number | null
          name?: string
          parallel?: string | null
          player?: string | null
          price_refresh_attempted_at?: string | null
          price_refresh_locked_at?: string | null
          price_refresh_status?: string | null
          prices_refreshed_at?: string | null
          release_date?: string | null
          sealed?: boolean
          search_vector?: never
          set_name?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'cards_back_image_id_fkey'
            columns: ['back_image_id']
            isOneToOne: false
            referencedRelation: 'card_images'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cards_front_image_id_fkey'
            columns: ['front_image_id']
            isOneToOne: false
            referencedRelation: 'card_images'
            referencedColumns: ['id']
          },
        ]
      }
      client_errors: {
        Row: {
          context: string
          created_at: string
          id: number
          message: string
          metadata: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          context: string
          created_at?: string
          id?: never
          message: string
          metadata?: Json | null
          user_id?: string | null
        }
        Update: {
          context?: string
          created_at?: string
          id?: never
          message?: string
          metadata?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      collection_background_queue: {
        Row: {
          collection_id: string
          queued_at: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          queued_at?: string
        }
        Update: {
          collection_id?: string
          queued_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'collection_background_queue_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: true
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_background_queue_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: true
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_background_queue_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: true
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
        ]
      }
      collection_group: {
        Row: {
          created_at: string
          id: string
          is_system: boolean
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_system?: boolean
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_system?: boolean
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      collection_group_items: {
        Row: {
          added_at: string
          collection_id: string
          group_id: string
          last_viewed_at: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          collection_id: string
          group_id: string
          last_viewed_at?: string
        }
        Update: {
          added_at?: string
          collection_id?: string
          group_id?: string
          last_viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'collection_group_items_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_group_items_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_group_items_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_group_items_group_id_fkey'
            columns: ['group_id']
            isOneToOne: false
            referencedRelation: 'collection_group'
            referencedColumns: ['id']
          },
        ]
      }
      collection_item_events: {
        Row: {
          collection_id: string
          grade_condition_id: string | null
          id: string
          occurred_at: string
          quantity_delta: number
          ref_id: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          grade_condition_id?: string | null
          id?: string
          occurred_at?: string
          quantity_delta: number
          ref_id: string
        }
        Update: {
          collection_id?: string
          grade_condition_id?: string | null
          id?: string
          occurred_at?: string
          quantity_delta?: number
          ref_id?: string
        }
        Relationships: []
      }
      collection_item_images: {
        Row: {
          collection_item_id: string
          created_at: string
          height: number | null
          id: string
          image_cache_id: string
          is_primary: boolean
          position: number
          storage_path: string
          user_id: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          collection_item_id: string
          created_at?: string
          height?: number | null
          id?: string
          image_cache_id: string
          is_primary?: boolean
          position?: number
          storage_path: string
          user_id: string
          width?: number | null
        }
        Update: {
          collection_item_id?: string
          created_at?: string
          height?: number | null
          id?: string
          image_cache_id?: string
          is_primary?: boolean
          position?: number
          storage_path?: string
          user_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'collection_item_images_collection_item_id_fkey'
            columns: ['collection_item_id']
            isOneToOne: false
            referencedRelation: 'collection_items'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_item_images_image_cache_id_fkey'
            columns: ['image_cache_id']
            isOneToOne: false
            referencedRelation: 'image_cache'
            referencedColumns: ['id']
          },
        ]
      }
      collection_item_private: {
        Row: {
          collection_item_id: string
          condition_notes: string | null
          cost_basis_cents: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collection_item_id: string
          condition_notes?: string | null
          cost_basis_cents?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          collection_item_id?: string
          condition_notes?: string | null
          cost_basis_cents?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'collection_item_private_collection_item_id_fkey'
            columns: ['collection_item_id']
            isOneToOne: true
            referencedRelation: 'collection_items'
            referencedColumns: ['id']
          },
        ]
      }
      collection_items: {
        Row: {
          asking_currency: string
          asking_price_cents: number | null
          collection_id: string
          collection_ref: string | null
          created_at: string
          grade_condition_id: string | null
          grading_company: string | null
          held_quantity: number
          id: string
          item_kind: Database['public']['Enums']['item_kind']
          mirror_of: string | null
          position: number
          price_snapshot: Json | null
          price_snapshot_at: string | null
          quantity: number
          ref_id: string
          serial_number: string | null
          source_offer_item_id: string | null
          updated_at: string
          user_id: string
          variants: string[] | null
          _insert_mirror: undefined | null
        }
        ComputedFields: '_insert_mirror'
        Insert: {
          asking_currency?: string
          asking_price_cents?: number | null
          collection_id: string
          collection_ref?: string | null
          created_at?: string
          grade_condition_id?: string | null
          grading_company?: string | null
          held_quantity?: number
          id?: string
          item_kind?: Database['public']['Enums']['item_kind']
          mirror_of?: string | null
          position?: number
          price_snapshot?: Json | null
          price_snapshot_at?: string | null
          quantity: number
          ref_id: string
          serial_number?: string | null
          source_offer_item_id?: string | null
          updated_at?: string
          user_id: string
          variants?: string[] | null
        }
        Update: {
          asking_currency?: string
          asking_price_cents?: number | null
          collection_id?: string
          collection_ref?: string | null
          created_at?: string
          grade_condition_id?: string | null
          grading_company?: string | null
          held_quantity?: number
          id?: string
          item_kind?: Database['public']['Enums']['item_kind']
          mirror_of?: string | null
          position?: number
          price_snapshot?: Json | null
          price_snapshot_at?: string | null
          quantity?: number
          ref_id?: string
          serial_number?: string | null
          source_offer_item_id?: string | null
          updated_at?: string
          user_id?: string
          variants?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: 'collection_items_collection_fk'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_items_collection_fk'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_items_collection_fk'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_items_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_items_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_items_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_items_collection_ref_fkey'
            columns: ['collection_ref']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_items_collection_ref_fkey'
            columns: ['collection_ref']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_items_collection_ref_fkey'
            columns: ['collection_ref']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_items_grade_condition_id_fkey'
            columns: ['grade_condition_id']
            isOneToOne: false
            referencedRelation: 'grade_conditions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_items_mirror_of_fkey'
            columns: ['mirror_of']
            isOneToOne: false
            referencedRelation: 'collection_items'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_items_source_offer_item_id_fkey'
            columns: ['source_offer_item_id']
            isOneToOne: false
            referencedRelation: 'offer_items'
            referencedColumns: ['id']
          },
        ]
      }
      collection_stats: {
        Row: {
          collection_id: string
          item_count: number
          last_item_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          item_count?: number
          last_item_at?: string | null
          updated_at?: string
        }
        Update: {
          collection_id?: string
          item_count?: number
          last_item_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'collection_stats_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: true
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_stats_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: true
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_stats_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: true
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
        ]
      }
      collection_tags: {
        Row: {
          collection_id: string
          created_at: string
          tag_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          created_at?: string
          tag_id: string
          user_id: string
        }
        Update: {
          collection_id?: string
          created_at?: string
          tag_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'collection_tags_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_tags_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_tags_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_tags_tag_id_fkey'
            columns: ['tag_id']
            isOneToOne: false
            referencedRelation: 'tags'
            referencedColumns: ['id']
          },
        ]
      }
      collection_totals: {
        Row: {
          collection_id: string
          computed_at: string
          quantity_total: number
          total_cents: number
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          computed_at?: string
          quantity_total?: number
          total_cents?: number
        }
        Update: {
          collection_id?: string
          computed_at?: string
          quantity_total?: number
          total_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: 'collection_totals_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: true
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_totals_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: true
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_totals_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: true
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
        ]
      }
      collection_value_history: {
        Row: {
          collection_id: string
          id: string
          quantity_total: number
          snapshotted_at: string
          total_cents: number
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          id?: string
          quantity_total?: number
          snapshotted_at?: string
          total_cents: number
        }
        Update: {
          collection_id?: string
          id?: string
          quantity_total?: number
          snapshotted_at?: string
          total_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: 'collection_value_history_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_value_history_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_value_history_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
        ]
      }
      collections: {
        Row: {
          accent_color: string | null
          background_image_id: string | null
          cover_image_url: string | null
          created_at: string
          default_background_card_id: string | null
          description: string | null
          hide_sold_items: boolean | null
          icon_key: string | null
          id: string
          is_listing_default: boolean
          is_selling: boolean | null
          is_storefront: boolean | null
          is_vault: boolean | null
          is_wishlist: boolean
          item_sort: string
          name: string
          updated_at: string
          user_id: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          background_image_id?: string | null
          cover_image_url?: string | null
          created_at?: string
          default_background_card_id?: string | null
          description?: string | null
          hide_sold_items?: boolean | null
          icon_key?: string | null
          id?: string
          is_listing_default?: boolean
          is_selling?: boolean | null
          is_storefront?: boolean | null
          is_vault?: boolean | null
          is_wishlist?: boolean
          item_sort?: string
          name: string
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          accent_color?: string | null
          background_image_id?: string | null
          cover_image_url?: string | null
          created_at?: string
          default_background_card_id?: string | null
          description?: string | null
          hide_sold_items?: boolean | null
          icon_key?: string | null
          id?: string
          is_listing_default?: boolean
          is_selling?: boolean | null
          is_storefront?: boolean | null
          is_vault?: boolean | null
          is_wishlist?: boolean
          item_sort?: string
          name?: string
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: 'collections_background_image_id_fkey'
            columns: ['background_image_id']
            isOneToOne: false
            referencedRelation: 'image_cache'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collections_default_background_card_id_fkey'
            columns: ['default_background_card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
        ]
      }
      demo_user_map: {
        Row: {
          base_user_id: string
          demo_user_id: string
        }
        ComputedFields: never
        Insert: {
          base_user_id: string
          demo_user_id: string
        }
        Update: {
          base_user_id?: string
          demo_user_id?: string
        }
        Relationships: []
      }
      enrichment_runs: {
        Row: {
          claimed: number
          enriched: number
          error: string | null
          failed: number
          finished_at: string | null
          hits_by_vendor: NonNullable<Json>
          id: string
          no_match: number
          req_id: string
          started_at: string
          status: string
          vendors: string[]
        }
        ComputedFields: never
        Insert: {
          claimed?: number
          enriched?: number
          error?: string | null
          failed?: number
          finished_at?: string | null
          hits_by_vendor?: NonNullable<Json>
          id?: string
          no_match?: number
          req_id: string
          started_at?: string
          status?: string
          vendors?: string[]
        }
        Update: {
          claimed?: number
          enriched?: number
          error?: string | null
          failed?: number
          finished_at?: string | null
          hits_by_vendor?: NonNullable<Json>
          id?: string
          no_match?: number
          req_id?: string
          started_at?: string
          status?: string
          vendors?: string[]
        }
        Relationships: []
      }
      external_refs: {
        Row: {
          card_id: string
          created_at: string
          external_id: string
          provider: string
          suggested_uuid: string | null
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          external_id: string
          provider: string
          suggested_uuid?: string | null
        }
        Update: {
          card_id?: string
          created_at?: string
          external_id?: string
          provider?: string
          suggested_uuid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'external_refs_card_id_fkey'
            columns: ['card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
        ]
      }
      feedback: {
        Row: {
          admin_note: string | null
          context: NonNullable<Json>
          created_at: string
          id: string
          kind: string
          message: string
          screenshot_path: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          kind: string
          message: string
          screenshot_path?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          admin_note?: string | null
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          kind?: string
          message?: string
          screenshot_path?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      grade_conditions: {
        Row: {
          company_id: string
          grade_value: number
          id: string
          label: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          grade_value: number
          id?: string
          label: string
        }
        Update: {
          company_id?: string
          grade_value?: number
          id?: string
          label?: string
        }
        Relationships: [
          {
            foreignKeyName: 'grade_conditions_company_id_fkey'
            columns: ['company_id']
            isOneToOne: false
            referencedRelation: 'grading_companies'
            referencedColumns: ['id']
          },
        ]
      }
      grading_companies: {
        Row: {
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          slug: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      home_feed_section_meta: {
        Row: {
          enabled: boolean
          icon: string
          key: string
          layout: NonNullable<Json>
          result_limit: number
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          icon: string
          key: string
          layout?: NonNullable<Json>
          result_limit?: number
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          icon?: string
          key?: string
          layout?: NonNullable<Json>
          result_limit?: number
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      image_cache: {
        Row: {
          bytes: number | null
          content_sha256: string | null
          content_type: string | null
          created_at: string | null
          error: string | null
          etag: string | null
          expires_at: string | null
          height: number | null
          id: string
          is_top_for_query: boolean | null
          last_checked_at: string | null
          mime: string | null
          query_hash: string | null
          source_url: string | null
          status: string | null
          storage_path: string | null
          updated_at: string
          url_hash: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          bytes?: number | null
          content_sha256?: string | null
          content_type?: string | null
          created_at?: string | null
          error?: string | null
          etag?: string | null
          expires_at?: string | null
          height?: number | null
          id?: string
          is_top_for_query?: boolean | null
          last_checked_at?: string | null
          mime?: string | null
          query_hash?: string | null
          source_url?: string | null
          status?: string | null
          storage_path?: string | null
          updated_at?: string
          url_hash?: string | null
          width?: number | null
        }
        Update: {
          bytes?: number | null
          content_sha256?: string | null
          content_type?: string | null
          created_at?: string | null
          error?: string | null
          etag?: string | null
          expires_at?: string | null
          height?: number | null
          id?: string
          is_top_for_query?: boolean | null
          last_checked_at?: string | null
          mime?: string | null
          query_hash?: string | null
          source_url?: string | null
          status?: string | null
          storage_path?: string | null
          updated_at?: string
          url_hash?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'image_cache_query_hash_fkey'
            columns: ['query_hash']
            isOneToOne: false
            referencedRelation: 'image_search_cache'
            referencedColumns: ['query_hash']
          },
        ]
      }
      image_search_cache: {
        Row: {
          candidates: NonNullable<Json>
          created_at: string
          query_hash: string
          query_norm: string
          top_image_id: string | null
          top_url: string | null
          ttl_seconds: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          candidates: NonNullable<Json>
          created_at?: string
          query_hash: string
          query_norm: string
          top_image_id?: string | null
          top_url?: string | null
          ttl_seconds?: number
          updated_at?: string
        }
        Update: {
          candidates?: NonNullable<Json>
          created_at?: string
          query_hash?: string
          query_norm?: string
          top_image_id?: string | null
          top_url?: string | null
          ttl_seconds?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'image_search_cache_top_image_fk'
            columns: ['top_image_id']
            isOneToOne: false
            referencedRelation: 'image_cache'
            referencedColumns: ['id']
          },
        ]
      }
      marketplace_section_items: {
        Row: {
          collection_item_id: string
          computed_at: string
          payload: NonNullable<Json>
          rank: number
          section_key: string
        }
        ComputedFields: never
        Insert: {
          collection_item_id: string
          computed_at?: string
          payload: NonNullable<Json>
          rank: number
          section_key: string
        }
        Update: {
          collection_item_id?: string
          computed_at?: string
          payload?: NonNullable<Json>
          rank?: number
          section_key?: string
        }
        Relationships: [
          {
            foreignKeyName: 'marketplace_section_items_section_key_fkey'
            columns: ['section_key']
            isOneToOne: false
            referencedRelation: 'marketplace_section_meta'
            referencedColumns: ['key']
          },
        ]
      }
      marketplace_section_meta: {
        Row: {
          enabled: boolean
          expires_at: string | null
          filter: NonNullable<Json>
          key: string
          kind: string
          order_by: string
          refresh_interval: string
          refreshed_at: string | null
          result_limit: number
          show_in_marketplace: boolean
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          expires_at?: string | null
          filter?: NonNullable<Json>
          key: string
          kind?: string
          order_by?: string
          refresh_interval?: string
          refreshed_at?: string | null
          result_limit?: number
          show_in_marketplace?: boolean
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          expires_at?: string | null
          filter?: NonNullable<Json>
          key?: string
          kind?: string
          order_by?: string
          refresh_interval?: string
          refreshed_at?: string | null
          result_limit?: number
          show_in_marketplace?: boolean
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          action_url: string | null
          body: string
          category: string
          created_at: string
          dismissed_at: string | null
          id: string
          image_url: string | null
          payload: NonNullable<Json>
          priority: string
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          body: string
          category: string
          created_at?: string
          dismissed_at?: string | null
          id?: string
          image_url?: string | null
          payload?: NonNullable<Json>
          priority?: string
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          action_url?: string | null
          body?: string
          category?: string
          created_at?: string
          dismissed_at?: string | null
          id?: string
          image_url?: string | null
          payload?: NonNullable<Json>
          priority?: string
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      offer_items: {
        Row: {
          card_snapshot: Json | null
          collection_item_id: string | null
          id: string
          offer_id: string
          offered_price_per_unit: number
          quantity: number
        }
        ComputedFields: never
        Insert: {
          card_snapshot?: Json | null
          collection_item_id?: string | null
          id?: string
          offer_id: string
          offered_price_per_unit: number
          quantity?: number
        }
        Update: {
          card_snapshot?: Json | null
          collection_item_id?: string | null
          id?: string
          offer_id?: string
          offered_price_per_unit?: number
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: 'offer_items_collection_item_id_fkey'
            columns: ['collection_item_id']
            isOneToOne: false
            referencedRelation: 'collection_items'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'offer_items_offer_id_fkey'
            columns: ['offer_id']
            isOneToOne: false
            referencedRelation: 'offers'
            referencedColumns: ['id']
          },
        ]
      }
      offer_revisions: {
        Row: {
          author_id: string
          author_role: string
          created_at: string
          id: string
          note: string | null
          offer_id: string
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_role: string
          created_at?: string
          id?: string
          note?: string | null
          offer_id: string
          total_amount: number
        }
        Update: {
          author_id?: string
          author_role?: string
          created_at?: string
          id?: string
          note?: string | null
          offer_id?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: 'offer_revisions_offer_id_fkey'
            columns: ['offer_id']
            isOneToOne: false
            referencedRelation: 'offers'
            referencedColumns: ['id']
          },
        ]
      }
      offers: {
        Row: {
          buyer_id: string
          buyer_note: string | null
          created_at: string | null
          expires_at: string
          id: string
          kind: string
          seller_id: string
          status: string
          total_amount: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          buyer_note?: string | null
          created_at?: string | null
          expires_at?: string
          id?: string
          kind?: string
          seller_id: string
          status?: string
          total_amount: number
          updated_at?: string | null
        }
        Update: {
          buyer_id?: string
          buyer_note?: string | null
          created_at?: string | null
          expires_at?: string
          id?: string
          kind?: string
          seller_id?: string
          status?: string
          total_amount?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      password_policy: {
        Row: {
          id: number
          min_length: number
          require_lowercase: boolean
          require_number: boolean
          require_special: boolean
          require_uppercase: boolean
        }
        ComputedFields: never
        Insert: {
          id?: number
          min_length?: number
          require_lowercase?: boolean
          require_number?: boolean
          require_special?: boolean
          require_uppercase?: boolean
        }
        Update: {
          id?: number
          min_length?: number
          require_lowercase?: boolean
          require_number?: boolean
          require_special?: boolean
          require_uppercase?: boolean
        }
        Relationships: []
      }
      payout_release_attempts: {
        Row: {
          attempted_at: string
          detail: Json | null
          id: number
          outcome: string
          retry_after: string | null
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          detail?: Json | null
          id?: never
          outcome: string
          retry_after?: string | null
          transaction_id: string
        }
        Update: {
          attempted_at?: string
          detail?: Json | null
          id?: never
          outcome?: string
          retry_after?: string | null
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'payout_release_attempts_transaction_id_fkey'
            columns: ['transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
        ]
      }
      platform_flags: {
        Row: {
          description: string | null
          enabled: boolean
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          enabled?: boolean
          key: string
          updated_at?: string
        }
        Update: {
          description?: string | null
          enabled?: boolean
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'post_comments_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'posts'
            referencedColumns: ['id']
          },
        ]
      }
      post_images: {
        Row: {
          height: number | null
          id: string
          position: number
          post_id: string
          storage_path: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          height?: number | null
          id?: string
          position?: number
          post_id: string
          storage_path: string
          width?: number | null
        }
        Update: {
          height?: number | null
          id?: string
          position?: number
          post_id?: string
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'post_images_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'posts'
            referencedColumns: ['id']
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'post_likes_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'posts'
            referencedColumns: ['id']
          },
        ]
      }
      posts: {
        Row: {
          caption: string
          card_id: string | null
          collection_item_id: string | null
          created_at: string
          grade_label: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          card_id?: string | null
          collection_item_id?: string | null
          created_at?: string
          grade_label?: string | null
          id?: string
          user_id: string
        }
        Update: {
          caption?: string
          card_id?: string | null
          collection_item_id?: string | null
          created_at?: string
          grade_label?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'posts_card_id_fkey'
            columns: ['card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'posts_collection_item_id_fkey'
            columns: ['collection_item_id']
            isOneToOne: false
            referencedRelation: 'collection_items'
            referencedColumns: ['id']
          },
        ]
      }
      price_cache: {
        Row: {
          data: NonNullable<Json>
          expires_at: string
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          expires_at: string
          key: string
          updated_at?: string
        }
        Update: {
          data?: NonNullable<Json>
          expires_at?: string
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      price_refresh_runs: {
        Row: {
          claimed: number
          error: string | null
          failed: number
          finished_at: string | null
          id: string
          refreshed: number
          req_id: string
          resolves_used: number
          started_at: string
          status: string
          unchanged: number
          unresolved: number
        }
        ComputedFields: never
        Insert: {
          claimed?: number
          error?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          refreshed?: number
          req_id: string
          resolves_used?: number
          started_at?: string
          status?: string
          unchanged?: number
          unresolved?: number
        }
        Update: {
          claimed?: number
          error?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          refreshed?: number
          req_id?: string
          resolves_used?: number
          started_at?: string
          status?: string
          unchanged?: number
          unresolved?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          display_name: string | null
          updated_at: string | null
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          display_name?: string | null
          updated_at?: string | null
          user_id: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          display_name?: string | null
          updated_at?: string | null
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      provider_search_cache: {
        Row: {
          expires_at: string
          fetched_at: string
          normalized_items: NonNullable<Json>
          provider: string
          provider_query_key: string
          raw_payload: Json | null
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          fetched_at?: string
          normalized_items: NonNullable<Json>
          provider: string
          provider_query_key: string
          raw_payload?: Json | null
        }
        Update: {
          expires_at?: string
          fetched_at?: string
          normalized_items?: NonNullable<Json>
          provider?: string
          provider_query_key?: string
          raw_payload?: Json | null
        }
        Relationships: []
      }
      public_snapshot_items: {
        Row: {
          condition: string | null
          condition_key: string
          created_at: string
          display: Json | null
          grade: string
          item_kind: Database['public']['Enums']['item_kind']
          quantity: number
          ref_id: string
          snapshot_id: string
          unit_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          condition?: string | null
          condition_key?: never
          created_at?: string
          display?: Json | null
          grade?: string
          item_kind: Database['public']['Enums']['item_kind']
          quantity: number
          ref_id: string
          snapshot_id: string
          unit_price?: number | null
          updated_at?: string
        }
        Update: {
          condition?: string | null
          condition_key?: never
          created_at?: string
          display?: Json | null
          grade?: string
          item_kind?: Database['public']['Enums']['item_kind']
          quantity?: number
          ref_id?: string
          snapshot_id?: string
          unit_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'public_snapshot_items_snapshot_id_fkey'
            columns: ['snapshot_id']
            isOneToOne: false
            referencedRelation: 'public_snapshots'
            referencedColumns: ['id']
          },
        ]
      }
      public_snapshots: {
        Row: {
          created_at: string
          id: string
          owner_user_id: string
          published_at: string
          slug: string
          source_collection_id: string | null
          status: string
          title: string
          total_est_value: number | null
          total_items: number
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          owner_user_id: string
          published_at?: string
          slug: string
          source_collection_id?: string | null
          status?: string
          title: string
          total_est_value?: number | null
          total_items?: number
          version?: number
        }
        Update: {
          created_at?: string
          id?: string
          owner_user_id?: string
          published_at?: string
          slug?: string
          source_collection_id?: string | null
          status?: string
          title?: string
          total_est_value?: number | null
          total_items?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: 'public_snapshots_source_collection_id_fkey'
            columns: ['source_collection_id']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'public_snapshots_source_collection_id_fkey'
            columns: ['source_collection_id']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'public_snapshots_source_collection_id_fkey'
            columns: ['source_collection_id']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
        ]
      }
      push_outbox: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          id: number
          notification_id: string
          reason: string | null
          receipts_checked_at: string | null
          sent_at: string | null
          status: string
          tickets: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: never
          notification_id: string
          reason?: string | null
          receipts_checked_at?: string | null
          sent_at?: string | null
          status?: string
          tickets?: NonNullable<Json>
          user_id: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: never
          notification_id?: string
          reason?: string | null
          receipts_checked_at?: string | null
          sent_at?: string | null
          status?: string
          tickets?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'push_outbox_notification_id_fkey'
            columns: ['notification_id']
            isOneToOne: false
            referencedRelation: 'notifications'
            referencedColumns: ['id']
          },
        ]
      }
      realized_sales: {
        Row: {
          cost_basis_cents: number | null
          grade_condition_id: string | null
          grading_company: string | null
          id: string
          item_kind: Database['public']['Enums']['item_kind']
          offer_item_id: string | null
          quantity: number
          realized_at: string
          ref_id: string | null
          sale_price_cents: number
          seller_id: string
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          cost_basis_cents?: number | null
          grade_condition_id?: string | null
          grading_company?: string | null
          id?: string
          item_kind?: Database['public']['Enums']['item_kind']
          offer_item_id?: string | null
          quantity: number
          realized_at?: string
          ref_id?: string | null
          sale_price_cents: number
          seller_id: string
          transaction_id?: string | null
        }
        Update: {
          cost_basis_cents?: number | null
          grade_condition_id?: string | null
          grading_company?: string | null
          id?: string
          item_kind?: Database['public']['Enums']['item_kind']
          offer_item_id?: string | null
          quantity?: number
          realized_at?: string
          ref_id?: string | null
          sale_price_cents?: number
          seller_id?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'realized_sales_offer_item_id_fkey'
            columns: ['offer_item_id']
            isOneToOne: true
            referencedRelation: 'offer_items'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'realized_sales_transaction_id_fkey'
            columns: ['transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
        ]
      }
      recent_views: {
        Row: {
          item_id: string
          item_type: string
          meta: Json | null
          user_id: string
          viewed_at: string
          views: number
        }
        ComputedFields: never
        Insert: {
          item_id: string
          item_type: string
          meta?: Json | null
          user_id: string
          viewed_at?: string
          views?: number
        }
        Update: {
          item_id?: string
          item_type?: string
          meta?: Json | null
          user_id?: string
          viewed_at?: string
          views?: number
        }
        Relationships: []
      }
      saved_collections: {
        Row: {
          collection_id: string
          last_viewed_at: string
          saved_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          last_viewed_at?: string
          saved_at?: string
          user_id: string
        }
        Update: {
          collection_id?: string
          last_viewed_at?: string
          saved_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'saved_collections_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'saved_collections_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'saved_collections_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
        ]
      }
      search_cache: {
        Row: {
          created_at: string
          etag: string | null
          payload: NonNullable<Json>
          query_hash: string
          ttl_seconds: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          etag?: string | null
          payload: NonNullable<Json>
          query_hash: string
          ttl_seconds?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          etag?: string | null
          payload?: NonNullable<Json>
          query_hash?: string
          ttl_seconds?: number
          updated_at?: string
        }
        Relationships: []
      }
      search_config: {
        Row: {
          id: number
          min_score: number
          pop_log_divisor: number
          pop_sale_weight: number
          pop_wishlist_weight: number
          prefetch_enabled: boolean
          prefetch_threshold_ms: number
          snippet_max_fragments: number
          snippet_max_words: number
          snippet_min_words: number
          suggestion_queries: string[]
          suggestion_query_idx: number
          trgm_word_similarity_threshold: number
          updated_at: string | null
          weight_fts: number
          weight_pop: number
          weight_trgm: number
          weight_vector: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          min_score?: number
          pop_log_divisor?: number
          pop_sale_weight?: number
          pop_wishlist_weight?: number
          prefetch_enabled?: boolean
          prefetch_threshold_ms?: number
          snippet_max_fragments?: number
          snippet_max_words?: number
          snippet_min_words?: number
          suggestion_queries?: string[]
          suggestion_query_idx?: number
          trgm_word_similarity_threshold?: number
          updated_at?: string | null
          weight_fts?: number
          weight_pop?: number
          weight_trgm?: number
          weight_vector?: number
        }
        Update: {
          id?: number
          min_score?: number
          pop_log_divisor?: number
          pop_sale_weight?: number
          pop_wishlist_weight?: number
          prefetch_enabled?: boolean
          prefetch_threshold_ms?: number
          snippet_max_fragments?: number
          snippet_max_words?: number
          snippet_min_words?: number
          suggestion_queries?: string[]
          suggestion_query_idx?: number
          trgm_word_similarity_threshold?: number
          updated_at?: string | null
          weight_fts?: number
          weight_pop?: number
          weight_trgm?: number
          weight_vector?: number
        }
        Relationships: []
      }
      search_perf_samples: {
        Row: {
          created_at: string
          id: string
          render_ms: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          render_ms: number
        }
        Update: {
          created_at?: string
          id?: string
          render_ms?: number
        }
        Relationships: []
      }
      search_queries: {
        Row: {
          committed_at: string | null
          created_at: string
          hits: number
          id: string
          last_seen: string
          query_hash: string
          query_norm: string
          query_raw: string
          source: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          committed_at?: string | null
          created_at?: string
          hits?: number
          id?: string
          last_seen?: string
          query_hash: string
          query_norm: string
          query_raw: string
          source?: string
          user_id?: string | null
        }
        Update: {
          committed_at?: string | null
          created_at?: string
          hits?: number
          id?: string
          last_seen?: string
          query_hash?: string
          query_norm?: string
          query_raw?: string
          source?: string
          user_id?: string | null
        }
        Relationships: []
      }
      search_results: {
        Row: {
          card_id: string
          created_at: string
          id: string
          rank: number
          reason: Json | null
          score: number
          search_query_id: string
          snippet: string | null
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          id?: string
          rank: number
          reason?: Json | null
          score?: number
          search_query_id: string
          snippet?: string | null
        }
        Update: {
          card_id?: string
          created_at?: string
          id?: string
          rank?: number
          reason?: Json | null
          score?: number
          search_query_id?: string
          snippet?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'search_results_card_id_fkey'
            columns: ['card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'search_results_search_query_id_fkey'
            columns: ['search_query_id']
            isOneToOne: false
            referencedRelation: 'search_queries'
            referencedColumns: ['id']
          },
        ]
      }
      seller_follows: {
        Row: {
          created_at: string
          follower_id: string
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          seller_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          seller_id?: string
        }
        Relationships: []
      }
      seller_payment_accounts: {
        Row: {
          created_at: string
          details_submitted: boolean
          disabled_reason: string | null
          payouts_active: boolean
          requirements_due: string[]
          stripe_account_id: string
          synced_at: string | null
          transfers_active: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details_submitted?: boolean
          disabled_reason?: string | null
          payouts_active?: boolean
          requirements_due?: string[]
          stripe_account_id: string
          synced_at?: string | null
          transfers_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          details_submitted?: boolean
          disabled_reason?: string | null
          payouts_active?: boolean
          requirements_due?: string[]
          stripe_account_id?: string
          synced_at?: string | null
          transfers_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      shipping_addresses: {
        Row: {
          city: string
          country: string
          created_at: string
          id: string
          is_default: boolean
          label: string | null
          line1: string
          line2: string | null
          phone: string | null
          postal_code: string
          province: string
          recipient_name: string
          updated_at: string
          user_id: string
          shipping_address_snapshot: Json | null
        }
        ComputedFields: 'shipping_address_snapshot'
        Insert: {
          city: string
          country?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          line1: string
          line2?: string | null
          phone?: string | null
          postal_code: string
          province: string
          recipient_name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          city?: string
          country?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          line1?: string
          line2?: string | null
          phone?: string | null
          postal_code?: string
          province?: string
          recipient_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      storefronts: {
        Row: {
          collection_ids: string[]
          created_at: string
          description: string | null
          id: string
          is_listed: boolean
          listed_at: string | null
          tags: string[]
          title: string | null
          updated_at: string
          user_id: string
          whitelist_user_ids: string[]
        }
        ComputedFields: never
        Insert: {
          collection_ids?: string[]
          created_at?: string
          description?: string | null
          id?: string
          is_listed?: boolean
          listed_at?: string | null
          tags?: string[]
          title?: string | null
          updated_at?: string
          user_id: string
          whitelist_user_ids?: string[]
        }
        Update: {
          collection_ids?: string[]
          created_at?: string
          description?: string | null
          id?: string
          is_listed?: boolean
          listed_at?: string | null
          tags?: string[]
          title?: string | null
          updated_at?: string
          user_id?: string
          whitelist_user_ids?: string[]
        }
        Relationships: []
      }
      stripe_customers: {
        Row: {
          created_at: string
          stripe_customer_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          stripe_customer_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          stripe_customer_id?: string
          user_id?: string
        }
        Relationships: []
      }
      stripe_events: {
        Row: {
          account: string | null
          error: string | null
          id: string
          processed_at: string | null
          received_at: string
          type: string
        }
        ComputedFields: never
        Insert: {
          account?: string | null
          error?: string | null
          id: string
          processed_at?: string | null
          received_at?: string
          type: string
        }
        Update: {
          account?: string | null
          error?: string | null
          id?: string
          processed_at?: string | null
          received_at?: string
          type?: string
        }
        Relationships: []
      }
      tag_aliases: {
        Row: {
          alias_slug: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          alias_slug: string
          tag_id: string
        }
        Update: {
          alias_slug?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'tag_aliases_tag_id_fkey'
            columns: ['tag_id']
            isOneToOne: false
            referencedRelation: 'tags'
            referencedColumns: ['id']
          },
        ]
      }
      tag_categories: {
        Row: {
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          slug: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      tag_category_tags: {
        Row: {
          category_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          tag_id: string
        }
        Update: {
          category_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'tag_category_tags_category_id_fkey'
            columns: ['category_id']
            isOneToOne: false
            referencedRelation: 'tag_categories'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tag_category_tags_tag_id_fkey'
            columns: ['tag_id']
            isOneToOne: false
            referencedRelation: 'tags'
            referencedColumns: ['id']
          },
        ]
      }
      tags: {
        Row: {
          approved_at: string | null
          created_at: string
          curated_weight: number
          id: string
          is_active: boolean
          name: string
          popularity: number
          slug: string
          source: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          created_at?: string
          curated_weight?: number
          id?: string
          is_active?: boolean
          name: string
          popularity?: number
          slug: string
          source?: string
        }
        Update: {
          approved_at?: string | null
          created_at?: string
          curated_weight?: number
          id?: string
          is_active?: boolean
          name?: string
          popularity?: number
          slug?: string
          source?: string
        }
        Relationships: []
      }
      transaction_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          sender_id: string
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          sender_id: string
          transaction_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          sender_id?: string
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'transaction_messages_transaction_id_fkey'
            columns: ['transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
        ]
      }
      transaction_reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          rating: number
          reviewee_id: string
          reviewer_id: string
          reviewer_role: string
          transaction_id: string
          _review_is_revealed: boolean | null
        }
        ComputedFields: '_review_is_revealed'
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          rating: number
          reviewee_id: string
          reviewer_id: string
          reviewer_role: string
          transaction_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          rating?: number
          reviewee_id?: string
          reviewer_id?: string
          reviewer_role?: string
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'transaction_reviews_transaction_id_fkey'
            columns: ['transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
        ]
      }
      transactions: {
        Row: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          application_fee_cents?: number | null
          auto_confirm_at?: string | null
          auto_confirm_reminded_for?: string | null
          buyer_fee_cents?: number | null
          buyer_shipping_address?: Json | null
          buyer_total_cents?: number | null
          canceled_at?: string | null
          carrier?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string | null
          delivered_at?: string | null
          holds_stock?: boolean
          id?: string
          item_amount_cents?: number | null
          offer_id: string
          paid_at?: string | null
          payment_due_at?: string | null
          payment_status?: string
          payout_fee_estimate_cents?: number | null
          payout_release_after?: string | null
          payout_released_at?: string | null
          payout_status?: string
          platform_fee_base_cents?: number | null
          platform_fee_cents?: number | null
          platform_fee_payer?: string | null
          priced_at?: string | null
          pricing?: Json | null
          processing_fee_estimate_cents?: number | null
          processing_fee_payer?: string | null
          seller_amount_cents?: number | null
          shipped_at?: string | null
          shipping_amount_cents?: number | null
          status?: string
          stripe_fee_cents?: number | null
          stripe_payment_intent_id?: string | null
          stripe_payout_id?: string | null
          stripe_tax_calculation_id?: string | null
          stripe_tax_transaction_id?: string | null
          stripe_transfer_id?: string | null
          tax_amount_cents?: number | null
          tax_fee_estimate_cents?: number | null
          tracking_number?: string | null
          tracking_url?: string | null
          transferred_at?: string | null
          updated_at?: string | null
        }
        Update: {
          application_fee_cents?: number | null
          auto_confirm_at?: string | null
          auto_confirm_reminded_for?: string | null
          buyer_fee_cents?: number | null
          buyer_shipping_address?: Json | null
          buyer_total_cents?: number | null
          canceled_at?: string | null
          carrier?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string | null
          delivered_at?: string | null
          holds_stock?: boolean
          id?: string
          item_amount_cents?: number | null
          offer_id?: string
          paid_at?: string | null
          payment_due_at?: string | null
          payment_status?: string
          payout_fee_estimate_cents?: number | null
          payout_release_after?: string | null
          payout_released_at?: string | null
          payout_status?: string
          platform_fee_base_cents?: number | null
          platform_fee_cents?: number | null
          platform_fee_payer?: string | null
          priced_at?: string | null
          pricing?: Json | null
          processing_fee_estimate_cents?: number | null
          processing_fee_payer?: string | null
          seller_amount_cents?: number | null
          shipped_at?: string | null
          shipping_amount_cents?: number | null
          status?: string
          stripe_fee_cents?: number | null
          stripe_payment_intent_id?: string | null
          stripe_payout_id?: string | null
          stripe_tax_calculation_id?: string | null
          stripe_tax_transaction_id?: string | null
          stripe_transfer_id?: string | null
          tax_amount_cents?: number | null
          tax_fee_estimate_cents?: number | null
          tracking_number?: string | null
          tracking_url?: string | null
          transferred_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'transactions_offer_id_fkey'
            columns: ['offer_id']
            isOneToOne: true
            referencedRelation: 'offers'
            referencedColumns: ['id']
          },
        ]
      }
      user_profile: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          is_hobbyiest: boolean
          is_seller: boolean
          last_seen_at: string | null
          location: string | null
          onboarding_state: NonNullable<Json>
          preferences: NonNullable<Json>
          shipping_address: Json | null
          timezone: string | null
          updated_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          is_hobbyiest?: boolean
          is_seller?: boolean
          last_seen_at?: string | null
          location?: string | null
          onboarding_state?: NonNullable<Json>
          preferences?: NonNullable<Json>
          shipping_address?: Json | null
          timezone?: string | null
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          is_hobbyiest?: boolean
          is_seller?: boolean
          last_seen_at?: string | null
          location?: string | null
          onboarding_state?: NonNullable<Json>
          preferences?: NonNullable<Json>
          shipping_address?: Json | null
          timezone?: string | null
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      user_push_tokens: {
        Row: {
          created_at: string
          device_name: string | null
          last_seen_at: string
          platform: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_name?: string | null
          last_seen_at?: string
          platform: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_name?: string | null
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          created_at: string | null
          onboarding_complete: boolean | null
          profile_setup_complete: boolean
          push_opt_in: boolean | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          onboarding_complete?: boolean | null
          profile_setup_complete?: boolean
          push_opt_in?: boolean | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          onboarding_complete?: boolean | null
          profile_setup_complete?: boolean
          push_opt_in?: boolean | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_tag_stats: {
        Row: {
          last_used_at: string
          tag_id: string
          use_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_used_at?: string
          tag_id: string
          use_count?: number
          user_id: string
        }
        Update: {
          last_used_at?: string
          tag_id?: string
          use_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'user_tag_stats_tag_id_fkey'
            columns: ['tag_id']
            isOneToOne: false
            referencedRelation: 'tags'
            referencedColumns: ['id']
          },
        ]
      }
      user_upload_purges: {
        Row: {
          attempts: number
          done_at: string | null
          files_removed: number
          last_error: string | null
          queued_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          done_at?: string | null
          files_removed?: number
          last_error?: string | null
          queued_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          done_at?: string | null
          files_removed?: number
          last_error?: string | null
          queued_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_upload_quotas: {
        Row: {
          quota_bytes: number
          reason: string | null
          set_by: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          quota_bytes: number
          reason?: string | null
          set_by?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          quota_bytes?: number
          reason?: string | null
          set_by?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      waitlist_signups: {
        Row: {
          consent_text: string
          created_at: string
          email: string
          id: number
          unsubscribed_at: string | null
        }
        ComputedFields: never
        Insert: {
          consent_text: string
          created_at?: string
          email: string
          id?: never
          unsubscribed_at?: string | null
        }
        Update: {
          consent_text?: string
          created_at?: string
          email?: string
          id?: never
          unsubscribed_at?: string | null
        }
        Relationships: []
      }
      wishlist: {
        Row: {
          collection_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          collection_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wishlist_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'wishlist_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wishlist_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
        ]
      }
      wishlist_backup_20251204: {
        Row: {
          created_at: string | null
          kind: string | null
          metadata: Json | null
          ref_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          kind?: string | null
          metadata?: Json | null
          ref_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          kind?: string | null
          metadata?: Json | null
          ref_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      wishlist_hit_notifications: {
        Row: {
          created_at: string
          listing_item_id: string
          notification_id: string | null
          ref_id: string
          seeded: boolean
          user_id: string
          wishlist_item_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listing_item_id: string
          notification_id?: string | null
          ref_id: string
          seeded?: boolean
          user_id: string
          wishlist_item_id: string
        }
        Update: {
          created_at?: string
          listing_item_id?: string
          notification_id?: string | null
          ref_id?: string
          seeded?: boolean
          user_id?: string
          wishlist_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wishlist_hit_notifications_listing_item_id_fkey'
            columns: ['listing_item_id']
            isOneToOne: false
            referencedRelation: 'collection_items'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wishlist_hit_notifications_wishlist_item_id_fkey'
            columns: ['wishlist_item_id']
            isOneToOne: false
            referencedRelation: 'collection_items'
            referencedColumns: ['id']
          },
        ]
      }
      wishlist_kind: {
        Row: {
          name: string
        }
        ComputedFields: never
        Insert: {
          name: string
        }
        Update: {
          name?: string
        }
        Relationships: []
      }
      wishlist_totals: {
        Row: {
          computed_at: string
          total_cents: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          computed_at?: string
          total_cents?: number
          user_id: string
        }
        Update: {
          computed_at?: string
          total_cents?: number
          user_id?: string
        }
        Relationships: []
      }
      workflow_events: {
        Row: {
          created_at: string
          event: string
          flow: string
          id: number
          meta: NonNullable<Json>
          run_id: string
          step: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          flow: string
          id?: never
          meta?: NonNullable<Json>
          run_id: string
          step?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event?: string
          flow?: string
          id?: never
          meta?: NonNullable<Json>
          run_id?: string
          step?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      cardhedger_usage_daily: {
        Row: {
          current_limit: number | null
          day: string | null
          denied: number | null
          endpoint_class: string | null
          errors: number | null
          p95_ms: number | null
          pct_of_current_limit: number | null
          rate_limited: number | null
          scheduled_used: number | null
          used: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'cardhedger_usage_endpoint_class_fkey'
            columns: ['endpoint_class']
            isOneToOne: false
            referencedRelation: 'cardhedger_budget'
            referencedColumns: ['endpoint_class']
          },
        ]
      }
      cardhedger_usage_today: {
        Row: {
          budget_denied: number | null
          caller: string | null
          calls: number | null
          class_limit: number | null
          class_pct_used: number | null
          class_used: number | null
          endpoint: string | null
          endpoint_class: string | null
          errors: number | null
          p95_ms: number | null
          rate_limited: number | null
          retries: number | null
          scheduled_calls: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      collection_item_variant_usage: {
        Row: {
          card_id: string | null
          total_quantity: number | null
          usage_count: number | null
          variant_lc: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      collection_totals_with_flags: {
        Row: {
          collection_id: string | null
          computed_at: string | null
          is_selling: boolean | null
          is_vault: boolean | null
          is_wishlist: boolean | null
          quantity_total: number | null
          total_cents: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      collections_with_tags: {
        Row: {
          accent_color: string | null
          background_image_id: string | null
          cover_image_url: string | null
          created_at: string | null
          default_background_card_id: string | null
          description: string | null
          hide_sold_items: boolean | null
          icon_key: string | null
          id: string | null
          is_selling: boolean | null
          is_storefront: boolean | null
          is_vault: boolean | null
          is_wishlist: boolean | null
          name: string | null
          tags_cache: string[] | null
          updated_at: string | null
          user_id: string | null
          visibility: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'collections_background_image_id_fkey'
            columns: ['background_image_id']
            isOneToOne: false
            referencedRelation: 'image_cache'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collections_default_background_card_id_fkey'
            columns: ['default_background_card_id']
            isOneToOne: false
            referencedRelation: 'cards'
            referencedColumns: ['id']
          },
        ]
      }
      enrichment_backlog: {
        Row: {
          backfill_card_failures_24h: number | null
          backfill_claimed_24h: number | null
          backfill_completed_24h: number | null
          backfill_enriched_24h: number | null
          backfill_failed_runs_24h: number | null
          backfill_no_match_24h: number | null
          backfill_runs_24h: number | null
          enriched_24h_all_paths: number | null
          est_days_remaining: number | null
          last_completed_at: string | null
          last_run_at: string | null
          last_run_status: string | null
          leased_now: number | null
          stale_leases: number | null
          unenriched: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      enrichment_vendor_outcomes: {
        Row: {
          attempts: number | null
          avg_score: number | null
          outcome: string | null
          p10_score: number | null
          p50_score: number | null
          vendor: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      my_pinned_collection_items: {
        Row: {
          added_at: string | null
          collection_id: string | null
          group_id: string | null
          last_viewed_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'collection_group_items_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collection_totals_with_flags'
            referencedColumns: ['collection_id']
          },
          {
            foreignKeyName: 'collection_group_items_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_group_items_collection_id_fkey'
            columns: ['collection_id']
            isOneToOne: false
            referencedRelation: 'collections_with_tags'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'collection_group_items_group_id_fkey'
            columns: ['group_id']
            isOneToOne: false
            referencedRelation: 'collection_group'
            referencedColumns: ['id']
          },
        ]
      }
      price_refresh_backlog: {
        Row: {
          claimed_24h: number | null
          completed: number | null
          last_run_at: string | null
          last_run_status: string | null
          leased_now: number | null
          rate_limited: number | null
          refreshed_24h: number | null
          runs: number | null
          stale: number | null
          tracked_cards: number | null
          unresolved: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      price_refresh_outcomes: {
        Row: {
          attempts: number | null
          avg_confidence: number | null
          outcome: string | null
          p10_confidence: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      _assert_offer_turn: {
        Args: {
          p_action: string
          p_offer: Omit<
            Database['public']['Tables']['offers']['Row'],
            Database['public']['Tables']['offers']['ComputedFields']
          >
        }
        Returns: string
      }
      _card_search_match: {
        Args: { p_name: string; p_search: string; p_set_name: string }
        Returns: boolean
      }
      _card_upload_usage: {
        Args: { p_folder: string; p_user: string }
        Returns: number
      }
      _clamp_nonnegative: { Args: { val: number }; Returns: number }
      _collection_all_listed: {
        Args: { p_collection_id: string }
        Returns: boolean
      }
      _collection_item_filter_match: {
        Args: {
          p_company: string
          p_filters: Json
          p_genre: string
          p_is_raw: boolean
          p_listed: boolean
          p_value: number
        }
        Returns: boolean
      }
      _collection_item_value_cents: {
        Args: {
          p_grade_condition_id: string
          p_item_kind: Database['public']['Enums']['item_kind']
          p_quantity?: number
          p_ref_id: string
        }
        Returns: number
      }
      _collection_top_card_id: {
        Args: { p_collection_id: string }
        Returns: string
      }
      _complete_transaction: {
        Args: { p_by: string; p_tx_id: string }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _drop_mirrors: { Args: { p_src_id: string }; Returns: undefined }
      _end_unpaid_transaction: {
        Args: {
          p_offer_status: string
          p_tx: Omit<
            Database['public']['Tables']['transactions']['Row'],
            Database['public']['Tables']['transactions']['ComputedFields']
          >
        }
        Returns: undefined
      }
      _feedback_hourly_limit: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      _import_legacy_shipping_address: {
        Args: { p_address: Json; p_name: string; p_user_id: string }
        Returns: boolean
      }
      _insert_mirror: {
        Args: {
          p_src: Omit<
            Database['public']['Tables']['collection_items']['Row'],
            Database['public']['Tables']['collection_items']['ComputedFields']
          >
        }
        Returns: undefined
      }
      _item_root: { Args: { p_item_id: string }; Returns: string }
      _listing_default_collection: {
        Args: { p_user_id: string }
        Returns: string
      }
      _lock_offer_for_transition: {
        Args: {
          p_action: string
          p_actor: string
          p_allowed_statuses: string[]
          p_offer_id: string
        }
        Returns: {
          buyer_id: string
          buyer_note: string | null
          created_at: string | null
          expires_at: string
          id: string
          kind: string
          seller_id: string
          status: string
          total_amount: number
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'offers'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _lock_transaction_for_transition: {
        Args: {
          p_action: string
          p_actor: string
          p_allowed_statuses: string[]
          p_offer_id: string
        }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _manual_card_check: {
        Args: {
          p_card_number: string
          p_estimate_cents: number
          p_genre: string
          p_name: string
          p_parallel: string
          p_player: string
          p_set_name: string
          p_year: number
        }
        Returns: string
      }
      _mark_transaction_paid: {
        Args: {
          p_amount_cents: number
          p_payment_intent_id: string
          p_stripe_fee_cents?: number
          p_transaction_id: string
        }
        Returns: string
      }
      _marketplace_base_listings: {
        Args: Record<PropertyKey, never>
        Returns: {
          asking_price_cents: number
          back_id: string
          collection_id: string
          collection_item_id: string
          front_id: string
          genre: string
          grade_condition_id: string
          grades_prices: Json
          grading_company: string
          item_kind: Database['public']['Enums']['item_kind']
          latest_price: number
          listed_at: string
          market_value: number
          name: string
          popularity_score: number
          price_key: string
          quantity: number
          ref_id: string
          sealed: boolean
          seller_avatar_url: string
          seller_display_name: string
          seller_id: string
          seller_username: string
          set_name: string
          storefront_id: string
          variants: string[]
        }[]
      }
      _mirror_target_collection: {
        Args: { p_collection_id: string }
        Returns: string
      }
      _notify_transaction: {
        Args: {
          p_body: string
          p_extra?: Json
          p_priority: string
          p_title: string
          p_tx: Omit<
            Database['public']['Tables']['transactions']['Row'],
            Database['public']['Tables']['transactions']['ComputedFields']
          >
          p_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      _offer_responder: { Args: { p_status: string }; Returns: string }
      _price_transaction: {
        Args: {
          p_shipping_cents?: number
          p_tax_cents?: number
          p_transaction_id: string
        }
        Returns: Json
      }
      _push_preferences: { Args: { p_user_id: string }; Returns: Json }
      _push_suppression_reason: {
        Args: {
          p_at?: string
          p_category: string
          p_priority: string
          p_user_id: string
        }
        Returns: string
      }
      _review_is_revealed: {
        Args: {
          p_review: Omit<
            Database['public']['Tables']['transaction_reviews']['Row'],
            Database['public']['Tables']['transaction_reviews']['ComputedFields']
          >
        }
        Returns: boolean
      }
      _review_reveal_days: { Args: Record<PropertyKey, never>; Returns: number }
      _tracking_url: {
        Args: { p_carrier: string; p_tracking_number: string }
        Returns: string
      }
      _transfer_transaction_items: {
        Args: { p_tx_id: string }
        Returns: undefined
      }
      _upload_allowed: { Args: { p_name: string }; Returns: boolean }
      _upload_card_folder: { Args: { p_name: string }; Returns: string }
      _upload_quota: { Args: { p_user: string }; Returns: number }
      _upload_usage: {
        Args: { p_user: string }
        Returns: {
          file_count: number
          used_bytes: number
        }[]
      }
      _user_short_date: {
        Args: { p_ts: string; p_user_id: string }
        Returns: string
      }
      _wishlist_hits: {
        Args: { p_user_id?: string }
        Returns: {
          current_price_cents: number
          grading_company: string
          listed_at: string
          listing_collection_id: string
          listing_item_id: string
          name: string
          price_key: string
          prices_refreshed_at: string
          ref_id: string
          savings_pct: number
          seller_avatar_url: string
          seller_display_name: string
          seller_id: string
          seller_username: string
          set_name: string
          snapshot_at: string
          snapshot_price_cents: number
          storefront_id: string
          user_id: string
          wishlist_grade_condition_id: string
          wishlist_item_id: string
          wishlisted_at: string
        }[]
      }
      _wishlist_row_cost_cents: {
        Args: { p_kind: string; p_metadata?: Json; p_ref_id: string }
        Returns: number
      }
      _wishlist_row_cost_cents_from_collection_item: {
        Args: {
          p_grade_condition_id: string
          p_grading_company: string
          p_item_kind: Database['public']['Enums']['item_kind']
          p_ref_id: string
        }
        Returns: number
      }
      _workflow_lost_after: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      accept_offer: {
        Args: { p_offer_id: string }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_post_comment: {
        Args: { p_body: string; p_post_id: string }
        Returns: string
      }
      add_to_collection: {
        Args: {
          p_collection_id: string
          p_condition?: string
          p_grade?: string
          p_item_kind: Database['public']['Enums']['item_kind']
          p_quantity?: number
          p_ref_id: string
          p_user?: string
        }
        Returns: undefined
      }
      apply_card_price_refresh: {
        Args: {
          p_card_id: string
          p_latest_price_cents?: number
          p_prices: Json
        }
        Returns: Json
      }
      auto_confirm_due_transactions: {
        Args: { p_limit?: number }
        Returns: number
      }
      bump_search_query: {
        Args: {
          p_query_hash: string
          p_query_norm: string
          p_query_raw: string
          p_source?: string
        }
        Returns: {
          committed_at: string
          hits: number
          last_seen: string
        }[]
      }
      buy_now: {
        Args: {
          p_card_snapshot?: Json
          p_listing_item_id: string
          p_quantity?: number
        }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ca_province_code: { Args: { p: string }; Returns: string }
      cancel_offer: {
        Args: { p_offer_id: string }
        Returns: {
          buyer_id: string
          buyer_note: string | null
          created_at: string | null
          expires_at: string
          id: string
          kind: string
          seller_id: string
          status: string
          total_amount: number
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'offers'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cancel_unpaid_transaction: {
        Args: { p_offer_id: string }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      canonical_genre: { Args: { p: string }; Returns: string }
      card_popularity: {
        Args: { p_ref_ids: string[] }
        Returns: {
          ref_id: string
          score: number
        }[]
      }
      card_prices_as_of: {
        Args: { p_last_updated: string; p_prices_refreshed_at: string }
        Returns: string
      }
      card_year: {
        Args: {
          p_name: string
          p_release: string
          p_set: string
          p_year: number
        }
        Returns: number
      }
      check_email_registered: { Args: { p_email: string }; Returns: boolean }
      claim_cards_for_backfill_enrichment: {
        Args: { p_lease_seconds?: number; p_limit: number }
        Returns: {
          id: string
          name: string
          set_name: string
        }[]
      }
      claim_cards_for_price_refresh: {
        Args: {
          p_lease_seconds?: number
          p_limit: number
          p_stale_hours?: number
          p_unresolved_retry_hours?: number
        }
        Returns: {
          cardhedge_id: string
          genre: string
          id: string
          name: string
          set_name: string
        }[]
      }
      claim_due_payout_releases: {
        Args: { p_limit?: number }
        Returns: string[]
      }
      claim_push_outbox: {
        Args: { p_limit?: number }
        Returns: {
          action_url: string
          badge: number
          body: string
          category: string
          notification_id: string
          outbox_id: number
          priority: string
          title: string
          tokens: string[]
          user_id: string
        }[]
      }
      claim_push_receipts: {
        Args: { p_limit?: number }
        Returns: {
          outbox_id: number
          tickets: Json
        }[]
      }
      collection_item_facets: {
        Args: { p_collection_id: string; p_filters?: Json; p_search?: string }
        Returns: Json
      }
      collection_item_query: {
        Args: {
          p_collection_id: string
          p_filters?: Json
          p_group?: boolean
          p_page_offset?: number
          p_page_param?: string
          p_page_position?: number
          p_page_size?: number
          p_search?: string
          p_sort?: string
        }
        Returns: {
          asking_price_cents: number
          back_id: string
          card_quantity: number
          card_single_grade: boolean
          card_value: number
          collection_id: string
          collection_item_id: string
          collection_item_value: number
          collection_ref: string
          created_at: string
          extras: string[]
          front_id: string
          genre: string
          grade_condition_id: string
          grades_prices: Json
          grading_company: string
          held_quantity: number
          id: string
          is_manual: boolean
          item_kind: Database['public']['Enums']['item_kind']
          last_updated: string
          latest_price: number
          mirror_of: string
          name: string
          position: number
          price_key: string
          primary_image_cache_id: string
          primary_image_height: number
          primary_image_storage_path: string
          primary_image_width: number
          quantity: number
          ref_id: string
          set_name: string
          sort_created_at: string
          sort_position: number
          updated_at: string
          user_id: string
          variants: string[]
        }[]
      }
      collection_item_query_grouped: {
        Args: {
          p_collection_id: string
          p_page_param?: string
          p_page_size?: number
          p_search?: string
        }
        Returns: {
          items: Json
          ref_id: string
          ref_latest_created_at: string
        }[]
      }
      collection_item_query_grouped_slim: {
        Args: {
          p_collection_id: string
          p_page_param?: string
          p_page_size?: number
          p_search?: string
        }
        Returns: Json
      }
      collection_item_root: { Args: { p_item_id: string }; Returns: string }
      collection_items_by_ref: {
        Args: {
          p_collection_id: string
          p_item_kind?: Database['public']['Enums']['item_kind']
          p_ref_id: string
        }
        Returns: {
          asking_currency: string
          asking_price_cents: number | null
          collection_id: string
          collection_ref: string | null
          created_at: string
          grade_condition_id: string | null
          grading_company: string | null
          held_quantity: number
          id: string
          item_kind: Database['public']['Enums']['item_kind']
          mirror_of: string | null
          position: number
          price_snapshot: Json | null
          price_snapshot_at: string | null
          quantity: number
          ref_id: string
          serial_number: string | null
          source_offer_item_id: string | null
          updated_at: string
          user_id: string
          variants: string[] | null
        }[]
        SetofOptions: {
          from: '*'
          to: 'collection_items'
          isOneToOne: false
          isSetofReturn: true
        }
      }
      collection_totals_for_user: {
        Args: { p_user_id?: string }
        Returns: {
          selling_quantity_total: number
          selling_total_cents: number
          user_id: string
          vault_quantity_total: number
          vault_total_cents: number
          wishlist_quantity_total: number
          wishlist_total_cents: number
        }[]
      }
      collection_valuation: {
        Args: { p_collection_id: string }
        Returns: {
          newest_price_at: string
          priced_quantity: number
          prices_as_of: string
          total_cents: number
          unpriced_quantity: number
        }[]
      }
      collections_with_membership: {
        Args: { p_card: string; p_user: string }
        Returns: {
          accent_color: string
          background_image_id: string
          cover_image_url: string
          created_at: string
          default_background_card_id: string
          description: string
          has_item: boolean
          icon_key: string
          id: string
          name: string
          tags_cache: string[]
          updated_at: string
          user_id: string
          visibility: string
        }[]
      }
      collections_with_membership_query: {
        Args: { p_card: string; p_query?: string; p_user: string }
        Returns: {
          accent_color: string
          background_image_id: string
          cover_image_url: string
          created_at: string
          default_background_card_id: string
          description: string
          has_item: boolean
          icon_key: string
          id: string
          name: string
          tags_cache: string[]
          updated_at: string
          user_id: string
          visibility: string
        }[]
      }
      complete_push_outbox: {
        Args: { p_dead_tokens?: string[]; p_results: Json }
        Returns: undefined
      }
      confirm_transaction_receipt: {
        Args: { p_offer_id: string }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      consume_cardhedger_budget: {
        Args: { p_class: string; p_n?: number; p_scheduled?: boolean }
        Returns: boolean
      }
      counter_offer: {
        Args: { p_note?: string; p_offer_id: string; p_total_amount: number }
        Returns: {
          buyer_id: string
          buyer_note: string | null
          created_at: string | null
          expires_at: string
          id: string
          kind: string
          seller_id: string
          status: string
          total_amount: number
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'offers'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_collection: {
        Args: { p_desc?: string; p_is_public?: boolean; p_name: string }
        Returns: string
      }
      create_manual_card: {
        Args: {
          p_card_number: string
          p_collection_id: string
          p_estimate_cents: number
          p_genre: string
          p_grade_condition_id: string
          p_name: string
          p_parallel: string
          p_player: string
          p_quantity: number
          p_set_name: string
          p_year: number
        }
        Returns: {
          card_id: string
          item_id: string
        }[]
      }
      create_offer: {
        Args: {
          p_buyer_note?: string
          p_items: Json
          p_seller_id: string
          p_total_amount?: number
        }
        Returns: {
          buyer_id: string
          buyer_note: string | null
          created_at: string | null
          expires_at: string
          id: string
          kind: string
          seller_id: string
          status: string
          total_amount: number
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'offers'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_post: {
        Args: {
          p_caption: string
          p_collection_item_id?: string
          p_images?: Json
        }
        Returns: string
      }
      curated_tag_upsert: {
        Args: { p_name: string; p_slug: string; p_weight?: number }
        Returns: string
      }
      curated_tags_import: { Args: { payload: Json }; Returns: Json }
      decline_offer: {
        Args: { p_offer_id: string }
        Returns: {
          buyer_id: string
          buyer_note: string | null
          created_at: string | null
          expires_at: string
          id: string
          kind: string
          seller_id: string
          status: string
          total_amount: number
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'offers'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_collection_item_photo: {
        Args: { p_photo_id: string }
        Returns: string
      }
      dispute_transaction: {
        Args: { p_offer_id: string }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      due_marketplace_feeds: {
        Args: { p_force?: boolean; p_keys?: string[] }
        Returns: {
          filter: Json
          key: string
          order_by: string
          result_limit: number
        }[]
      }
      effective_user_id: { Args: Record<PropertyKey, never>; Returns: string }
      ensure_card_stub:
        | {
            Args: {
              p_external_id?: string
              p_genre?: string
              p_grades_prices?: Json
              p_id: string
              p_image_url?: string
              p_latest_price?: number
              p_name: string
              p_provider?: string
              p_set_name?: string
            }
            Returns: undefined
          }
        | {
            Args: {
              p_external_id?: string
              p_genre?: string
              p_id: string
              p_name: string
              p_provider?: string
              p_set_name?: string
            }
            Returns: undefined
          }
      ensure_default_collections: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ensure_default_collections_for_user: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      ensure_demo_mapping: {
        Args: { p_base_user_id: string }
        Returns: undefined
      }
      ensure_pinned_group_for_user: {
        Args: { p_user_id: string }
        Returns: string
      }
      expire_offers: { Args: Record<PropertyKey, never>; Returns: number }
      expire_unpaid_transactions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      finish_upload_purge: {
        Args: { p_error?: string; p_removed: number; p_user: string }
        Returns: undefined
      }
      generate_wishlist_hit_notifications: {
        Args: { p_max_per_user?: number }
        Returns: number
      }
      get_activation_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          activated: boolean
          has_collection_item: boolean
          has_offer: boolean
          has_storefront: boolean
        }[]
      }
      get_active_promos: {
        Args: { p_placement?: string }
        Returns: {
          accent: string
          badge: string
          body: string
          cta: Json
          ends_at: string
          hero_image_path: string
          id: string
          item_count: number
          items: Json
          mode: string
          placement: string
          priority: number
          release_date: string
          section_key: string
          slug: string
          subtitle: string
          template: string
          title: string
        }[]
      }
      get_featured_listings: {
        Args: { result_limit?: number }
        Returns: {
          back_id: string
          collection_id: string
          collection_item_id: string
          front_id: string
          genre: string
          grade_condition_id: string
          grades_prices: Json
          grading_company: string
          item_kind: Database['public']['Enums']['item_kind']
          latest_price: number
          listed_at: string
          market_value: number
          name: string
          popularity_score: number
          price_key: string
          quantity: number
          ref_id: string
          seller_avatar_url: string
          seller_display_name: string
          seller_id: string
          seller_username: string
          set_name: string
          storefront_id: string
          variants: string[]
        }[]
      }
      get_follow_counts: {
        Args: { p_user_id: string }
        Returns: {
          followers: number
          following: number
          is_following: boolean
        }[]
      }
      get_followed_sellers: {
        Args: Record<PropertyKey, never>
        Returns: {
          seller_id: string
        }[]
      }
      get_home_feed_sections: {
        Args: Record<PropertyKey, never>
        Returns: {
          icon: string
          key: string
          layout: Json
          result_limit: number
          sort_order: number
          title: string
        }[]
      }
      get_marketplace_filter_options: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_marketplace_sections: {
        Args: Record<PropertyKey, never>
        Returns: {
          items: Json
          refreshed_at: string
          section_key: string
          sort_order: number
          title: string
        }[]
      }
      get_my_promo_interests: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_portfolio_history: {
        Args: { p_collection_id: string; p_from?: string; p_to?: string }
        Returns: {
          quantity_total: number
          snapshotted_at: string
          total_cents: number
        }[]
      }
      get_post_comments: {
        Args: { p_after?: string; p_limit?: number; p_post_id: string }
        Returns: {
          author: Json
          body: string
          created_at: string
          id: string
          user_id: string
        }[]
      }
      get_postable_items: {
        Args: { p_item_id?: string; p_search?: string }
        Returns: {
          asking_price_cents: number
          card_id: string
          collection_item_id: string
          collection_name: string
          for_sale: boolean
          grade_label: string
          name: string
          quantity: number
          set_name: string
        }[]
      }
      get_posts: {
        Args: {
          p_before?: string
          p_following?: boolean
          p_limit?: number
          p_post_id?: string
          p_user_id?: string
        }
        Returns: {
          author: Json
          caption: string
          card: Json
          comment_count: number
          created_at: string
          id: string
          images: Json
          like_count: number
          liked_by_me: boolean
          user_id: string
        }[]
      }
      get_promo_preview: {
        Args: { p_token: string }
        Returns: {
          accent: string
          badge: string
          body: string
          cta: Json
          ends_at: string
          hero_image_path: string
          id: string
          item_count: number
          items: Json
          mode: string
          phase: string
          placement: string
          priority: number
          release_date: string
          section_key: string
          slug: string
          status: string
          subtitle: string
          template: string
          title: string
        }[]
      }
      get_public_profile: {
        Args: { target_user_id: string }
        Returns: {
          avatar_url: string
          bio: string
          display_name: string
          is_seller: boolean
          location: string
          user_id: string
          username: string
        }[]
      }
      get_public_profiles: {
        Args: { user_ids: string[] }
        Returns: {
          avatar_url: string
          display_name: string
          is_seller: boolean
          user_id: string
          username: string
        }[]
      }
      get_public_storefronts: {
        Args: { page_param?: string; result_limit?: number }
        Returns: {
          description: string
          item_count: number
          listed_at: string
          seller_avatar_url: string
          seller_display_name: string
          seller_id: string
          seller_is_seller: boolean
          seller_username: string
          storefront_id: string
          tags: string[]
          title: string
        }[]
      }
      get_push_preferences: { Args: Record<PropertyKey, never>; Returns: Json }
      get_recommended_listings: {
        Args: { result_limit?: number }
        Returns: {
          asking_price_cents: number
          back_id: string
          collection_id: string
          collection_item_id: string
          front_id: string
          genre: string
          grade_condition_id: string
          grades_prices: Json
          grading_company: string
          item_kind: Database['public']['Enums']['item_kind']
          latest_price: number
          listed_at: string
          market_value: number
          name: string
          popularity_score: number
          price_key: string
          quantity: number
          ref_id: string
          seller_avatar_url: string
          seller_display_name: string
          seller_id: string
          seller_username: string
          set_name: string
          storefront_id: string
          variants: string[]
        }[]
      }
      get_suggested_sellers: {
        Args: { exclude_user_id?: string; result_limit?: number }
        Returns: {
          avatar_url: string
          display_name: string
          is_seller: boolean
          user_id: string
          username: string
        }[]
      }
      get_tag_categories: {
        Args: { tags: string[] }
        Returns: {
          category_names: string[]
          category_slugs: string[]
          input_text: string
          tag_id: string
          tag_name: string
          tag_slug: string
        }[]
      }
      get_ticker_items: {
        Args: { p_days?: number; p_limit?: number }
        Returns: {
          change_pct: number
          current_cents: number
          name: string
          past_cents: number
          price_key: string
          ref_id: string
          set_name: string
          source: string
        }[]
      }
      get_transaction_review_state: {
        Args: { p_transaction_id: string }
        Returns: Json
      }
      get_user_review_summary: { Args: { p_user_id: string }; Returns: Json }
      get_user_reviews: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_role?: string
          p_user_id: string
        }
        Returns: {
          comment: string
          created_at: string
          id: string
          rating: number
          reviewee_role: string
          reviewer_avatar_url: string
          reviewer_display_name: string
          reviewer_id: string
          reviewer_username: string
        }[]
      }
      get_wishlist_hits: {
        Args: { p_limit?: number }
        Returns: {
          current_price_cents: number
          grading_company: string
          listed_at: string
          listing_collection_id: string
          listing_item_id: string
          name: string
          other_listings_count: number
          price_key: string
          prices_refreshed_at: string
          ref_id: string
          savings_pct: number
          seller_avatar_url: string
          seller_display_name: string
          seller_id: string
          seller_username: string
          set_name: string
          snapshot_at: string
          snapshot_price_cents: number
          storefront_id: string
          wishlist_item_id: string
          wishlisted_at: string
        }[]
      }
      grade_condition_price_key: {
        Args: { p_grade_condition_id: string }
        Returns: string
      }
      grade_key: { Args: { p_slug: string; p_value: number }; Returns: string }
      is_demo_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      item_details: {
        Args: { p_item_id: string }
        Returns: {
          condition_notes: string
          cost_basis_cents: number
          item_id: string
          market_value_cents: number
          quantity: number
          root_id: string
          serial_number: string
          unrealized_cents: number
        }[]
      }
      join_waitlist: {
        Args: { p_consent_text: string; p_email: string }
        Returns: undefined
      }
      like_escape: { Args: { p: string }; Returns: string }
      list_card_genres: {
        Args: Record<PropertyKey, never>
        Returns: {
          genre: string
          n: number
        }[]
      }
      list_card_sets: {
        Args: { p_genre?: string }
        Returns: {
          n: number
          set_name: string
        }[]
      }
      list_for_sale: {
        Args: {
          p_asking_price_cents: number
          p_item_id: string
          p_quantity: number
        }
        Returns: {
          asking_currency: string
          asking_price_cents: number | null
          collection_id: string
          collection_ref: string | null
          created_at: string
          grade_condition_id: string | null
          grading_company: string | null
          held_quantity: number
          id: string
          item_kind: Database['public']['Enums']['item_kind']
          mirror_of: string | null
          position: number
          price_snapshot: Json | null
          price_snapshot_at: string | null
          quantity: number
          ref_id: string
          serial_number: string | null
          source_offer_item_id: string | null
          updated_at: string
          user_id: string
          variants: string[] | null
        }
        SetofOptions: {
          from: '*'
          to: 'collection_items'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_card_price_refresh: {
        Args: { p_card_id: string; p_status: string }
        Returns: undefined
      }
      mark_transaction_delivered: {
        Args: { p_offer_id: string }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_transaction_shipped: {
        Args: {
          p_carrier?: string
          p_offer_id: string
          p_tracking_number?: string
        }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      marketplace_feed_filter_errors: {
        Args: { p_filter: Json }
        Returns: string[]
      }
      marketplace_feed_listings: {
        Args: { p_filter: Json; p_limit?: number; p_order_by?: string }
        Returns: {
          collection_item_id: string
          payload: Json
          rank: number
        }[]
      }
      most_used_variants: {
        Args: { p_card_id: string; p_limit?: number; p_query?: string }
        Returns: {
          total_quantity: number
          usage_count: number
          variant_id: string
          variant_name: string
        }[]
      }
      my_card_upload_usage: {
        Args: { p_collection_item_id: string }
        Returns: {
          quota_bytes: number
          used_bytes: number
        }[]
      }
      my_upload_usage: {
        Args: Record<PropertyKey, never>
        Returns: {
          file_count: number
          quota_bytes: number
          used_bytes: number
          warn_percent: number
        }[]
      }
      normalize_ca_postal_code: { Args: { p: string }; Returns: string }
      normalize_grade_key: { Args: { p_key: string }; Returns: string }
      normalize_grades_prices: { Args: { p: Json }; Returns: Json }
      offer_response_window: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      pending_upload_purges: {
        Args: { p_files_per_user?: number; p_limit?: number }
        Returns: {
          paths: string[]
          user_id: string
        }[]
      }
      platform_flag: { Args: { p_key: string }; Returns: boolean }
      platform_setting_bigint: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      platform_setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      platform_setting_text: {
        Args: { p_default: string; p_key: string }
        Returns: string
      }
      portfolio_gain: {
        Args: Record<PropertyKey, never>
        Returns: {
          cost_cents: number
          realized_cents: number
          realized_quantity: number
          realized_without_cost_quantity: number
          unrealized_cents: number
          with_cost_quantity: number
          without_cost_quantity: number
        }[]
      }
      publish_snapshot: {
        Args: {
          p_collection_id: string
          p_owner: string
          p_slug: string
          p_subset?: Json
          p_title: string
        }
        Returns: string
      }
      quote_order_pricing: {
        Args: {
          p_item_cents: number
          p_shipping_cents?: number
          p_tax_cents?: number
        }
        Returns: Json
      }
      record_payout_release_attempt: {
        Args: {
          p_detail?: Json
          p_outcome: string
          p_retry_after?: string
          p_transaction_id: string
        }
        Returns: undefined
      }
      record_promo_event: {
        Args: {
          p_kind: string
          p_placement?: string
          p_promo_id: string
          p_session_id: string
        }
        Returns: boolean
      }
      refresh_collection_backgrounds: {
        Args: { p_limit?: number }
        Returns: number
      }
      refresh_marketplace_sections: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      register_push_token: {
        Args: { p_device_name?: string; p_platform: string; p_token: string }
        Returns: undefined
      }
      release_card_price_refresh: {
        Args: { p_card_ids: string[] }
        Returns: undefined
      }
      release_cardhedger_budget: {
        Args: {
          p_class: string
          p_day?: string
          p_n: number
          p_scheduled?: boolean
        }
        Returns: undefined
      }
      remove_pinned_collection: {
        Args: { p_collection_id: string }
        Returns: undefined
      }
      reorder_collection_items: {
        Args: { p_collection_id: string; p_ref_ids: string[] }
        Returns: undefined
      }
      resolve_external_refs: {
        Args: { p_ids: string[]; p_provider: string }
        Returns: {
          card_id: string
          external_id: string
        }[]
      }
      search_cards_blended: {
        Args: {
          p_genre?: string
          p_limit?: number
          p_max_price?: number
          p_min_price?: number
          p_q: string
          p_sealed?: boolean
          p_sets?: string[]
        }
        Returns: {
          id: string
          latest_price: number
          name: string
          reason: Json
          score: number
          set_name: string
          snippet: string
        }[]
      }
      search_collections: {
        Args: { p_limit?: number; p_q?: string }
        Returns: {
          accent_color: string
          collection_id: string
          description: string
          item_count: number
          name: string
          owner_avatar_url: string
          owner_display_name: string
          owner_id: string
          owner_username: string
          preview_card_ids: string[]
        }[]
      }
      search_marketplace_listings: {
        Args: {
          p_companies?: string[]
          p_genres?: string[]
          p_grade_min?: number
          p_grading?: string
          p_limit?: number
          p_offset?: number
          p_player?: string
          p_price_max_cents?: number
          p_price_min_cents?: number
          p_serial_only?: boolean
          p_sets?: string[]
          p_sort?: string
          p_within_km?: number
          p_year_max?: number
          p_year_min?: number
        }
        Returns: {
          asking_price_cents: number
          back_id: string
          collection_id: string
          collection_item_id: string
          front_id: string
          genre: string
          grade_condition_id: string
          grade_value: number
          grades_prices: Json
          grading_company: string
          item_kind: Database['public']['Enums']['item_kind']
          latest_price: number
          listed_at: string
          market_value: number
          name: string
          player: string
          popularity_score: number
          price_cents: number
          price_key: string
          quantity: number
          ref_id: string
          sealed: boolean
          seller_avatar_url: string
          seller_display_name: string
          seller_id: string
          seller_username: string
          serial_number: string
          set_name: string
          storefront_id: string
          total_count: number
          variants: string[]
          year: number
        }[]
      }
      search_people: {
        Args: { p_limit?: number; p_q?: string }
        Returns: {
          avatar_url: string
          display_name: string
          follower_count: number
          is_following: boolean
          is_seller: boolean
          user_id: string
          username: string
        }[]
      }
      search_storefront_items: {
        Args: {
          p_genre?: string
          p_grading?: string[]
          p_limit?: number
          p_max_price?: number
          p_min_price?: number
          p_q?: string
          p_sealed?: boolean
          p_sets?: string[]
        }
        Returns: {
          card_id: string
          genre: string
          grade_label: string
          grading_company: string
          id: string
          name: string
          price: number
          reason: Json
          score: number
          sealed: boolean
          seller_id: string
          seller_username: string
          set_name: string
          snippet: string
        }[]
      }
      search_storefronts: {
        Args: { p_limit?: number; p_q?: string }
        Returns: {
          item_count: number
          matched_item_count: number
          preview_card_ids: string[]
          seller_avatar_url: string
          seller_display_name: string
          seller_id: string
          seller_username: string
          storefront_id: string
          title: string
        }[]
      }
      seller_payouts_ready: { Args: { p_user_id: string }; Returns: boolean }
      send_auto_confirm_reminders: {
        Args: { p_limit?: number }
        Returns: number
      }
      set_asking_price: {
        Args: { p_asking_price_cents: number; p_item_id: string }
        Returns: {
          asking_currency: string
          asking_price_cents: number | null
          collection_id: string
          collection_ref: string | null
          created_at: string
          grade_condition_id: string | null
          grading_company: string | null
          held_quantity: number
          id: string
          item_kind: Database['public']['Enums']['item_kind']
          mirror_of: string | null
          position: number
          price_snapshot: Json | null
          price_snapshot_at: string | null
          quantity: number
          ref_id: string
          serial_number: string | null
          source_offer_item_id: string | null
          updated_at: string
          user_id: string
          variants: string[] | null
        }
        SetofOptions: {
          from: '*'
          to: 'collection_items'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_item_details: {
        Args: {
          p_condition_notes: string
          p_cost_basis_cents: number
          p_item_id: string
          p_serial_number: string
        }
        Returns: {
          condition_notes: string
          cost_basis_cents: number
          item_id: string
          market_value_cents: number
          quantity: number
          root_id: string
          serial_number: string
          unrealized_cents: number
        }[]
      }
      set_primary_collection_item_photo: {
        Args: { p_photo_id: string }
        Returns: undefined
      }
      set_promo_interest: {
        Args: { p_on: boolean; p_promo_id: string }
        Returns: boolean
      }
      set_push_preferences: { Args: { p_patch: Json }; Returns: Json }
      set_transaction_shipping_address: {
        Args: { p_address: Json; p_offer_id: string }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_transaction_shipping_address_from_saved: {
        Args: { p_address_id: string; p_offer_id: string }
        Returns: {
          application_fee_cents: number | null
          auto_confirm_at: string | null
          auto_confirm_reminded_for: string | null
          buyer_fee_cents: number | null
          buyer_shipping_address: Json | null
          buyer_total_cents: number | null
          canceled_at: string | null
          carrier: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          delivered_at: string | null
          holds_stock: boolean
          id: string
          item_amount_cents: number | null
          offer_id: string
          paid_at: string | null
          payment_due_at: string | null
          payment_status: string
          payout_fee_estimate_cents: number | null
          payout_release_after: string | null
          payout_released_at: string | null
          payout_status: string
          platform_fee_base_cents: number | null
          platform_fee_cents: number | null
          platform_fee_payer: string | null
          priced_at: string | null
          pricing: Json | null
          processing_fee_estimate_cents: number | null
          processing_fee_payer: string | null
          seller_amount_cents: number | null
          shipped_at: string | null
          shipping_amount_cents: number | null
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_tax_calculation_id: string | null
          stripe_tax_transaction_id: string | null
          stripe_transfer_id: string | null
          tax_amount_cents: number | null
          tax_fee_estimate_cents: number | null
          tracking_number: string | null
          tracking_url: string | null
          transferred_at: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'transactions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      shipping_address_snapshot: {
        Args: {
          a: Omit<
            Database['public']['Tables']['shipping_addresses']['Row'],
            Database['public']['Tables']['shipping_addresses']['ComputedFields']
          >
        }
        Returns: Json
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { '': string }; Returns: string[] }
      social_display_name: { Args: { p_user_id: string }; Returns: string }
      submit_feedback: {
        Args: {
          p_context?: Json
          p_kind: string
          p_message: string
          p_screenshot_path?: string
        }
        Returns: string
      }
      submit_transaction_review: {
        Args: { p_comment?: string; p_rating: number; p_transaction_id: string }
        Returns: {
          comment: string | null
          created_at: string
          id: string
          rating: number
          reviewee_id: string
          reviewer_id: string
          reviewer_role: string
          transaction_id: string
        }
        SetofOptions: {
          from: '*'
          to: 'transaction_reviews'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      suggest_tags: {
        Args: {
          category_ids?: string[]
          category_slugs?: string[]
          category_w?: number
          curated_w?: number
          global_w?: number
          max_results?: number
          personal_w?: number
          q?: string
          sim_thresh?: number
          tau_hours?: number
        }
        Returns: {
          id: string
          name: string
          score: number
        }[]
      }
      suggest_tags_v2: {
        Args: {
          category_ids?: string[]
          category_slugs?: string[]
          category_w?: number
          curated_w?: number
          global_w?: number
          max_results?: number
          personal_w?: number
          q?: string
          sim_thresh?: number
          tau_hours?: number
        }
        Returns: {
          category_names: string[]
          category_slugs: string[]
          id: string
          name: string
          score: number
        }[]
      }
      toggle_post_like: {
        Args: { p_post_id: string }
        Returns: {
          like_count: number
          liked: boolean
        }[]
      }
      toggle_seller_follow: {
        Args: { p_seller_id: string }
        Returns: {
          is_following: boolean
        }[]
      }
      touch_collection_group_item: {
        Args: { p_collection_id: string; p_group_id: string }
        Returns: undefined
      }
      touch_pinned_collection: {
        Args: { p_collection_id: string }
        Returns: undefined
      }
      touch_recent_view:
        | {
            Args: {
              p_ctx?: Json
              p_source?: string
              p_target_id: string
              p_target_type: Database['public']['Enums']['view_target']
            }
            Returns: undefined
          }
        | {
            Args: {
              p_item_id: string
              p_item_type: string
              p_meta?: Json
              p_user_id: string
            }
            Returns: undefined
          }
      touch_saved_collection: {
        Args: { p_collection_id: string }
        Returns: undefined
      }
      track_workflow_event: {
        Args: {
          p_event: string
          p_flow: string
          p_meta?: Json
          p_run_id: string
          p_step?: string
        }
        Returns: boolean
      }
      unlist_item: {
        Args: { p_item_id: string }
        Returns: {
          asking_currency: string
          asking_price_cents: number | null
          collection_id: string
          collection_ref: string | null
          created_at: string
          grade_condition_id: string | null
          grading_company: string | null
          held_quantity: number
          id: string
          item_kind: Database['public']['Enums']['item_kind']
          mirror_of: string | null
          position: number
          price_snapshot: Json | null
          price_snapshot_at: string | null
          quantity: number
          ref_id: string
          serial_number: string | null
          source_offer_item_id: string | null
          updated_at: string
          user_id: string
          variants: string[] | null
        }
        SetofOptions: {
          from: '*'
          to: 'collection_items'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      unregister_push_token: { Args: { p_token: string }; Returns: undefined }
      update_manual_card: {
        Args: {
          p_card_id: string
          p_card_number: string
          p_estimate_cents: number
          p_genre: string
          p_grade_condition_id: string
          p_name: string
          p_parallel: string
          p_player: string
          p_set_name: string
          p_year: number
        }
        Returns: {
          back_id: string | null
          back_image_id: string | null
          card_number: string | null
          created_at: string | null
          created_by: string | null
          enriched_at: string | null
          enrichment_locked_at: string | null
          extra_image_ids: string[] | null
          extras: string[] | null
          front_id: string | null
          front_image_id: string | null
          genre: string
          grades_prices: NonNullable<Json>
          id: string
          is_manual: boolean
          last_updated: string
          latest_price: number | null
          name: string
          parallel: string | null
          player: string | null
          price_refresh_attempted_at: string | null
          price_refresh_locked_at: string | null
          price_refresh_status: string | null
          prices_refreshed_at: string | null
          release_date: string | null
          sealed: boolean
          search_vector: unknown
          set_name: string
          year: number | null
        }
        SetofOptions: {
          from: '*'
          to: 'cards'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_collection_items: {
        Args: { p_collection_id: string; p_items: Json; p_owner: string }
        Returns: undefined
      }
      upsert_image_by_url: {
        Args: { p_h: number; p_mime: string; p_url: string; p_w: number }
        Returns: string
      }
      wishlist_recompute_total: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      wishlist_set_grades: {
        Args: {
          p_delete_when_empty?: boolean
          p_grades: string[]
          p_kind: string
          p_ref_id: string
        }
        Returns: {
          grades: string[]
        }[]
      }
      wishlist_toggle: {
        Args: { p_grade_cond_id?: string; p_kind: string; p_ref_id: string }
        Returns: {
          is_wishlisted: boolean
        }[]
      }
      wishlist_toggle_grade: {
        Args: {
          p_delete_when_empty?: boolean
          p_grade: string
          p_kind: string
          p_ref_id: string
        }
        Returns: {
          grades: string[]
        }[]
      }
      wishlist_total: { Args: Record<PropertyKey, never>; Returns: number }
      write_marketplace_section: {
        Args: { p_key: string; p_rows: Json }
        Returns: number
      }
    }
    Enums: {
      item_kind: 'card'
      view_target: 'card' | 'listing'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      item_kind: ['card'],
      view_target: ['card', 'listing'],
    },
  },
} as const
