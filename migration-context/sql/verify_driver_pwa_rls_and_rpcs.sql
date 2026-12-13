-- ============================================================================
-- Verification Script: verify_driver_pwa_rls_and_rpcs.sql
-- Purpose:   Rollback-wrapped (BEGIN ... ROLLBACK;) integration smoke test for
--            20261208100000_driver_pwa_rls_and_rpcs.sql.
-- Safety:    Every INSERT/UPDATE runs inside a single transaction that always
--            rolls back at the end—zero test fixtures persist in the database.
-- Usage:     Run via Supabase SQL Editor or `psql -v ON_ERROR_STOP=1 -f ...`
--            after applying 20261208100000_driver_pwa_rls_and_rpcs.sql.
-- ============================================================================
-- SHOW client_min_messages;

BEGIN;
DO $$
DECLARE
    v_country_id UUID;
    v_client_id UUID := '0193a000-0000-7000-8000-000000000001';
    v_driver_a_id UUID := '0193a000-0000-7000-8000-0000000000a1';
    v_driver_b_id UUID := '0193a000-0000-7000-8000-0000000000b2';
    v_truck_1_id UUID := '0193a000-0000-7000-8000-000000000101';
    v_truck_2_id UUID := '0193a000-0000-7000-8000-000000000102';
    v_fuel_loc_id UUID := '0193a000-0000-7000-8000-000000000201';
    v_pickup_loc_id UUID := '0193a000-0000-7000-8000-000000000202';
    v_master_client_id UUID := '0193a000-0000-7000-8000-000000000301';
    v_commodity_id UUID := '0193a000-0000-7000-8000-000000000401';
    v_load_order_id UUID := '0193a000-0000-7000-8000-000000000501';
    v_open_fuel_order_id UUID := '0193a000-0000-7000-8000-000000000601';
    v_open_fuel_detail_id UUID := '0193a000-0000-7000-8000-000000000602';
    v_toll_type_id UUID := '0193a000-0000-7000-8000-000000000701';
    v_client_expense_id UUID := '0193a000-0000-7000-8000-000000000801';
    v_client_detail_id UUID := '0193a000-0000-7000-8000-000000000802';

    v_fuel_type_id UUID;
    v_single_truck_scope_id UUID;
    v_fuel_commercial_loc_type_id UUID;
    v_pickup_loc_type_id UUID;
    v_accepted_status_id UUID;
    v_trip_not_started_id UUID;
    v_driving_status_id UUID;
    v_pickup_stop_type_id UUID;

    v_rows INT;
    v_res_1 JSONB;
    v_res_2 JSONB;
    v_handover_1 JSONB;
    v_handover_2 JSONB;
    v_msg_count INT;
    v_blocked BOOLEAN;
BEGIN
    -- ========================================================================
    -- Setup Fixtures (as postgres / superuser inside rollback block)
    -- ========================================================================
    SELECT id INTO v_country_id FROM public.country WHERE iso2_code = 'ZA' LIMIT 1;
    SELECT id INTO v_single_truck_scope_id FROM public.expense_scope WHERE name = 'Single Truck' LIMIT 1;
    SELECT id INTO v_fuel_commercial_loc_type_id FROM public.location_type WHERE name = 'Fuel - Commercial' LIMIT 1;
    SELECT id INTO v_pickup_loc_type_id FROM public.location_type WHERE name = 'Pick Up / Drop Off' LIMIT 1;
    SELECT id INTO v_accepted_status_id FROM public.load_order_status WHERE name = 'Accepted' LIMIT 1;
    SELECT id INTO v_trip_not_started_id FROM public.trip_status WHERE name = 'Trip not started' LIMIT 1;
    SELECT id INTO v_driving_status_id FROM public.trip_status WHERE name = 'Driving' LIMIT 1;
    SELECT id INTO v_pickup_stop_type_id FROM public.trip_stop_type WHERE code = 'PICKUP' LIMIT 1;

    INSERT INTO public.trucking_hero_client (
        id, name, suffix, client_type, status, fuel_order_usage
    ) VALUES (
        v_client_id, 'PWA RLS Verify Contractor', 'PWRL', 'Contractor', 'active', 'Required'
    );

    SELECT id INTO v_fuel_type_id
    FROM public.expense_type
    WHERE trucking_hero_client_id = v_client_id AND system_code = 'FUEL';

    INSERT INTO auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    VALUES
        (v_driver_a_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'driver.a.rls@example.test', '{}'::jsonb, '{}'::jsonb, now(), now()),
        (v_driver_b_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'driver.b.rls@example.test', '{}'::jsonb, '{}'::jsonb, now(), now());

    INSERT INTO public.trucking_hero_user (
        id, trucking_hero_client_id, username, first_name, last_name, email, status, created_by, updated_by
    ) VALUES
        (v_driver_a_id, v_client_id, 'DRVA1PWARLS', 'Abel', 'Mokoena', 'driver.a.rls@example.test', 'active', v_driver_a_id, v_driver_a_id),
        (v_driver_b_id, v_client_id, 'DRVB1PWARLS', 'Bongani', 'Nkosi', 'driver.b.rls@example.test', 'active', v_driver_b_id, v_driver_b_id);

    INSERT INTO public.trucking_hero_user_role (trucking_hero_user_id, app_role, created_by, updated_by)
    VALUES
        (v_driver_a_id, 'driver', v_driver_a_id, v_driver_a_id),
        (v_driver_b_id, 'driver', v_driver_b_id, v_driver_b_id);

    INSERT INTO public.truck (id, trucking_hero_client_id, name, registration_number, fuel_tank_capacity_litre,
                              max_range_per_tank_km, status, vin_number, license_expiry_on, service_interval_km,
                              last_serviced_on, last_service_odometer_km, max_weight_ton )
    VALUES
        (v_truck_1_id, v_client_id, 'Truck 101', 'PWA101GP', 600, 1800, 'active', '123', current_date, 10000, current_date, 100, 35),
        (v_truck_2_id, v_client_id, 'Truck 102', 'PWA102GP', 600, 1800, 'active', '567', current_date, 15000, current_date, 200, 36);

    INSERT INTO public.location (id, trucking_hero_client_id, location_type_id, name, status,
                                 coordinates, city, location_country_id )
    VALUES
        (v_fuel_loc_id, v_client_id, v_fuel_commercial_loc_type_id, 'N4 Petroport', 'active', POINT (18.562022012936065 -33.65450782327081), 'Cape Town', '6c5b7548-884c-4924-9105-f053f87831da'),
        (v_pickup_loc_id, v_client_id, v_pickup_loc_type_id, 'Optimum Colliery', 'active', POINT (18.562022012936065 -33.65450782327081), 'Cape Town', '6c5b7548-884c-4924-9105-f053f87831da');

    INSERT INTO public.master_client (id, name, status)
    VALUES (v_master_client_id, 'Verify Master Client', 'active');

    INSERT INTO public.commodity (id, trucking_hero_client_id, name, is_weighted_commodity, status)
    VALUES (v_commodity_id, v_client_id, 'Coal Peas', true, 'active');

    -- Ad-hoc driver expense type restricted to Truck 101 only
    INSERT INTO public.expense_type (
        id, trucking_hero_client_id, name, expense_scope_id, is_driver_expense, max_expense_amount, status, vat_rate_type
    ) VALUES (
        v_toll_type_id, v_client_id, 'Toll Gate', v_single_truck_scope_id, true, 500.00, 'active', 'standard'
    );

    INSERT INTO public.expense_type_truck (expense_type_id, truck_id)
    VALUES (v_toll_type_id, v_truck_1_id);

    -- Load Order with Driver A (primary) and Driver B (takeover)
    INSERT INTO public.load_order (
        id, trucking_hero_client_id, load_order_number, master_client_id, commodity_id,
        truck_id, load_order_status_id, trip_status_id, current_stop_sequence
    ) VALUES (
        v_load_order_id, v_client_id, 1, v_master_client_id, v_commodity_id,
        v_truck_1_id, v_accepted_status_id, v_trip_not_started_id, 1
    );

    INSERT INTO public.load_order_stop (
        load_order_id, trucking_hero_client_id, stop_type_id, location_id, location_sequence_number
    ) VALUES (
        v_load_order_id, v_client_id, v_pickup_stop_type_id, v_pickup_loc_id, 1
    );

    INSERT INTO public.load_order_driver (load_order_id, trucking_hero_client_id, driver_id, is_takeover_driver)
    VALUES
        (v_load_order_id, v_client_id, v_driver_a_id, false),
        (v_load_order_id, v_client_id, v_driver_b_id, true);

    -- Pre-authorized 'Open Order' fuel order
    INSERT INTO public.expense_header (
        id, trucking_hero_client_id, expense_type_id, expense_date, status, payment_method
    ) VALUES (
        v_open_fuel_order_id, v_client_id, v_fuel_type_id, CURRENT_DATE, 'Open Order', 'Account'
    );

    INSERT INTO public.expense_fuel_detail (expense_header_id, trucking_hero_client_id, location_id)
    VALUES (v_open_fuel_order_id, v_client_id, v_fuel_loc_id);

    INSERT INTO public.expense_detail (id, trucking_hero_client_id, expense_header_id, truck_id, amount_incl_vat, vat_rate_perc)
    VALUES (v_open_fuel_detail_id, v_client_id, v_open_fuel_order_id, v_truck_1_id, 0, 0);

    -- ========================================================================
    -- Switch into Authenticated RLS Context as Driver B (Takeover / Non-Primary)
    -- ========================================================================
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config(
        'request.jwt.claims',
        jsonb_build_object(
            'sub', v_driver_b_id::text,
            'role', 'authenticated',
            'app_metadata', jsonb_build_object(
                'trucking_hero_client_id', v_client_id::text,
                'user_roles', jsonb_build_array('driver')
            )
        )::text,
        true
    );

    -- Test 1A: Non-primary driver B CANNOT update load_order
    UPDATE public.load_order
    SET trip_status_id = v_driving_status_id
    WHERE id = v_load_order_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows <> 0 THEN
        RAISE EXCEPTION 'FAIL Test 1A: Takeover driver B should NOT be able to update load_order.';
    END IF;
    RAISE NOTICE 'PASS Test 1A: Non-primary driver B blocked from updating load_order.';

    -- Test 1B: Non-primary driver B CANNOT initiate handover
    v_blocked := false;
    BEGIN
        PERFORM public.handover_load_order_driver(v_load_order_id);
    EXCEPTION WHEN OTHERS THEN
        v_blocked := true;
    END;
    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL Test 1B: Non-primary driver B should NOT be able to initiate handover.';
    END IF;
    RAISE NOTICE 'PASS Test 1B: Non-primary driver B blocked from handover_load_order_driver.';

    -- ========================================================================
    -- Switch JWT Context to Driver A (Active Primary Driver)
    -- ========================================================================
    PERFORM set_config(
        'request.jwt.claims',
        jsonb_build_object(
            'sub', v_driver_a_id::text,
            'role', 'authenticated',
            'app_metadata', jsonb_build_object(
                'trucking_hero_client_id', v_client_id::text,
                'user_roles', jsonb_build_array('driver')
            )
        )::text,
        true
    );

    -- Test 2: Primary driver A CAN update load_order trip progression
    UPDATE public.load_order
    SET trip_status_id = v_driving_status_id,
        trip_status_updated_on = CURRENT_TIMESTAMP
    WHERE id = v_load_order_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows <> 1 THEN
        RAISE EXCEPTION 'FAIL Test 2: Primary driver A could not update assigned load_order.';
    END IF;
    RAISE NOTICE 'PASS Test 2: Primary driver A updated assigned load_order.';

    -- Test 3: Driver A completes pre-authorized Open Fuel Order -> Incomplete
    v_res_1 := public.save_expense_transaction(jsonb_build_object(
        'id', v_open_fuel_order_id,
        'expense_type_id', v_fuel_type_id,
        'expense_date', CURRENT_DATE::text,
        'amount_incl_vat', 4200.00,
        'vat_rate_perc', 0,
        'payment_method', 'Account',
        'slip_doc_url', v_client_id::text || '/slips/1700000000_slip.jpg',
        'target_status', 'Complete', -- Should be coerced to 'Incomplete' for pure driver!
        'fuel', jsonb_build_object(
            'location_id', v_fuel_loc_id,
            'litres_pumped', 200.00,
            'odometer_km', 125400,
            'odometer_photo_url', v_client_id::text || '/odometers/1700000000_odo.jpg',
            'pump_photo_1_url', v_client_id::text || '/pumps/1700000000_pump1.jpg'
        ),
        'details', jsonb_build_array(
            jsonb_build_object('id', v_open_fuel_detail_id, 'truck_id', v_truck_1_id, 'amount_incl_vat', 4200.00)
        )
    ));

    IF v_res_1->>'status' <> 'Incomplete' THEN
        RAISE EXCEPTION 'FAIL Test 3: Expected status Incomplete for driver fuel submission, got %.', v_res_1->>'status';
    END IF;
    RAISE NOTICE 'PASS Test 3: Driver A completed Open Fuel Order into Incomplete status.';

    -- Test 4: Client-UUID Idempotent Ad-Hoc Expense Creation + Offline Retry
    v_res_1 := public.save_expense_transaction(jsonb_build_object(
        'id', v_client_expense_id,
        'expense_type_id', v_toll_type_id,
        'expense_date', CURRENT_DATE::text,
        'amount_incl_vat', 185.50,
        'vat_rate_perc', 15,
        'payment_method', 'Fleet Card',
        'slip_doc_url', v_client_id::text || '/slips/1700000001_toll.jpg',
        'target_status', 'Incomplete',
        'details', jsonb_build_array(
            jsonb_build_object('id', v_client_detail_id, 'truck_id', v_truck_1_id, 'amount_incl_vat', 185.50)
        )
    ));

    -- Simulate flaky mobile network retry with identical client UUIDs
    v_res_2 := public.save_expense_transaction(jsonb_build_object(
        'id', v_client_expense_id,
        'expense_type_id', v_toll_type_id,
        'expense_date', CURRENT_DATE::text,
        'amount_incl_vat', 185.50,
        'vat_rate_perc', 15,
        'payment_method', 'Fleet Card',
        'slip_doc_url', v_client_id::text || '/slips/1700000001_toll.jpg',
        'target_status', 'Incomplete',
        'details', jsonb_build_array(
            jsonb_build_object('id', v_client_detail_id, 'truck_id', v_truck_1_id, 'amount_incl_vat', 185.50)
        )
    ));

    IF v_res_1->>'id' <> v_client_expense_id::text
       OR v_res_1->>'expense_number' <> v_res_2->>'expense_number' THEN
        RAISE EXCEPTION 'FAIL Test 4A: Client-UUID retry produced mismatched ID or expense_number (% vs %).', v_res_1, v_res_2;
    END IF;
    RAISE NOTICE 'PASS Test 4A: Client-UUID ad-hoc expense insert + retry is 100%% idempotent (expense_number=%).', v_res_1->>'expense_number';

    -- Test 4B: Restricted truck_2 rejected for Toll Gate expense type
    v_blocked := false;
    BEGIN
        PERFORM public.save_expense_transaction(jsonb_build_object(
            'id', gen_random_uuid(),
            'expense_type_id', v_toll_type_id,
            'expense_date', CURRENT_DATE::text,
            'amount_incl_vat', 100.00,
            'vat_rate_perc', 15,
            'payment_method', 'Cash',
            'slip_doc_url', v_client_id::text || '/slips/1700000002_toll.jpg',
            'details', jsonb_build_array(
                jsonb_build_object('id', gen_random_uuid(), 'truck_id', v_truck_2_id, 'amount_incl_vat', 100.00)
            )
        ));
    EXCEPTION WHEN OTHERS THEN
        v_blocked := true;
    END;
    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL Test 4B: Disallowed truck_2 should be rejected by expense_type_truck check.';
    END IF;
    RAISE NOTICE 'PASS Test 4B: expense_type_truck restriction enforced.';

    -- Test 5: Atomic Audited Handover + Retry Idempotency
    v_handover_1 := public.handover_load_order_driver(v_load_order_id);
    v_handover_2 := public.handover_load_order_driver(v_load_order_id);

    IF (v_handover_1->>'new_primary_driver_id')::uuid <> v_driver_b_id
       OR (v_handover_1->>'already_completed')::boolean <> false
       OR (v_handover_2->>'already_completed')::boolean <> true THEN
        RAISE EXCEPTION 'FAIL Test 5A: Unexpected handover responses: % / %.', v_handover_1, v_handover_2;
    END IF;

    SELECT COUNT(*) INTO v_msg_count
    FROM public.load_order_message
    WHERE load_order_id = v_load_order_id
      AND message_text = 'Driver handover: Abel Mokoena -> Bongani Nkosi';

    IF v_msg_count <> 1 THEN
        RAISE EXCEPTION 'FAIL Test 5B: Expected exactly 1 system handover message, found %.', v_msg_count;
    END IF;
    RAISE NOTICE 'PASS Test 5: Atomic handover promoted Driver B and logged exactly 1 system message across retries.';

    -- Test 6: Post-Handover Ownership Flip (Driver A blocked, Driver B allowed)
    UPDATE public.load_order
    SET proof_of_delivery_number = 'SHOULD-NOT-SAVE'
    WHERE id = v_load_order_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows <> 0 THEN
        RAISE EXCEPTION 'FAIL Test 6A: Outgoing Driver A should no longer be able to update load_order.';
    END IF;

    PERFORM set_config(
        'request.jwt.claims',
        jsonb_build_object(
            'sub', v_driver_b_id::text,
            'role', 'authenticated',
            'app_metadata', jsonb_build_object(
                'trucking_hero_client_id', v_client_id::text,
                'user_roles', jsonb_build_array('driver')
            )
        )::text,
        true
    );

    UPDATE public.load_order
    SET proof_of_delivery_number = 'POD-2026-AB12'
    WHERE id = v_load_order_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows <> 1 THEN
        RAISE EXCEPTION 'FAIL Test 6B: Promoted Driver B should now be able to update load_order.';
    END IF;
    RAISE NOTICE 'PASS Test 6: Post-handover RLS ownership flipped cleanly from Driver A to Driver B.';

    EXECUTE 'RESET ROLE';
END;
$$;

ROLLBACK;
