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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      commodity: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          is_weighted_commodity: boolean
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          is_weighted_commodity?: boolean
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          is_weighted_commodity?: boolean
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "commodity_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      country: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          iso_dail_prefix_number: string
          iso_number: string
          iso2_code: string
          iso3_code: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          iso_dail_prefix_number: string
          iso_number: string
          iso2_code: string
          iso3_code: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          iso_dail_prefix_number?: string
          iso_number?: string
          iso2_code?: string
          iso3_code?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      expense_detail: {
        Row: {
          amount_excl_vat: number | null
          amount_incl_vat: number
          created_by: string | null
          created_on: string
          expense_header_id: string
          id: string
          is_deleted: boolean
          truck_id: string
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
          vat_rate_perc: number
        }
        ComputedFields: never
        Insert: {
          amount_excl_vat?: never
          amount_incl_vat?: number
          created_by?: string | null
          created_on?: string
          expense_header_id: string
          id?: string
          is_deleted?: boolean
          truck_id: string
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
          vat_rate_perc?: number
        }
        Update: {
          amount_excl_vat?: never
          amount_incl_vat?: number
          created_by?: string | null
          created_on?: string
          expense_header_id?: string
          id?: string
          is_deleted?: boolean
          truck_id?: string
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
          vat_rate_perc?: number
        }
        Relationships: [
          {
            foreignKeyName: "expense_detail_expense_header_id_fkey"
            columns: ["expense_header_id"]
            isOneToOne: false
            referencedRelation: "expense_header"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_detail_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "truck"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_detail_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_fuel_detail: {
        Row: {
          created_by: string | null
          created_on: string
          expense_header_id: string
          litres_pumped: number | null
          location_id: string
          odometer_km: number | null
          odometer_photo_url: string | null
          price_per_litre: number | null
          pump_photo_1_url: string | null
          pump_photo_2_url: string | null
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          expense_header_id: string
          litres_pumped?: number | null
          location_id: string
          odometer_km?: number | null
          odometer_photo_url?: string | null
          price_per_litre?: number | null
          pump_photo_1_url?: string | null
          pump_photo_2_url?: string | null
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          expense_header_id?: string
          litres_pumped?: number | null
          location_id?: string
          odometer_km?: number | null
          odometer_photo_url?: string | null
          price_per_litre?: number | null
          pump_photo_1_url?: string | null
          pump_photo_2_url?: string | null
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_fuel_detail_expense_header_id_fkey"
            columns: ["expense_header_id"]
            isOneToOne: true
            referencedRelation: "expense_header"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_fuel_detail_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_fuel_detail_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_header: {
        Row: {
          amount_excl_vat: number | null
          amount_incl_vat: number
          created_by: string | null
          created_on: string
          driver_id: string | null
          expense_date: string
          expense_number: number
          expense_type_id: string
          financial_reference_number: string | null
          has_linked_fuel_order: boolean
          id: string
          is_deleted: boolean
          is_docs_checked: boolean
          payment_method: Database["public"]["Enums"]["payment_method_enum"]
          slip_doc_url: string | null
          status: Database["public"]["Enums"]["expense_status_enum"]
          supplier_order_doc_url: string | null
          supplier_order_number: string | null
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
          vat_amount: number | null
          vat_rate_perc: number
        }
        ComputedFields: never
        Insert: {
          amount_excl_vat?: never
          amount_incl_vat?: number
          created_by?: string | null
          created_on?: string
          driver_id?: string | null
          expense_date?: string
          expense_number: number
          expense_type_id: string
          financial_reference_number?: string | null
          has_linked_fuel_order?: boolean
          id?: string
          is_deleted?: boolean
          is_docs_checked?: boolean
          payment_method?: Database["public"]["Enums"]["payment_method_enum"]
          slip_doc_url?: string | null
          status?: Database["public"]["Enums"]["expense_status_enum"]
          supplier_order_doc_url?: string | null
          supplier_order_number?: string | null
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
          vat_amount?: never
          vat_rate_perc?: number
        }
        Update: {
          amount_excl_vat?: never
          amount_incl_vat?: number
          created_by?: string | null
          created_on?: string
          driver_id?: string | null
          expense_date?: string
          expense_number?: number
          expense_type_id?: string
          financial_reference_number?: string | null
          has_linked_fuel_order?: boolean
          id?: string
          is_deleted?: boolean
          is_docs_checked?: boolean
          payment_method?: Database["public"]["Enums"]["payment_method_enum"]
          slip_doc_url?: string | null
          status?: Database["public"]["Enums"]["expense_status_enum"]
          supplier_order_doc_url?: string | null
          supplier_order_number?: string | null
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
          vat_amount?: never
          vat_rate_perc?: number
        }
        Relationships: [
          {
            foreignKeyName: "expense_header_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_header_expense_type_id_fkey"
            columns: ["expense_type_id"]
            isOneToOne: false
            referencedRelation: "expense_type"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_header_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_scope: {
        Row: {
          created_by: string | null
          created_on: string
          description: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          description?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          description?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      expense_type: {
        Row: {
          created_by: string | null
          created_on: string
          expense_allocation:
            | Database["public"]["Enums"]["expense_allocation_enum"]
            | null
          expense_scope_id: string
          id: string
          is_copy_previous_enabled: boolean
          is_driver_expense: boolean
          max_expense_amount: number | null
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          system_code: string | null
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
          vat_rate_type: Database["public"]["Enums"]["vat_rate_type_enum"]
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          expense_allocation?:
            | Database["public"]["Enums"]["expense_allocation_enum"]
            | null
          expense_scope_id: string
          id?: string
          is_copy_previous_enabled?: boolean
          is_driver_expense?: boolean
          max_expense_amount?: number | null
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          system_code?: string | null
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
          vat_rate_type?: Database["public"]["Enums"]["vat_rate_type_enum"]
        }
        Update: {
          created_by?: string | null
          created_on?: string
          expense_allocation?:
            | Database["public"]["Enums"]["expense_allocation_enum"]
            | null
          expense_scope_id?: string
          id?: string
          is_copy_previous_enabled?: boolean
          is_driver_expense?: boolean
          max_expense_amount?: number | null
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          system_code?: string | null
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
          vat_rate_type?: Database["public"]["Enums"]["vat_rate_type_enum"]
        }
        Relationships: [
          {
            foreignKeyName: "expense_type_expense_scope_id_fkey"
            columns: ["expense_scope_id"]
            isOneToOne: false
            referencedRelation: "expense_scope"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_type_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_type_truck: {
        Row: {
          created_by: string | null
          created_on: string
          expense_type_id: string
          id: string
          truck_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          expense_type_id: string
          id?: string
          truck_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          expense_type_id?: string
          id?: string
          truck_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_type_truck_expense_type_id_fkey"
            columns: ["expense_type_id"]
            isOneToOne: false
            referencedRelation: "expense_type"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_type_truck_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "truck"
            referencedColumns: ["id"]
          },
        ]
      }
      fire_extinguisher: {
        Row: {
          created_by: string | null
          created_on: string
          fire_extinguisher_category_id: string
          id: string
          name: string
          next_service_on: string
          purchased_on: string
          size_kg: number
          status: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          fire_extinguisher_category_id: string
          id?: string
          name: string
          next_service_on: string
          purchased_on: string
          size_kg: number
          status?: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          fire_extinguisher_category_id?: string
          id?: string
          name?: string
          next_service_on?: string
          purchased_on?: string
          size_kg?: number
          status?: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "fire_extinguisher_fire_extinguisher_category_id_fkey"
            columns: ["fire_extinguisher_category_id"]
            isOneToOne: false
            referencedRelation: "fire_extinguisher_category"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fire_extinguisher_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_fire_extinguisher_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "trucking_hero_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_fire_extinguisher_updated_by"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "trucking_hero_user"
            referencedColumns: ["id"]
          },
        ]
      }
      fire_extinguisher_category: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      invoice_status: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      load_order: {
        Row: {
          cloned_load_order_number: number | null
          commodity_id: string
          created_by: string | null
          created_on: string
          current_stop_sequence: number
          empty_dropoff_weight_ton: number | null
          empty_pickup_weight_ton: number | null
          full_dropoff_weight_ton: number | null
          full_pickup_weight_ton: number | null
          id: string
          is_deleted: boolean
          load_confirmation_doc_url: string | null
          load_confirmation_number: string | null
          load_doc_url: string | null
          load_order_number: number
          load_order_status_id: string
          load_rejection_reason_id: string | null
          master_client_id: string
          net_dropoff_weight_ton: number | null
          net_pickup_weight_ton: number | null
          offload_doc_url: string | null
          proof_of_delivery_doc_url: string | null
          proof_of_delivery_number: string | null
          trip_status_id: string
          trip_status_updated_on: string | null
          truck_id: string | null
          truck_stop_order_doc_url: string | null
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          cloned_load_order_number?: number | null
          commodity_id: string
          created_by?: string | null
          created_on?: string
          current_stop_sequence?: number
          empty_dropoff_weight_ton?: number | null
          empty_pickup_weight_ton?: number | null
          full_dropoff_weight_ton?: number | null
          full_pickup_weight_ton?: number | null
          id?: string
          is_deleted?: boolean
          load_confirmation_doc_url?: string | null
          load_confirmation_number?: string | null
          load_doc_url?: string | null
          load_order_number: number
          load_order_status_id: string
          load_rejection_reason_id?: string | null
          master_client_id: string
          net_dropoff_weight_ton?: never
          net_pickup_weight_ton?: never
          offload_doc_url?: string | null
          proof_of_delivery_doc_url?: string | null
          proof_of_delivery_number?: string | null
          trip_status_id: string
          trip_status_updated_on?: string | null
          truck_id?: string | null
          truck_stop_order_doc_url?: string | null
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          cloned_load_order_number?: number | null
          commodity_id?: string
          created_by?: string | null
          created_on?: string
          current_stop_sequence?: number
          empty_dropoff_weight_ton?: number | null
          empty_pickup_weight_ton?: number | null
          full_dropoff_weight_ton?: number | null
          full_pickup_weight_ton?: number | null
          id?: string
          is_deleted?: boolean
          load_confirmation_doc_url?: string | null
          load_confirmation_number?: string | null
          load_doc_url?: string | null
          load_order_number?: number
          load_order_status_id?: string
          load_rejection_reason_id?: string | null
          master_client_id?: string
          net_dropoff_weight_ton?: never
          net_pickup_weight_ton?: never
          offload_doc_url?: string | null
          proof_of_delivery_doc_url?: string | null
          proof_of_delivery_number?: string | null
          trip_status_id?: string
          trip_status_updated_on?: string | null
          truck_id?: string | null
          truck_stop_order_doc_url?: string | null
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "load_order_commodity_id_fkey"
            columns: ["commodity_id"]
            isOneToOne: false
            referencedRelation: "commodity"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_load_order_status_id_fkey"
            columns: ["load_order_status_id"]
            isOneToOne: false
            referencedRelation: "load_order_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_load_rejection_reason_id_fkey"
            columns: ["load_rejection_reason_id"]
            isOneToOne: false
            referencedRelation: "load_rejection_reason"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_master_client_id_fkey"
            columns: ["master_client_id"]
            isOneToOne: false
            referencedRelation: "master_client"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_trip_status_id_fkey"
            columns: ["trip_status_id"]
            isOneToOne: false
            referencedRelation: "trip_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "truck"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      load_order_driver: {
        Row: {
          created_by: string | null
          created_on: string
          driver_id: string
          id: string
          is_takeover_driver: boolean
          load_order_id: string
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          driver_id: string
          id?: string
          is_takeover_driver?: boolean
          load_order_id: string
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          driver_id?: string
          id?: string
          is_takeover_driver?: boolean
          load_order_id?: string
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "load_order_driver_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_driver_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: false
            referencedRelation: "load_order"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_driver_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: false
            referencedRelation: "load_order_weight_variance_view"
            referencedColumns: ["load_order_id"]
          },
          {
            foreignKeyName: "load_order_driver_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: false
            referencedRelation: "truck_current_load_view"
            referencedColumns: ["load_order_id"]
          },
          {
            foreignKeyName: "load_order_driver_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      load_order_invoice: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          invoice_amount_excl_vat: number | null
          invoice_date: string | null
          invoice_number: string | null
          invoice_paid_date: string | null
          invoice_sent_date: string | null
          invoice_status_id: string
          invoiced_amount_incl_vat: number | null
          is_documents_checked: boolean
          is_physical_docs_received: boolean
          load_order_id: string
          price_per_ton_excl_vat: number | null
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
          vat_amount: number | null
          vat_rate_perc: number
          weight_invoiced_ton: number | null
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          invoice_amount_excl_vat?: never
          invoice_date?: string | null
          invoice_number?: string | null
          invoice_paid_date?: string | null
          invoice_sent_date?: string | null
          invoice_status_id: string
          invoiced_amount_incl_vat?: never
          is_documents_checked?: boolean
          is_physical_docs_received?: boolean
          load_order_id: string
          price_per_ton_excl_vat?: number | null
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
          vat_amount?: never
          vat_rate_perc?: number
          weight_invoiced_ton?: number | null
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          invoice_amount_excl_vat?: never
          invoice_date?: string | null
          invoice_number?: string | null
          invoice_paid_date?: string | null
          invoice_sent_date?: string | null
          invoice_status_id?: string
          invoiced_amount_incl_vat?: never
          is_documents_checked?: boolean
          is_physical_docs_received?: boolean
          load_order_id?: string
          price_per_ton_excl_vat?: number | null
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
          vat_amount?: never
          vat_rate_perc?: number
          weight_invoiced_ton?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "load_order_invoice_invoice_status_id_fkey"
            columns: ["invoice_status_id"]
            isOneToOne: false
            referencedRelation: "invoice_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_invoice_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: true
            referencedRelation: "load_order"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_invoice_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: true
            referencedRelation: "load_order_weight_variance_view"
            referencedColumns: ["load_order_id"]
          },
          {
            foreignKeyName: "load_order_invoice_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: true
            referencedRelation: "truck_current_load_view"
            referencedColumns: ["load_order_id"]
          },
          {
            foreignKeyName: "load_order_invoice_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      load_order_message: {
        Row: {
          acknowledged_by: string | null
          acknowledged_on: string | null
          created_by: string | null
          created_on: string
          id: string
          is_acknowledged: boolean
          load_order_id: string
          message_text: string
          sender_user_id: string
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_by?: string | null
          acknowledged_on?: string | null
          created_by?: string | null
          created_on?: string
          id?: string
          is_acknowledged?: boolean
          load_order_id: string
          message_text: string
          sender_user_id: string
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          acknowledged_by?: string | null
          acknowledged_on?: string | null
          created_by?: string | null
          created_on?: string
          id?: string
          is_acknowledged?: boolean
          load_order_id?: string
          message_text?: string
          sender_user_id?: string
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "load_order_message_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "trucking_hero_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_message_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: false
            referencedRelation: "load_order"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_message_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: false
            referencedRelation: "load_order_weight_variance_view"
            referencedColumns: ["load_order_id"]
          },
          {
            foreignKeyName: "load_order_message_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: false
            referencedRelation: "truck_current_load_view"
            referencedColumns: ["load_order_id"]
          },
          {
            foreignKeyName: "load_order_message_sender_user_id_fkey"
            columns: ["sender_user_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_message_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      load_order_status: {
        Row: {
          created_by: string | null
          created_on: string
          description: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          description?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          description?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      load_order_stop: {
        Row: {
          alternative_route_url: string | null
          completed_on: string | null
          created_by: string | null
          created_on: string
          id: string
          is_completed: boolean
          load_order_id: string
          location_id: string
          location_sequence_number: number
          odometer_km: number | null
          odometer_photo_url: string | null
          queue_order_number: number | null
          queue_updated_on: string | null
          scheduled_date: string | null
          scheduled_time: string | null
          stop_type_id: string
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          alternative_route_url?: string | null
          completed_on?: string | null
          created_by?: string | null
          created_on?: string
          id?: string
          is_completed?: boolean
          load_order_id: string
          location_id: string
          location_sequence_number: number
          odometer_km?: number | null
          odometer_photo_url?: string | null
          queue_order_number?: number | null
          queue_updated_on?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          stop_type_id: string
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          alternative_route_url?: string | null
          completed_on?: string | null
          created_by?: string | null
          created_on?: string
          id?: string
          is_completed?: boolean
          load_order_id?: string
          location_id?: string
          location_sequence_number?: number
          odometer_km?: number | null
          odometer_photo_url?: string | null
          queue_order_number?: number | null
          queue_updated_on?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          stop_type_id?: string
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "load_order_stop_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: false
            referencedRelation: "load_order"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_stop_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: false
            referencedRelation: "load_order_weight_variance_view"
            referencedColumns: ["load_order_id"]
          },
          {
            foreignKeyName: "load_order_stop_load_order_id_fkey"
            columns: ["load_order_id"]
            isOneToOne: false
            referencedRelation: "truck_current_load_view"
            referencedColumns: ["load_order_id"]
          },
          {
            foreignKeyName: "load_order_stop_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_stop_stop_type_id_fkey"
            columns: ["stop_type_id"]
            isOneToOne: false
            referencedRelation: "trip_stop_type"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_stop_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      load_rejection_reason: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          reason: string
          status: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          reason: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          reason?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "load_rejection_reason_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      location: {
        Row: {
          address_line_1: string | null
          address_line_2: string | null
          city: string
          coordinates: unknown
          created_by: string | null
          created_on: string
          has_weight_scale: boolean
          id: string
          location_country_id: string
          location_type_id: string
          name: string
          postal_code: string | null
          state_province: string | null
          status: Database["public"]["Enums"]["record_status_enum"]
          suburb: string | null
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          address_line_1?: string | null
          address_line_2?: string | null
          city: string
          coordinates: unknown
          created_by?: string | null
          created_on?: string
          has_weight_scale?: boolean
          id?: string
          location_country_id: string
          location_type_id: string
          name: string
          postal_code?: string | null
          state_province?: string | null
          status?: Database["public"]["Enums"]["record_status_enum"]
          suburb?: string | null
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          address_line_1?: string | null
          address_line_2?: string | null
          city?: string
          coordinates?: unknown
          created_by?: string | null
          created_on?: string
          has_weight_scale?: boolean
          id?: string
          location_country_id?: string
          location_type_id?: string
          name?: string
          postal_code?: string | null
          state_province?: string | null
          status?: Database["public"]["Enums"]["record_status_enum"]
          suburb?: string | null
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_location_country_id_fkey"
            columns: ["location_country_id"]
            isOneToOne: false
            referencedRelation: "country"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_location_type_id_fkey"
            columns: ["location_type_id"]
            isOneToOne: false
            referencedRelation: "location_type"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      location_fuel_price: {
        Row: {
          created_by: string | null
          created_on: string
          effective_end_date: string
          effective_start_date: string
          id: string
          location_id: string
          price_rand_litre: number
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          effective_end_date: string
          effective_start_date: string
          id?: string
          location_id: string
          price_rand_litre: number
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          effective_end_date?: string
          effective_start_date?: string
          id?: string
          location_id?: string
          price_rand_litre?: number
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_fuel_price_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location"
            referencedColumns: ["id"]
          },
        ]
      }
      location_lookup: {
        Row: {
          city: string
          created_by: string | null
          created_on: string
          id: string
          location_lookup_country_id: string
          state_province: string
          status: Database["public"]["Enums"]["record_status_enum"]
          suburb: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          city: string
          created_by?: string | null
          created_on?: string
          id?: string
          location_lookup_country_id: string
          state_province?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          suburb?: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          city?: string
          created_by?: string | null
          created_on?: string
          id?: string
          location_lookup_country_id?: string
          state_province?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          suburb?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_lookup_location_lookup_country_id_fkey"
            columns: ["location_lookup_country_id"]
            isOneToOne: false
            referencedRelation: "country"
            referencedColumns: ["id"]
          },
        ]
      }
      location_type: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      master_client: {
        Row: {
          created_by: string
          created_on: string
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by: string
          created_on?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string
          updated_on?: string
        }
        Update: {
          created_by?: string
          created_on?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string
          updated_on?: string
        }
        Relationships: []
      }
      parameter: {
        Row: {
          code: string
          created_by: string | null
          created_on: string
          default_value: string
          description: string | null
          id: string
          is_encrypted: boolean
          is_tenant_editable: boolean
          name: string
          parameter_category_id: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
          value_type: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_by?: string | null
          created_on?: string
          default_value?: string
          description?: string | null
          id?: string
          is_encrypted?: boolean
          is_tenant_editable?: boolean
          name: string
          parameter_category_id: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
          value_type?: string
        }
        Update: {
          code?: string
          created_by?: string | null
          created_on?: string
          default_value?: string
          description?: string | null
          id?: string
          is_encrypted?: boolean
          is_tenant_editable?: boolean
          name?: string
          parameter_category_id?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
          value_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "parameter_parameter_category_id_fkey"
            columns: ["parameter_category_id"]
            isOneToOne: false
            referencedRelation: "parameter_category"
            referencedColumns: ["id"]
          },
        ]
      }
      parameter_category: {
        Row: {
          code: string
          created_by: string | null
          created_on: string
          description: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_by?: string | null
          created_on?: string
          description?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          code?: string
          created_by?: string | null
          created_on?: string
          description?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      service_interval_category: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      time_zone: {
        Row: {
          code: string
          created_by: string
          created_on: string
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_by: string
          created_on?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string
          updated_on?: string
        }
        Update: {
          code?: string
          created_by?: string
          created_on?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string
          updated_on?: string
        }
        Relationships: []
      }
      trailer: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          last_service_odometer_km: number | null
          last_serviced_on: string | null
          license_expiry_on: string
          make: string | null
          name: string
          payload_m3: number | null
          payload_ton: number | null
          registration_number: string
          registration_photo_doc_url: string | null
          service_interval: number | null
          service_interval_category: string
          status: Database["public"]["Enums"]["record_status_enum"]
          trailer_photo_doc_url: string | null
          trucking_hero_client_id: string
          type: string | null
          updated_by: string | null
          updated_on: string
          vin_number: string | null
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          last_service_odometer_km?: number | null
          last_serviced_on?: string | null
          license_expiry_on: string
          make?: string | null
          name: string
          payload_m3?: number | null
          payload_ton?: number | null
          registration_number: string
          registration_photo_doc_url?: string | null
          service_interval?: number | null
          service_interval_category: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          trailer_photo_doc_url?: string | null
          trucking_hero_client_id: string
          type?: string | null
          updated_by?: string | null
          updated_on?: string
          vin_number?: string | null
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          last_service_odometer_km?: number | null
          last_serviced_on?: string | null
          license_expiry_on?: string
          make?: string | null
          name?: string
          payload_m3?: number | null
          payload_ton?: number | null
          registration_number?: string
          registration_photo_doc_url?: string | null
          service_interval?: number | null
          service_interval_category?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          trailer_photo_doc_url?: string | null
          trucking_hero_client_id?: string
          type?: string | null
          updated_by?: string | null
          updated_on?: string
          vin_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trailer_service_interval_category_fkey"
            columns: ["service_interval_category"]
            isOneToOne: false
            referencedRelation: "service_interval_category"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trailer_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_status: {
        Row: {
          created_by: string | null
          created_on: string
          description: string | null
          display_order: number
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          description?: string | null
          display_order?: number
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          description?: string | null
          display_order?: number
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      trip_stop_type: {
        Row: {
          code: string
          created_by: string | null
          created_on: string
          description: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["record_status_enum"]
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_by?: string | null
          created_on?: string
          description?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          code?: string
          created_by?: string | null
          created_on?: string
          description?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["record_status_enum"]
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: []
      }
      truck: {
        Row: {
          created_by: string | null
          created_on: string
          fuel_tank_capacity_litre: number
          has_cameras_onboard: boolean
          id: string
          last_service_odometer_km: number
          last_serviced_on: string
          license_expiry_on: string
          maintenance_plan_expiry_on: string | null
          make: string | null
          max_range_per_tank_km: number
          max_weight_ton: number
          model: string | null
          name: string
          next_service_km: number | null
          next_service_on: string | null
          payload_m3: number | null
          payload_ton: number | null
          registration_number: string
          registration_photo_doc_url: string | null
          service_interval_km: number
          service_interval_months: number | null
          status: Database["public"]["Enums"]["record_status_enum"]
          truck_photo_doc_url: string | null
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
          vin_number: string
          warranty_expiry_km: number | null
          warranty_expiry_on: string | null
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          fuel_tank_capacity_litre: number
          has_cameras_onboard?: boolean
          id?: string
          last_service_odometer_km: number
          last_serviced_on: string
          license_expiry_on: string
          maintenance_plan_expiry_on?: string | null
          make?: string | null
          max_range_per_tank_km: number
          max_weight_ton: number
          model?: string | null
          name: string
          next_service_km?: number | null
          next_service_on?: string | null
          payload_m3?: number | null
          payload_ton?: number | null
          registration_number: string
          registration_photo_doc_url?: string | null
          service_interval_km: number
          service_interval_months?: number | null
          status?: Database["public"]["Enums"]["record_status_enum"]
          truck_photo_doc_url?: string | null
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
          vin_number: string
          warranty_expiry_km?: number | null
          warranty_expiry_on?: string | null
        }
        Update: {
          created_by?: string | null
          created_on?: string
          fuel_tank_capacity_litre?: number
          has_cameras_onboard?: boolean
          id?: string
          last_service_odometer_km?: number
          last_serviced_on?: string
          license_expiry_on?: string
          maintenance_plan_expiry_on?: string | null
          make?: string | null
          max_range_per_tank_km?: number
          max_weight_ton?: number
          model?: string | null
          name?: string
          next_service_km?: number | null
          next_service_on?: string | null
          payload_m3?: number | null
          payload_ton?: number | null
          registration_number?: string
          registration_photo_doc_url?: string | null
          service_interval_km?: number
          service_interval_months?: number | null
          status?: Database["public"]["Enums"]["record_status_enum"]
          truck_photo_doc_url?: string | null
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
          vin_number?: string
          warranty_expiry_km?: number | null
          warranty_expiry_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "truck_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      truck_fire_extinguisher: {
        Row: {
          created_by: string | null
          created_on: string
          fire_extinguisher_id: string
          id: string
          truck_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          fire_extinguisher_id: string
          id?: string
          truck_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          fire_extinguisher_id?: string
          id?: string
          truck_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "truck_fire_extinguisher_fire_extinguisher_id_fkey"
            columns: ["fire_extinguisher_id"]
            isOneToOne: true
            referencedRelation: "fire_extinguisher"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "truck_fire_extinguisher_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "truck"
            referencedColumns: ["id"]
          },
        ]
      }
      truck_trailer: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          trailer_id: string
          truck_id: string
          updated_by: string | null
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          trailer_id: string
          truck_id: string
          updated_by?: string | null
          updated_on?: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          trailer_id?: string
          truck_id?: string
          updated_by?: string | null
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "truck_trailer_trailer_id_fkey"
            columns: ["trailer_id"]
            isOneToOne: true
            referencedRelation: "trailer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "truck_trailer_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "truck"
            referencedColumns: ["id"]
          },
        ]
      }
      trucking_hero_client: {
        Row: {
          administrative_ind: boolean
          client_type: Database["public"]["Enums"]["trucking_hero_client_type_enum"]
          created_by: string
          created_on: string
          fuel_order_usage: Database["public"]["Enums"]["feature_usage_enum"]
          id: string
          name: string
          status: Database["public"]["Enums"]["client_status_enum"]
          suffix: string
          time_zone_id: string | null
          updated_by: string
          updated_on: string
          use_invoice_module_ind: boolean
        }
        ComputedFields: never
        Insert: {
          administrative_ind?: boolean
          client_type?: Database["public"]["Enums"]["trucking_hero_client_type_enum"]
          created_by: string
          created_on?: string
          fuel_order_usage?: Database["public"]["Enums"]["feature_usage_enum"]
          id?: string
          name: string
          status?: Database["public"]["Enums"]["client_status_enum"]
          suffix: string
          time_zone_id?: string | null
          updated_by: string
          updated_on?: string
          use_invoice_module_ind?: boolean
        }
        Update: {
          administrative_ind?: boolean
          client_type?: Database["public"]["Enums"]["trucking_hero_client_type_enum"]
          created_by?: string
          created_on?: string
          fuel_order_usage?: Database["public"]["Enums"]["feature_usage_enum"]
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["client_status_enum"]
          suffix?: string
          time_zone_id?: string | null
          updated_by?: string
          updated_on?: string
          use_invoice_module_ind?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "trucking_hero_client_time_zone_id_fkey"
            columns: ["time_zone_id"]
            isOneToOne: false
            referencedRelation: "time_zone"
            referencedColumns: ["id"]
          },
        ]
      }
      trucking_hero_client_client: {
        Row: {
          created_by: string
          created_on: string
          id: string
          master_client_id: string
          master_client_permission: Database["public"]["Enums"]["trucking_hero_client_master_permission_enum"]
          status: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id: string
          updated_by: string
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          created_by: string
          created_on?: string
          id?: string
          master_client_id: string
          master_client_permission?: Database["public"]["Enums"]["trucking_hero_client_master_permission_enum"]
          status?: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id: string
          updated_by: string
          updated_on?: string
        }
        Update: {
          created_by?: string
          created_on?: string
          id?: string
          master_client_id?: string
          master_client_permission?: Database["public"]["Enums"]["trucking_hero_client_master_permission_enum"]
          status?: Database["public"]["Enums"]["record_status_enum"]
          trucking_hero_client_id?: string
          updated_by?: string
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "trucking_hero_client_client_master_client_id_fkey"
            columns: ["master_client_id"]
            isOneToOne: false
            referencedRelation: "master_client"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trucking_hero_client_client_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      trucking_hero_client_parameter: {
        Row: {
          created_by: string | null
          created_on: string
          id: string
          parameter_id: string
          trucking_hero_client_id: string
          updated_by: string | null
          updated_on: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_on?: string
          id?: string
          parameter_id: string
          trucking_hero_client_id: string
          updated_by?: string | null
          updated_on?: string
          value: string
        }
        Update: {
          created_by?: string | null
          created_on?: string
          id?: string
          parameter_id?: string
          trucking_hero_client_id?: string
          updated_by?: string | null
          updated_on?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "trucking_hero_client_parameter_parameter_id_fkey"
            columns: ["parameter_id"]
            isOneToOne: false
            referencedRelation: "parameter"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trucking_hero_client_parameter_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      trucking_hero_user: {
        Row: {
          created_by: string
          created_on: string
          drivers_license_expiry_date: string | null
          email: string | null
          first_name: string | null
          id: string
          last_name: string | null
          mobile_phone: string | null
          prdp_expiry_date: string | null
          prdp_license_photo_doc_url: string | null
          secondary_phone: string | null
          status: Database["public"]["Enums"]["user_status_enum"]
          trucking_hero_client_id: string
          updated_by: string
          updated_on: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_by: string
          created_on?: string
          drivers_license_expiry_date?: string | null
          email?: string | null
          first_name?: string | null
          id: string
          last_name?: string | null
          mobile_phone?: string | null
          prdp_expiry_date?: string | null
          prdp_license_photo_doc_url?: string | null
          secondary_phone?: string | null
          status?: Database["public"]["Enums"]["user_status_enum"]
          trucking_hero_client_id: string
          updated_by: string
          updated_on?: string
          username: string
        }
        Update: {
          created_by?: string
          created_on?: string
          drivers_license_expiry_date?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          mobile_phone?: string | null
          prdp_expiry_date?: string | null
          prdp_license_photo_doc_url?: string | null
          secondary_phone?: string | null
          status?: Database["public"]["Enums"]["user_status_enum"]
          trucking_hero_client_id?: string
          updated_by?: string
          updated_on?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "trucking_hero_user_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      trucking_hero_user_role: {
        Row: {
          app_role: Database["public"]["Enums"]["app_role_enum"]
          created_by: string
          created_on: string
          id: string
          trucking_hero_user_id: string
          updated_by: string
          updated_on: string
        }
        ComputedFields: never
        Insert: {
          app_role: Database["public"]["Enums"]["app_role_enum"]
          created_by: string
          created_on?: string
          id?: string
          trucking_hero_user_id: string
          updated_by: string
          updated_on?: string
        }
        Update: {
          app_role?: Database["public"]["Enums"]["app_role_enum"]
          created_by?: string
          created_on?: string
          id?: string
          trucking_hero_user_id?: string
          updated_by?: string
          updated_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "trucking_hero_user_role_trucking_hero_user_id_fkey"
            columns: ["trucking_hero_user_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_user"
            referencedColumns: ["id"]
          },
        ]
      }
      vat_rate: {
        Row: {
          country_id: string
          created_by: string | null
          created_on: string
          effective_end_date: string
          effective_start_date: string
          id: string
          updated_by: string | null
          updated_on: string
          vat_rate_perc: number
          vat_rate_type: Database["public"]["Enums"]["vat_rate_type_enum"]
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_by?: string | null
          created_on?: string
          effective_end_date: string
          effective_start_date: string
          id?: string
          updated_by?: string | null
          updated_on?: string
          vat_rate_perc: number
          vat_rate_type?: Database["public"]["Enums"]["vat_rate_type_enum"]
        }
        Update: {
          country_id?: string
          created_by?: string | null
          created_on?: string
          effective_end_date?: string
          effective_start_date?: string
          id?: string
          updated_by?: string | null
          updated_on?: string
          vat_rate_perc?: number
          vat_rate_type?: Database["public"]["Enums"]["vat_rate_type_enum"]
        }
        Relationships: [
          {
            foreignKeyName: "vat_rate_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "country"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      load_order_weight_variance_view: {
        Row: {
          commodity_id: string | null
          has_weight_variance_flag: boolean | null
          load_order_id: string | null
          load_order_number: number | null
          net_dropoff_weight_ton: number | null
          net_pickup_weight_ton: number | null
          tenant_variance_threshold_perc: number | null
          truck_id: string | null
          trucking_hero_client_id: string | null
          weight_variance_perc: number | null
          weight_variance_ton: number | null
        }
        ComputedFields: never
        Insert: {
          commodity_id?: string | null
          has_weight_variance_flag?: never
          load_order_id?: string | null
          load_order_number?: number | null
          net_dropoff_weight_ton?: number | null
          net_pickup_weight_ton?: number | null
          tenant_variance_threshold_perc?: never
          truck_id?: string | null
          trucking_hero_client_id?: string | null
          weight_variance_perc?: never
          weight_variance_ton?: never
        }
        Update: {
          commodity_id?: string | null
          has_weight_variance_flag?: never
          load_order_id?: string | null
          load_order_number?: number | null
          net_dropoff_weight_ton?: number | null
          net_pickup_weight_ton?: number | null
          tenant_variance_threshold_perc?: never
          truck_id?: string | null
          trucking_hero_client_id?: string | null
          weight_variance_perc?: never
          weight_variance_ton?: never
        }
        Relationships: [
          {
            foreignKeyName: "load_order_commodity_id_fkey"
            columns: ["commodity_id"]
            isOneToOne: false
            referencedRelation: "commodity"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "truck"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
      truck_current_load_view: {
        Row: {
          is_current_load: boolean | null
          load_order_id: string | null
          load_order_number: number | null
          truck_id: string | null
          trucking_hero_client_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "load_order_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "truck"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_order_trucking_hero_client_id_fkey"
            columns: ["trucking_hero_client_id"]
            isOneToOne: false
            referencedRelation: "trucking_hero_client"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      bulk_import_location_fuel_prices: {
        Args: { p_records: Json }
        Returns: Json
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      generate_trucking_hero_username_logic: {
        Args: {
          p_client_id: string
          p_first_name: string
          p_last_name: string
          p_user_id?: string
        }
        Returns: string
      }
      get_jwt_user_trucking_hero_client_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_next_expense_number: {
        Args: { p_trucking_hero_client_id: string }
        Returns: number
      }
      get_next_load_order_number: {
        Args: { p_trucking_hero_client_id: string }
        Returns: number
      }
      get_parameter_value: {
        Args: { p_parameter_code: string; p_trucking_hero_client_id: string }
        Returns: string
      }
      get_truck_prior_max_odometer: {
        Args: {
          p_exclude_expense_id?: string
          p_expense_date: string
          p_truck_id: string
        }
        Returns: number
      }
      get_trucking_hero_username: {
        Args: { p_user_id: string }
        Returns: string
      }
      has_any_role: { Args: { required_roles: string[] }; Returns: boolean }
      has_role: { Args: { required_role: string }; Returns: boolean }
      is_jwt_user_client_contractor: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_trucking_hero_client_administrative: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      recalculate_negotiated_fuel_expenses: {
        Args: { p_expense_ids: string[] }
        Returns: Json
      }
      reject_and_clone_load_order: {
        Args: {
          p_end_odometer_km: number
          p_end_odometer_photo_url: string
          p_rejected_load_order_id: string
          p_rejection_reason_id: string
          p_user_id: string
        }
        Returns: string
      }
      save_expense_transaction: { Args: { p_payload: Json }; Returns: Json }
      save_fuel_order: { Args: { p_payload: Json }; Returns: Json }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      soft_delete_expense: { Args: { p_expense_id: string }; Returns: boolean }
    }
    Enums: {
      app_role_enum:
        | "driver"
        | "admin"
        | "fin_admin"
        | "controller"
        | "manager"
        | "super_user"
        | "sys_admin"
      client_status_enum: "trial" | "active" | "inactive"
      expense_allocation_enum:
        | "Different Amount per Truck"
        | "Same Amount per Truck"
      expense_status_enum: "Open Order" | "Incomplete" | "Complete"
      feature_usage_enum: "Required" | "Optional" | "Disabled"
      payment_method_enum:
        | "Account"
        | "Fleet Card"
        | "Cash"
        | "EFT"
        | "Bank Card"
      record_status_enum: "inactive" | "active"
      trucking_hero_client_master_permission_enum: "none" | "basic"
      trucking_hero_client_type_enum: "Contractor" | "Master Client"
      user_status_enum: "inactive" | "active"
      vat_rate_type_enum: "standard" | "zero-rated" | "exempt"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role_enum: [
        "driver",
        "admin",
        "fin_admin",
        "controller",
        "manager",
        "super_user",
        "sys_admin",
      ],
      client_status_enum: ["trial", "active", "inactive"],
      expense_allocation_enum: [
        "Different Amount per Truck",
        "Same Amount per Truck",
      ],
      expense_status_enum: ["Open Order", "Incomplete", "Complete"],
      feature_usage_enum: ["Required", "Optional", "Disabled"],
      payment_method_enum: [
        "Account",
        "Fleet Card",
        "Cash",
        "EFT",
        "Bank Card",
      ],
      record_status_enum: ["inactive", "active"],
      trucking_hero_client_master_permission_enum: ["none", "basic"],
      trucking_hero_client_type_enum: ["Contractor", "Master Client"],
      user_status_enum: ["inactive", "active"],
      vat_rate_type_enum: ["standard", "zero-rated", "exempt"],
    },
  },
} as const
