-- ============================================================================
-- Migration: 20261208100000_driver_pwa_rls_and_rpcs.sql
-- Purpose:   Scoped Driver RLS Policies, Storage Policies, Atomic Audited
--            Driver Handover RPC, and Client-UUID Idempotent Expense RPC
--            for trucking-hero-driver-pwa.
-- Target:    trucking-hero-cntrl (Supabase PostgreSQL)
-- Note:      Staged in trucking-hero-driver-pwa/migration-context/sql/ for
--            review prior to applying in trucking-hero-cntrl/supabase/migrations/.
-- ============================================================================

-- ============================================================================
-- 1. Scoped Driver UPDATE Policy on public.load_order
--    Allows an authenticated 'driver' to update trip progression, weights, and
--    document URLs ONLY on non-deleted loads in their tenant where they are
--    currently the active primary driver (is_takeover_driver = false).
-- ============================================================================

DROP POLICY IF EXISTS "load_order_driver_assigned_update" ON public.load_order;
CREATE POLICY "load_order_driver_assigned_update" ON public.load_order
    FOR UPDATE TO authenticated
    USING (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND is_deleted = false
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.load_order_driver lod
            WHERE lod.load_order_id = load_order.id
              AND lod.trucking_hero_client_id = load_order.trucking_hero_client_id
              AND lod.driver_id = (SELECT auth.uid())
              AND lod.is_takeover_driver = false
        )
    )
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND is_deleted = false
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.load_order_driver lod
            WHERE lod.load_order_id = load_order.id
              AND lod.trucking_hero_client_id = load_order.trucking_hero_client_id
              AND lod.driver_id = (SELECT auth.uid())
              AND lod.is_takeover_driver = false
        )
    );

-- ============================================================================
-- 2. Scoped Driver INSERT & UPDATE Policies on Expense Tables
--    Required because public.save_expense_transaction executes as
--    SECURITY INVOKER:
--      - Drivers can INSERT new 'Incomplete' expenses attributed to auth.uid().
--      - Drivers can UPDATE pre-authorized 'Open Order' fuel orders (claiming
--        them into 'Incomplete' with driver_id = auth.uid()) and retry/update
--        their own 'Incomplete' expenses.
--      - Drivers can NEVER transition an expense to 'Complete' or soft-delete
--        an expense header.
-- ============================================================================

-- 2.1 public.expense_header
DROP POLICY IF EXISTS "expense_header_driver_insert" ON public.expense_header;
CREATE POLICY "expense_header_driver_insert" ON public.expense_header
    FOR INSERT TO authenticated
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND is_deleted = false
        AND status = 'Incomplete'::public.expense_status_enum
        AND driver_id = (SELECT auth.uid())
    );

DROP POLICY IF EXISTS "expense_header_driver_update" ON public.expense_header;
CREATE POLICY "expense_header_driver_update" ON public.expense_header
    FOR UPDATE TO authenticated
    USING (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND is_deleted = false
        AND (
            status = 'Open Order'::public.expense_status_enum
            OR (
                status = 'Incomplete'::public.expense_status_enum
                AND driver_id = (SELECT auth.uid())
            )
        )
    )
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND is_deleted = false
        AND status = 'Incomplete'::public.expense_status_enum
        AND driver_id = (SELECT auth.uid())
    );

-- 2.2 public.expense_detail
DROP POLICY IF EXISTS "expense_detail_driver_insert" ON public.expense_detail;
CREATE POLICY "expense_detail_driver_insert" ON public.expense_detail
    FOR INSERT TO authenticated
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND is_deleted = false
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    );

DROP POLICY IF EXISTS "expense_detail_driver_update" ON public.expense_detail;
CREATE POLICY "expense_detail_driver_update" ON public.expense_detail
    FOR UPDATE TO authenticated
    USING (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    );

-- 2.3 public.expense_fuel_detail
DROP POLICY IF EXISTS "expense_fuel_detail_driver_insert" ON public.expense_fuel_detail;
CREATE POLICY "expense_fuel_detail_driver_insert" ON public.expense_fuel_detail
    FOR INSERT TO authenticated
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_fuel_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    );

DROP POLICY IF EXISTS "expense_fuel_detail_driver_update" ON public.expense_fuel_detail;
CREATE POLICY "expense_fuel_detail_driver_update" ON public.expense_fuel_detail
    FOR UPDATE TO authenticated
    USING (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_fuel_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_fuel_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    );

-- ============================================================================
-- 3. Private Storage Policies for 'expense-documents' Bucket
--    Adds 'driver' role to INSERT and UPDATE (required for { upsert: true })
--    scoped to the caller's tenant folder prefix.
-- ============================================================================

DROP POLICY IF EXISTS "Expense Documents Storage Authenticated INSERT" ON storage.objects;
CREATE POLICY "Expense Documents Storage Authenticated INSERT" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'expense-documents'
        AND (storage.foldername(name))[1] = public.get_jwt_user_trucking_hero_client_id()::text
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['sys_admin'::text, 'fin_admin'::text, 'controller'::text, 'driver'::text])
    );

DROP POLICY IF EXISTS "Expense Documents Storage Authenticated UPDATE" ON storage.objects;
CREATE POLICY "Expense Documents Storage Authenticated UPDATE" ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        bucket_id = 'expense-documents'
        AND (storage.foldername(name))[1] = public.get_jwt_user_trucking_hero_client_id()::text
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['sys_admin'::text, 'fin_admin'::text, 'controller'::text, 'driver'::text])
    )
    WITH CHECK (
        bucket_id = 'expense-documents'
        AND (storage.foldername(name))[1] = public.get_jwt_user_trucking_hero_client_id()::text
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['sys_admin'::text, 'fin_admin'::text, 'controller'::text, 'driver'::text])
    );

-- ============================================================================
-- 4. Atomic Audited Driver Handover RPC (SECURITY DEFINER)
--    Promotes the assigned takeover driver (is_takeover_driver = true) to
--    primary (is_takeover_driver = false), removes the outgoing primary driver
--    row, and records a system load_order_message for full audit visibility.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handover_load_order_driver(p_load_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_caller_id UUID;
    v_client_id UUID;
    v_is_privileged BOOLEAN;
    v_load_exists BOOLEAN;
    v_primary_row RECORD;
    v_takeover_row RECORD;
    v_outgoing_name TEXT;
    v_incoming_name TEXT;
    v_message_id UUID;
    v_existing_message_id UUID;
BEGIN
    v_caller_id := auth.uid();
    v_client_id := public.get_jwt_user_trucking_hero_client_id();

    IF v_caller_id IS NULL
       OR v_client_id IS NULL
       OR v_client_id = '00000000-0000-0000-0000-000000000000'::uuid THEN
        RAISE EXCEPTION 'Unauthorized: missing user or tenant context.';
    END IF;

    IF NOT public.has_any_role(ARRAY['driver'::text, 'controller'::text, 'sys_admin'::text]) THEN
        RAISE EXCEPTION 'Forbidden: insufficient role to perform driver handover.';
    END IF;

    v_is_privileged := public.has_any_role(ARRAY['controller'::text, 'sys_admin'::text]);

    SELECT EXISTS (
        SELECT 1
        FROM public.load_order lo
        WHERE lo.id = p_load_order_id
          AND lo.trucking_hero_client_id = v_client_id
          AND lo.is_deleted = false
    ) INTO v_load_exists;

    IF NOT v_load_exists THEN
        RAISE EXCEPTION 'Load order not found or access denied.';
    END IF;

    -- Lock assigned driver rows for this load order to prevent concurrent swap races
    PERFORM 1
    FROM public.load_order_driver lod
    WHERE lod.load_order_id = p_load_order_id
      AND lod.trucking_hero_client_id = v_client_id
    FOR UPDATE;

    SELECT lod.id, lod.driver_id
    INTO v_primary_row
    FROM public.load_order_driver lod
    WHERE lod.load_order_id = p_load_order_id
      AND lod.trucking_hero_client_id = v_client_id
      AND lod.is_takeover_driver = false
    ORDER BY lod.created_on ASC
    LIMIT 1;

    SELECT lod.id, lod.driver_id
    INTO v_takeover_row
    FROM public.load_order_driver lod
    WHERE lod.load_order_id = p_load_order_id
      AND lod.trucking_hero_client_id = v_client_id
      AND lod.is_takeover_driver = true
    ORDER BY lod.created_on ASC
    LIMIT 1;

    -- Offline retry idempotency: if takeover slot is already promoted and caller already logged handover
    IF v_takeover_row.id IS NULL AND v_primary_row.id IS NOT NULL AND v_primary_row.driver_id <> v_caller_id THEN
        SELECT lom.id
        INTO v_existing_message_id
        FROM public.load_order_message lom
        WHERE lom.load_order_id = p_load_order_id
          AND lom.trucking_hero_client_id = v_client_id
          AND lom.sender_user_id = v_caller_id
          AND lom.message_text LIKE 'Driver handover: %'
        ORDER BY lom.created_on DESC
        LIMIT 1;

        IF v_existing_message_id IS NOT NULL THEN
            RETURN jsonb_build_object(
                'load_order_id', p_load_order_id,
                'previous_driver_id', v_caller_id,
                'new_primary_driver_id', v_primary_row.driver_id,
                'message_id', v_existing_message_id,
                'already_completed', true
            );
        END IF;
    END IF;

    IF v_primary_row.id IS NULL THEN
        RAISE EXCEPTION 'No active primary driver found on this load order.';
    END IF;

    IF NOT v_is_privileged AND v_primary_row.driver_id <> v_caller_id THEN
        RAISE EXCEPTION 'Forbidden: only the active primary driver can initiate handover.';
    END IF;

    IF v_takeover_row.id IS NULL THEN
        RAISE EXCEPTION 'No takeover driver is assigned to this load order.';
    END IF;

    SELECT COALESCE(NULLIF(TRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''), u.username)
    INTO v_outgoing_name
    FROM public.trucking_hero_user u
    WHERE u.id = v_primary_row.driver_id;

    SELECT COALESCE(NULLIF(TRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''), u.username)
    INTO v_incoming_name
    FROM public.trucking_hero_user u
    WHERE u.id = v_takeover_row.driver_id;

    DELETE FROM public.load_order_driver
    WHERE id = v_primary_row.id;

    UPDATE public.load_order_driver
    SET is_takeover_driver = false,
        updated_by = v_caller_id,
        updated_on = CURRENT_TIMESTAMP
    WHERE id = v_takeover_row.id;

    INSERT INTO public.load_order_message (
        trucking_hero_client_id,
        load_order_id,
        sender_user_id,
        message_text,
        is_acknowledged,
        created_by,
        updated_by
    ) VALUES (
        v_client_id,
        p_load_order_id,
        v_caller_id,
        FORMAT(
            'Driver handover: %s -> %s',
            COALESCE(v_outgoing_name, v_primary_row.driver_id::text),
            COALESCE(v_incoming_name, v_takeover_row.driver_id::text)
        ),
        false,
        v_caller_id,
        v_caller_id
    )
    RETURNING id INTO v_message_id;

    RETURN jsonb_build_object(
        'load_order_id', p_load_order_id,
        'previous_driver_id', v_primary_row.driver_id,
        'new_primary_driver_id', v_takeover_row.driver_id,
        'message_id', v_message_id,
        'already_completed', false
    );
END;
$$;

REVOKE ALL ON FUNCTION public.handover_load_order_driver(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.handover_load_order_driver(UUID) TO authenticated, service_role;

-- ============================================================================
-- 5. Client-UUID Idempotent public.save_expense_transaction(p_payload JSONB)
--    Enhancements over 20261205120000_create_fuel_orders_and_expenses.sql:
--      1. Supports client-generated UUIDs (p_payload->>'id' and details[].id)
--         on initial INSERT via ON CONFLICT (id) DO UPDATE so offline sync
--         retries never create duplicate expenses or require local PK swaps.
--      2. Enforces fuel_order_usage = 'Required' whenever NOT v_is_existing
--         (preventing bypass via client-supplied UUID).
--      3. Enforces pure-driver guardrails (driver_id = auth.uid(),
--         target_status = 'Incomplete', is_driver_expense = true, preservation
--         of dispatcher supplier_order_* fields on Open Order completion, and
--         expense_type_truck truck eligibility).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.save_expense_transaction(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_client_id UUID;
    v_client_type public.trucking_hero_client_type_enum;
    v_fuel_order_usage public.feature_usage_enum;
    v_is_pure_driver BOOLEAN;

    v_id UUID;
    v_is_existing BOOLEAN := FALSE;
    v_expense_type_id UUID;
    v_expense_date DATE;
    v_amount_incl_vat NUMERIC(16,2);
    v_vat_rate_perc NUMERIC(15,4);
    v_payment_method public.payment_method_enum;
    v_slip_doc_url TEXT;
    v_driver_id UUID;
    v_supplier_order_number VARCHAR(100);
    v_supplier_order_doc_url TEXT;
    v_is_docs_checked BOOLEAN;
    v_financial_reference_number VARCHAR(100);
    v_target_status public.expense_status_enum;
    v_actual_status public.expense_status_enum;

    v_fuel_payload JSONB;
    v_fuel_location_id UUID;
    v_fuel_litres NUMERIC(16,2);
    v_fuel_price NUMERIC(10,2);
    v_fuel_odo NUMERIC(16,2);
    v_fuel_odo_photo TEXT;
    v_fuel_pump_photo_1 TEXT;
    v_fuel_pump_photo_2 TEXT;

    v_type_record RECORD;
    v_scope_name VARCHAR(50);
    v_is_fuel BOOLEAN := FALSE;
    v_has_truck_restrictions BOOLEAN := FALSE;
    v_location_type_name VARCHAR(150);
    v_negotiated_rate NUMERIC(10,2);

    v_header_id UUID;
    v_expense_number BIGINT;
    v_has_linked_fuel_order BOOLEAN := FALSE;
    v_existing_header RECORD;

    v_details_json JSONB;
    v_detail_line JSONB;
    v_detail_id UUID;
    v_detail_truck_id UUID;
    v_detail_amount NUMERIC(16,2);
    v_detail_ids_processed UUID[] := ARRAY[]::UUID[];
    v_total_detail_amount NUMERIC(16,2) := 0.00;
    v_detail_count INT := 0;

    v_truck_rec RECORD;
    v_prior_max_odo NUMERIC(16,2);
    v_max_expected_odo NUMERIC(16,2);
BEGIN
    v_client_id := public.get_jwt_user_trucking_hero_client_id();
    IF v_client_id IS NULL OR v_client_id = '00000000-0000-0000-0000-000000000000'::uuid THEN
        RAISE EXCEPTION 'Unauthorized: user client ID not found in token.';
    END IF;

    SELECT client_type, fuel_order_usage
    INTO v_client_type, v_fuel_order_usage
    FROM public.trucking_hero_client
    WHERE id = v_client_id;

    IF v_client_type IS DISTINCT FROM 'Contractor'::public.trucking_hero_client_type_enum THEN
        RAISE EXCEPTION 'Expenses can only be recorded for Contractor clients.';
    END IF;

    v_is_pure_driver := public.has_any_role(ARRAY['driver'::text])
        AND NOT public.has_any_role(ARRAY['sys_admin'::text, 'fin_admin'::text, 'controller'::text]);

    -- Parse main payload
    v_id := (p_payload->>'id')::UUID;
    v_expense_type_id := (p_payload->>'expense_type_id')::UUID;
    v_expense_date := COALESCE((p_payload->>'expense_date')::DATE, CURRENT_DATE);
    v_amount_incl_vat := COALESCE((p_payload->>'amount_incl_vat')::NUMERIC(16,2), 0.00);
    v_vat_rate_perc := COALESCE((p_payload->>'vat_rate_perc')::NUMERIC(15,4), 0.0000);
    v_payment_method := COALESCE((p_payload->>'payment_method')::public.payment_method_enum, 'Account'::public.payment_method_enum);
    v_slip_doc_url := NULLIF(TRIM(p_payload->>'slip_doc_url'), '');
    v_driver_id := (p_payload->>'driver_id')::UUID;
    v_supplier_order_number := NULLIF(TRIM(p_payload->>'supplier_order_number'), '');
    v_supplier_order_doc_url := NULLIF(TRIM(p_payload->>'supplier_order_doc_url'), '');
    v_is_docs_checked := COALESCE((p_payload->>'is_docs_checked')::BOOLEAN, false);
    v_financial_reference_number := NULLIF(TRIM(p_payload->>'financial_reference_number'), '');
    v_target_status := COALESCE((p_payload->>'target_status')::public.expense_status_enum, 'Incomplete'::public.expense_status_enum);

    IF v_expense_type_id IS NULL THEN
        RAISE EXCEPTION 'Expense type is required.';
    END IF;

    -- Look up expense type and its scope
    SELECT et.*, es.name AS scope_name
    INTO v_type_record
    FROM public.expense_type et
    JOIN public.expense_scope es ON es.id = et.expense_scope_id
    WHERE et.id = v_expense_type_id
      AND et.trucking_hero_client_id = v_client_id
      AND et.status = 'active';

    IF v_type_record.id IS NULL THEN
        RAISE EXCEPTION 'Invalid or inactive expense type.';
    END IF;

    v_scope_name := v_type_record.scope_name;
    v_is_fuel := (v_type_record.system_code = 'FUEL');

    IF v_is_pure_driver AND NOT v_type_record.is_driver_expense THEN
        RAISE EXCEPTION 'Expense type is not enabled for driver submission.';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.expense_type_truck ett
        WHERE ett.expense_type_id = v_expense_type_id
    ) INTO v_has_truck_restrictions;

    -- Distinguish existing tenant record vs new client-generated UUID
    IF v_id IS NOT NULL THEN
        SELECT eh.*, et.system_code, es.name AS scope_name
        INTO v_existing_header
        FROM public.expense_header eh
        JOIN public.expense_type et ON et.id = eh.expense_type_id
        JOIN public.expense_scope es ON es.id = et.expense_scope_id
        WHERE eh.id = v_id
          AND eh.trucking_hero_client_id = v_client_id;

        IF v_existing_header.id IS NOT NULL THEN
            IF v_existing_header.is_deleted THEN
                RAISE EXCEPTION 'Expense record has been deleted.';
            END IF;

            v_is_existing := TRUE;

            IF v_existing_header.status = 'Open Order'::public.expense_status_enum THEN
                v_has_linked_fuel_order := true;
            ELSE
                v_has_linked_fuel_order := v_existing_header.has_linked_fuel_order;
            END IF;

            -- If existing record was FUEL, do not allow changing type to non-fuel
            IF v_existing_header.system_code = 'FUEL' AND NOT v_is_fuel THEN
                RAISE EXCEPTION 'Cannot change expense type of a fuel record.';
            END IF;

            -- If changing expense type on existing non-fuel, only allowed if both are Single Truck
            IF v_existing_header.expense_type_id <> v_expense_type_id THEN
                IF v_existing_header.scope_name <> 'Single Truck' OR v_scope_name <> 'Single Truck' THEN
                    RAISE EXCEPTION 'Cannot change expense type between non-Single Truck scopes.';
                END IF;
            END IF;
        END IF;
    END IF;

    -- Enforce pure-driver security invariants
    IF v_is_pure_driver THEN
        v_driver_id := auth.uid();
        v_target_status := 'Incomplete'::public.expense_status_enum;

        IF v_is_existing THEN
            IF v_existing_header.status = 'Complete'::public.expense_status_enum THEN
                RAISE EXCEPTION 'Completed expenses cannot be modified by drivers.';
            END IF;
            IF v_existing_header.status = 'Incomplete'::public.expense_status_enum
               AND v_existing_header.driver_id IS DISTINCT FROM auth.uid() THEN
                RAISE EXCEPTION 'Forbidden: drivers can only modify their own incomplete expenses.';
            END IF;

            v_is_docs_checked := v_existing_header.is_docs_checked;
            v_financial_reference_number := v_existing_header.financial_reference_number;
            v_supplier_order_number := COALESCE(v_supplier_order_number, v_existing_header.supplier_order_number);
            v_supplier_order_doc_url := COALESCE(v_supplier_order_doc_url, v_existing_header.supplier_order_doc_url);
        ELSE
            v_is_docs_checked := false;
            v_financial_reference_number := NULL;
        END IF;
    END IF;

    -- Enforce fuel_order_usage = 'Required' whenever creating a new fuel record (even with client-generated UUID)
    IF NOT v_is_existing AND v_is_fuel AND v_fuel_order_usage = 'Required'::public.feature_usage_enum THEN
        RAISE EXCEPTION 'Fuel order is required before capturing fuel expense.';
    END IF;

    -- Parse fuel details if fuel expense
    IF v_is_fuel THEN
        v_fuel_payload := p_payload->'fuel';
        IF v_fuel_payload IS NULL OR jsonb_typeof(v_fuel_payload) <> 'object' THEN
            RAISE EXCEPTION 'Fuel details are mandatory for fuel expense.';
        END IF;

        v_fuel_location_id := (v_fuel_payload->>'location_id')::UUID;
        v_fuel_litres := (v_fuel_payload->>'litres_pumped')::NUMERIC(16,2);
        v_fuel_price := (v_fuel_payload->>'price_per_litre')::NUMERIC(10,2);
        v_fuel_odo := (v_fuel_payload->>'odometer_km')::NUMERIC(16,2);
        v_fuel_odo_photo := NULLIF(TRIM(v_fuel_payload->>'odometer_photo_url'), '');
        v_fuel_pump_photo_1 := NULLIF(TRIM(v_fuel_payload->>'pump_photo_1_url'), '');
        v_fuel_pump_photo_2 := NULLIF(TRIM(v_fuel_payload->>'pump_photo_2_url'), '');

        IF v_fuel_location_id IS NULL THEN
            RAISE EXCEPTION 'Fuel location is required.';
        END IF;

        -- Validate location and type
        SELECT lt.name INTO v_location_type_name
        FROM public.location l
        JOIN public.location_type lt ON lt.id = l.location_type_id
        WHERE l.id = v_fuel_location_id
          AND l.trucking_hero_client_id = v_client_id
          AND l.status = 'active';

        IF v_location_type_name IS NULL OR v_location_type_name NOT IN ('Fuel - Commercial', 'Fuel - Negotiated') THEN
            RAISE EXCEPTION 'Invalid fuel location.';
        END IF;

        -- If Negotiated location, lookup locked fuel price
        IF v_location_type_name = 'Fuel - Negotiated' THEN
            SELECT lfp.price_rand_litre INTO v_negotiated_rate
            FROM public.location_fuel_price lfp
            WHERE lfp.location_id = v_fuel_location_id
              AND lfp.effective_start_date <= v_expense_date
              AND lfp.effective_end_date >= v_expense_date
            LIMIT 1;

            IF v_negotiated_rate IS NOT NULL AND v_negotiated_rate > 0 THEN
                v_fuel_price := v_negotiated_rate;
                IF v_fuel_litres IS NOT NULL AND v_fuel_litres > 0 THEN
                    v_amount_incl_vat := ROUND(v_fuel_litres * v_fuel_price, 2);
                END IF;
            ELSE
                v_fuel_price := 0.00;
                v_amount_incl_vat := 0.00;
            END IF;
        ELSE
            -- Commercial
            IF v_fuel_litres IS NOT NULL AND v_fuel_litres > 0 AND v_amount_incl_vat > 0 THEN
                v_fuel_price := ROUND(v_amount_incl_vat / v_fuel_litres, 2);
            END IF;
        END IF;
    END IF;

    -- Validate details array
    v_details_json := p_payload->'details';
    IF v_details_json IS NULL OR jsonb_array_length(v_details_json) = 0 THEN
        RAISE EXCEPTION 'At least one truck detail line is required.';
    END IF;

    IF v_scope_name = 'Single Truck' AND jsonb_array_length(v_details_json) <> 1 THEN
        RAISE EXCEPTION 'Single Truck expense type requires exactly one truck detail line.';
    END IF;

    -- Validate each detail line and truck bounds
    FOR v_detail_line IN SELECT * FROM jsonb_array_elements(v_details_json)
    LOOP
        v_detail_truck_id := (v_detail_line->>'truck_id')::UUID;
        v_detail_amount := COALESCE((v_detail_line->>'amount_incl_vat')::NUMERIC(16,2), 0.00);

        IF v_detail_truck_id IS NULL THEN
            RAISE EXCEPTION 'Truck ID is required on each detail line.';
        END IF;

        SELECT id, fuel_tank_capacity_litre, max_range_per_tank_km
        INTO v_truck_rec
        FROM public.truck
        WHERE id = v_detail_truck_id
          AND trucking_hero_client_id = v_client_id
          AND status = 'active';

        IF v_truck_rec.id IS NULL THEN
            RAISE EXCEPTION 'Invalid or inactive truck in expense details.';
        END IF;

        IF NOT v_is_fuel AND v_has_truck_restrictions THEN
            IF NOT EXISTS (
                SELECT 1
                FROM public.expense_type_truck ett
                WHERE ett.expense_type_id = v_expense_type_id
                  AND ett.truck_id = v_detail_truck_id
            ) THEN
                RAISE EXCEPTION 'Selected expense type is not permitted for the specified truck.';
            END IF;
        END IF;

        IF v_is_fuel THEN
            -- Check fuel tank capacity
            IF v_fuel_litres IS NOT NULL AND v_fuel_litres > 0 AND v_truck_rec.fuel_tank_capacity_litre IS NOT NULL AND v_truck_rec.fuel_tank_capacity_litre > 0 THEN
                IF v_fuel_litres > v_truck_rec.fuel_tank_capacity_litre THEN
                    RAISE EXCEPTION 'Litres pumped (%) exceeds truck tank capacity (%).', v_fuel_litres, v_truck_rec.fuel_tank_capacity_litre;
                END IF;
            END IF;

            -- Check odometer plausibility
            IF v_fuel_odo IS NOT NULL AND v_fuel_odo > 0 THEN
                v_prior_max_odo := public.get_truck_prior_max_odometer(v_detail_truck_id, v_expense_date, v_id);
                IF v_prior_max_odo IS NOT NULL AND v_truck_rec.max_range_per_tank_km IS NOT NULL AND v_truck_rec.max_range_per_tank_km > 0 THEN
                    v_max_expected_odo := v_prior_max_odo + v_truck_rec.max_range_per_tank_km;
                    IF v_fuel_odo > v_max_expected_odo THEN
                        RAISE EXCEPTION 'Odometer reading (%) exceeds maximum expected range (%) based on prior odometer (%).', v_fuel_odo, v_max_expected_odo, v_prior_max_odo;
                    END IF;
                END IF;
            END IF;

            -- Single truck fuel detail amount matches total amount
            v_detail_amount := v_amount_incl_vat;
        END IF;

        v_total_detail_amount := v_total_detail_amount + v_detail_amount;
        v_detail_count := v_detail_count + 1;
    END LOOP;

    -- Validate total detail amount matches header amount
    IF ABS(v_total_detail_amount - v_amount_incl_vat) > 0.01 THEN
        RAISE EXCEPTION 'Sum of detail amounts (%) does not equal header amount (%).', v_total_detail_amount, v_amount_incl_vat;
    END IF;

    -- Max expense amount check
    IF v_type_record.max_expense_amount IS NOT NULL AND v_type_record.max_expense_amount > 0 THEN
        IF v_amount_incl_vat > v_type_record.max_expense_amount THEN
            RAISE EXCEPTION 'Expense amount (R%) exceeds maximum allowed amount (R%).', v_amount_incl_vat, v_type_record.max_expense_amount;
        END IF;
    END IF;

    -- Evaluate completion criteria
    v_actual_status := v_target_status;
    IF v_target_status = 'Complete'::public.expense_status_enum THEN
        IF v_amount_incl_vat <= 0 THEN
            RAISE EXCEPTION 'Expense amount must be greater than zero to complete.';
        END IF;
        IF v_slip_doc_url IS NULL OR v_slip_doc_url = '' THEN
            RAISE EXCEPTION 'Slip document is required to complete expense.';
        END IF;
        IF v_financial_reference_number IS NULL OR v_financial_reference_number = '' THEN
            RAISE EXCEPTION 'Financial reference number is required to complete expense.';
        END IF;

        IF v_is_fuel THEN
            IF v_fuel_litres IS NULL OR v_fuel_litres <= 0 THEN
                RAISE EXCEPTION 'Litres pumped is required to complete fuel expense.';
            END IF;
            IF v_fuel_price IS NULL OR v_fuel_price <= 0 THEN
                RAISE EXCEPTION 'Price per litre is required to complete fuel expense.';
            END IF;
            IF v_fuel_odo IS NULL OR v_fuel_odo <= 0 THEN
                RAISE EXCEPTION 'Odometer reading is required to complete fuel expense.';
            END IF;
            IF v_fuel_odo_photo IS NULL OR v_fuel_odo_photo = '' THEN
                RAISE EXCEPTION 'Odometer photo is required to complete fuel expense.';
            END IF;
            IF v_fuel_pump_photo_1 IS NULL OR v_fuel_pump_photo_1 = '' THEN
                RAISE EXCEPTION 'Pump photo 1 is required to complete fuel expense.';
            END IF;
        END IF;
    END IF;

    -- Upsert Header (avoids advisory lock on known existing rows; atomic ON CONFLICT on client-UUID inserts)
    IF v_is_existing THEN
        UPDATE public.expense_header
        SET expense_type_id = v_expense_type_id,
            expense_date = v_expense_date,
            status = v_actual_status,
            amount_incl_vat = v_amount_incl_vat,
            vat_rate_perc = v_vat_rate_perc,
            payment_method = v_payment_method,
            slip_doc_url = v_slip_doc_url,
            driver_id = v_driver_id,
            supplier_order_number = v_supplier_order_number,
            supplier_order_doc_url = v_supplier_order_doc_url,
            is_docs_checked = v_is_docs_checked,
            financial_reference_number = v_financial_reference_number,
            has_linked_fuel_order = v_has_linked_fuel_order,
            updated_by = auth.uid(),
            updated_on = CURRENT_TIMESTAMP
        WHERE id = v_id
          AND trucking_hero_client_id = v_client_id
          AND is_deleted = false
        RETURNING id, expense_number INTO v_header_id, v_expense_number;
    ELSE
        INSERT INTO public.expense_header (
            id,
            trucking_hero_client_id,
            expense_type_id,
            expense_date,
            status,
            amount_incl_vat,
            vat_rate_perc,
            payment_method,
            slip_doc_url,
            driver_id,
            supplier_order_number,
            supplier_order_doc_url,
            is_docs_checked,
            financial_reference_number,
            has_linked_fuel_order,
            created_by,
            updated_by
        ) VALUES (
            COALESCE(v_id, gen_random_uuid()),
            v_client_id,
            v_expense_type_id,
            v_expense_date,
            v_actual_status,
            v_amount_incl_vat,
            v_vat_rate_perc,
            v_payment_method,
            v_slip_doc_url,
            v_driver_id,
            v_supplier_order_number,
            v_supplier_order_doc_url,
            v_is_docs_checked,
            v_financial_reference_number,
            false,
            auth.uid(),
            auth.uid()
        )
        ON CONFLICT (id) DO UPDATE
        SET expense_type_id = EXCLUDED.expense_type_id,
            expense_date = EXCLUDED.expense_date,
            status = EXCLUDED.status,
            amount_incl_vat = EXCLUDED.amount_incl_vat,
            vat_rate_perc = EXCLUDED.vat_rate_perc,
            payment_method = EXCLUDED.payment_method,
            slip_doc_url = EXCLUDED.slip_doc_url,
            driver_id = EXCLUDED.driver_id,
            supplier_order_number = EXCLUDED.supplier_order_number,
            supplier_order_doc_url = EXCLUDED.supplier_order_doc_url,
            is_docs_checked = EXCLUDED.is_docs_checked,
            financial_reference_number = EXCLUDED.financial_reference_number,
            updated_by = auth.uid(),
            updated_on = CURRENT_TIMESTAMP
        WHERE public.expense_header.trucking_hero_client_id = v_client_id
          AND public.expense_header.is_deleted = false
        RETURNING id, expense_number INTO v_header_id, v_expense_number;
    END IF;

    IF v_header_id IS NULL THEN
        RAISE EXCEPTION 'Expense record conflict or access denied.';
    END IF;

    -- Upsert / Delete Fuel Detail
    IF v_is_fuel THEN
        INSERT INTO public.expense_fuel_detail (
            expense_header_id,
            trucking_hero_client_id,
            location_id,
            litres_pumped,
            price_per_litre,
            odometer_km,
            odometer_photo_url,
            pump_photo_1_url,
            pump_photo_2_url,
            created_by,
            updated_by
        ) VALUES (
            v_header_id,
            v_client_id,
            v_fuel_location_id,
            v_fuel_litres,
            v_fuel_price,
            v_fuel_odo,
            v_fuel_odo_photo,
            v_fuel_pump_photo_1,
            v_fuel_pump_photo_2,
            auth.uid(),
            auth.uid()
        )
        ON CONFLICT (expense_header_id) DO UPDATE
        SET location_id = EXCLUDED.location_id,
            litres_pumped = EXCLUDED.litres_pumped,
            price_per_litre = EXCLUDED.price_per_litre,
            odometer_km = EXCLUDED.odometer_km,
            odometer_photo_url = EXCLUDED.odometer_photo_url,
            pump_photo_1_url = EXCLUDED.pump_photo_1_url,
            pump_photo_2_url = EXCLUDED.pump_photo_2_url,
            updated_by = auth.uid(),
            updated_on = CURRENT_TIMESTAMP;
    ELSE
        DELETE FROM public.expense_fuel_detail WHERE expense_header_id = v_header_id;
    END IF;

    -- Upsert Detail Lines (supports client-generated detail.id on initial insert + retry)
    FOR v_detail_line IN SELECT * FROM jsonb_array_elements(v_details_json)
    LOOP
        v_detail_id := (v_detail_line->>'id')::UUID;
        v_detail_truck_id := (v_detail_line->>'truck_id')::UUID;
        v_detail_amount := CASE
            WHEN v_is_fuel THEN v_amount_incl_vat
            ELSE COALESCE((v_detail_line->>'amount_incl_vat')::NUMERIC(16,2), 0.00)
        END;

        IF v_detail_id IS NOT NULL THEN
            INSERT INTO public.expense_detail (
                id,
                trucking_hero_client_id,
                expense_header_id,
                truck_id,
                amount_incl_vat,
                vat_rate_perc,
                is_deleted,
                created_by,
                updated_by
            ) VALUES (
                v_detail_id,
                v_client_id,
                v_header_id,
                v_detail_truck_id,
                v_detail_amount,
                v_vat_rate_perc,
                false,
                auth.uid(),
                auth.uid()
            )
            ON CONFLICT (id) DO UPDATE
            SET truck_id = EXCLUDED.truck_id,
                amount_incl_vat = EXCLUDED.amount_incl_vat,
                vat_rate_perc = EXCLUDED.vat_rate_perc,
                is_deleted = false,
                updated_by = auth.uid(),
                updated_on = CURRENT_TIMESTAMP
            WHERE public.expense_detail.expense_header_id = v_header_id
              AND public.expense_detail.trucking_hero_client_id = v_client_id
            RETURNING id INTO v_detail_id;

            IF v_detail_id IS NULL THEN
                RAISE EXCEPTION 'Expense detail ID belongs to another expense or tenant.';
            END IF;

            v_detail_ids_processed := array_append(v_detail_ids_processed, v_detail_id);
        ELSE
            INSERT INTO public.expense_detail (
                trucking_hero_client_id,
                expense_header_id,
                truck_id,
                amount_incl_vat,
                vat_rate_perc,
                created_by,
                updated_by
            ) VALUES (
                v_client_id,
                v_header_id,
                v_detail_truck_id,
                v_detail_amount,
                v_vat_rate_perc,
                auth.uid(),
                auth.uid()
            ) RETURNING id INTO v_detail_id;

            v_detail_ids_processed := array_append(v_detail_ids_processed, v_detail_id);
        END IF;
    END LOOP;

    -- Soft delete any detail lines removed from payload
    UPDATE public.expense_detail
    SET is_deleted = true,
        updated_by = auth.uid(),
        updated_on = CURRENT_TIMESTAMP
    WHERE expense_header_id = v_header_id
      AND id <> ALL(v_detail_ids_processed)
      AND is_deleted = false;

    RETURN jsonb_build_object(
        'id', v_header_id,
        'expense_number', v_expense_number,
        'status', v_actual_status
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_expense_transaction(JSONB) TO authenticated, service_role;
