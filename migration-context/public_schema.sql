


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."app_role_enum" AS ENUM (
    'driver',
    'admin',
    'fin_admin',
    'controller',
    'manager',
    'super_user',
    'sys_admin'
);


ALTER TYPE "public"."app_role_enum" OWNER TO "postgres";


CREATE TYPE "public"."client_status_enum" AS ENUM (
    'trial',
    'active',
    'inactive'
);


ALTER TYPE "public"."client_status_enum" OWNER TO "postgres";


CREATE TYPE "public"."expense_allocation_enum" AS ENUM (
    'Different Amount per Truck',
    'Same Amount per Truck'
);


ALTER TYPE "public"."expense_allocation_enum" OWNER TO "postgres";


CREATE TYPE "public"."expense_status_enum" AS ENUM (
    'Open Order',
    'Incomplete',
    'Complete'
);


ALTER TYPE "public"."expense_status_enum" OWNER TO "postgres";


CREATE TYPE "public"."feature_usage_enum" AS ENUM (
    'Required',
    'Optional',
    'Disabled'
);


ALTER TYPE "public"."feature_usage_enum" OWNER TO "postgres";


COMMENT ON TYPE "public"."feature_usage_enum" IS 'Generic feature workflow mode: Required (feature mandatory for related sub-operations), Optional (feature enabled without blocking related sub-operations), Disabled (feature turned off)';



CREATE TYPE "public"."payment_method_enum" AS ENUM (
    'Account',
    'Fleet Card',
    'Cash',
    'EFT',
    'Bank Card'
);


ALTER TYPE "public"."payment_method_enum" OWNER TO "postgres";


CREATE TYPE "public"."record_status_enum" AS ENUM (
    'inactive',
    'active'
);


ALTER TYPE "public"."record_status_enum" OWNER TO "postgres";


CREATE TYPE "public"."trucking_hero_client_master_permission_enum" AS ENUM (
    'none',
    'basic'
);


ALTER TYPE "public"."trucking_hero_client_master_permission_enum" OWNER TO "postgres";


CREATE TYPE "public"."trucking_hero_client_type_enum" AS ENUM (
    'Contractor',
    'Master Client'
);


ALTER TYPE "public"."trucking_hero_client_type_enum" OWNER TO "postgres";


CREATE TYPE "public"."user_status_enum" AS ENUM (
    'inactive',
    'active'
);


ALTER TYPE "public"."user_status_enum" OWNER TO "postgres";


CREATE TYPE "public"."vat_rate_type_enum" AS ENUM (
    'standard',
    'zero-rated',
    'exempt'
);


ALTER TYPE "public"."vat_rate_type_enum" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."bulk_import_location_fuel_prices"("p_records" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_client_id UUID;
    v_record JSONB;
    v_location_id UUID;
    v_location_type_id UUID;
    v_max_end_date DATE;
    v_loc_name TEXT;
    v_start_date DATE;
    v_end_date DATE;
    v_price NUMERIC(10,2);
    v_imported_count INT := 0;
    v_negotiated_type_id UUID;
BEGIN
    -- Check authentication and extract client ID
    v_client_id := ((auth.jwt() -> 'app_metadata'::text) ->> 'trucking_hero_client_id')::uuid;
    IF v_client_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Client ID missing in session token';
    END IF;

    -- Check authorization role
    IF NOT public.has_any_role(ARRAY['sys_admin'::text, 'fin_admin'::text]) THEN
        RAISE EXCEPTION 'Unauthorized: User does not have permission to import location fuel prices';
    END IF;

    -- Retrieve 'Fuel - Negotiated' location_type_id
    SELECT id INTO v_negotiated_type_id
    FROM public.location_type
    WHERE name = 'Fuel - Negotiated'
    LIMIT 1;

    IF v_negotiated_type_id IS NULL THEN
        -- v_negotiated_type_id := 'b7cc63f2-66cb-4f82-96f3-a87f6d9056e9'::uuid;
        RAISE EXCEPTION 'Expected location type (Fuel - Negotiated) was not found.';
    END IF;

    -- Iterate over each record in the JSON array
    FOR v_record IN SELECT * FROM jsonb_array_elements(p_records) LOOP
        v_loc_name := v_record->>'location_name';
        v_end_date := (v_record->>'effective_end_date')::date;
        v_price := (v_record->>'price_rand_litre')::numeric;

        IF v_loc_name IS NULL OR TRIM(v_loc_name) = '' THEN
            RAISE EXCEPTION 'Location name is required.';
        END IF;

        IF v_end_date IS NULL THEN
            RAISE EXCEPTION 'Effective end date is required for location "%".', v_loc_name;
        END IF;

        IF v_price IS NULL OR v_price <= 0 THEN
            RAISE EXCEPTION 'Valid price is required for location "%".', v_loc_name;
        END IF;

        -- Match active location for current tenant
        SELECT id, location_type_id INTO v_location_id, v_location_type_id
        FROM public.location
        WHERE trucking_hero_client_id = v_client_id
          AND LOWER(TRIM(name)) = LOWER(TRIM(v_loc_name))
          AND status = 'active';

        IF v_location_id IS NULL THEN
            RAISE EXCEPTION 'Location "%" not found or is inactive for your tenant.', v_loc_name;
        END IF;

        IF v_location_type_id != v_negotiated_type_id THEN
            RAISE EXCEPTION 'Location "%" is not configured as "Fuel - Negotiated".', v_loc_name;
        END IF;

        -- Compute v_start_date dynamically per location record
        SELECT MAX(effective_end_date) INTO v_max_end_date
        FROM public.location_fuel_price
        WHERE location_id = v_location_id;

        IF v_max_end_date IS NULL THEN
            v_start_date := date_trunc('month', CURRENT_DATE)::date;
        ELSE
            v_start_date := (v_max_end_date + INTERVAL '1 day')::date;
        END IF;

        IF v_start_date > v_end_date THEN
            RAISE EXCEPTION 'For location "%", effective start date (%) cannot be after effective end date (%).', v_loc_name, v_start_date, v_end_date;
        END IF;

        INSERT INTO public.location_fuel_price (
            location_id,
            effective_start_date,
            effective_end_date,
            price_rand_litre
        ) VALUES (
            v_location_id,
            v_start_date,
            v_end_date,
            v_price
        );

        v_imported_count := v_imported_count + 1;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'count', v_imported_count);
END;
$$;


ALTER FUNCTION "public"."bulk_import_location_fuel_prices"("p_records" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cascade_expense_header_soft_delete"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
    IF NEW.is_deleted = true AND OLD.is_deleted = false THEN
        UPDATE public.expense_detail
        SET is_deleted = true,
            updated_by = NEW.updated_by,
            updated_on = CURRENT_TIMESTAMP
        WHERE expense_header_id = NEW.id
          AND is_deleted = false;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."cascade_expense_header_soft_delete"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_parameter_tenant_editable"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_is_editable BOOLEAN;
BEGIN
    SELECT is_tenant_editable INTO v_is_editable
      FROM public.parameter
     WHERE id = NEW.parameter_id;

    IF v_is_editable IS FALSE THEN
        RAISE EXCEPTION 'Parameter is not editable by tenants.'
            USING ERRCODE = 'P0002';
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."check_parameter_tenant_editable"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cleanup_inactive_fire_extinguiher"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    RETURN public.cleanup_inactive_fire_extinguisher();
END;
$$;


ALTER FUNCTION "public"."cleanup_inactive_fire_extinguiher"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cleanup_inactive_fire_extinguisher"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    IF NEW.status = 'inactive' AND (OLD.status IS DISTINCT FROM 'inactive') THEN
        DELETE FROM public.truck_fire_extinguisher WHERE fire_extinguisher_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."cleanup_inactive_fire_extinguisher"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cleanup_inactive_trailer"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    IF NEW.status = 'inactive' AND (OLD.status IS DISTINCT FROM 'inactive') THEN
        DELETE FROM public.truck_trailer WHERE trailer_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."cleanup_inactive_trailer"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cleanup_inactive_truck"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    IF NEW.status = 'inactive' AND (OLD.status IS DISTINCT FROM 'inactive') THEN
        DELETE FROM public.expense_type_truck WHERE truck_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."cleanup_inactive_truck"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."custom_access_token_hook"("event" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  claims         jsonb;
  user_client_id uuid;
  user_roles     text[];
BEGIN
  -- 1. Get the client ID
  SELECT trucking_hero_client_id INTO user_client_id
  FROM public.trucking_hero_user
  WHERE id = (event->>'user_id')::uuid;

  -- 2. Get the roles
  SELECT array_agg(app_role::text) INTO user_roles
  FROM public.trucking_hero_user_role
  WHERE trucking_hero_user_id = (event->>'user_id')::uuid;

  -- 3. Safely get existing claims and ensure app_metadata exists
  claims := event->'claims';

  IF NOT (claims ? 'app_metadata') THEN
    claims := jsonb_set(claims, '{app_metadata}', '{}'::jsonb);
  END IF;

  -- 4. Inject the client ID
  claims := jsonb_set(claims, '{app_metadata, trucking_hero_client_id}', to_jsonb(user_client_id));
  
  -- 5. Inject roles if they exist
  IF user_roles IS NOT NULL THEN
    claims := jsonb_set(claims, '{app_metadata, user_roles}', to_jsonb(user_roles));
  END IF;

  -- 6. Update event and return
  event := jsonb_set(event, '{claims}', claims);
  RETURN event;
END;
$$;


ALTER FUNCTION "public"."custom_access_token_hook"("event" "jsonb") OWNER TO "postgres";


CREATE PROCEDURE "public"."delete_trucking_hero_user"(IN "p_user_id" "uuid")
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    -- 1. Delete all trucking_hero user roles associated with this user
    DELETE FROM public.trucking_hero_user_role
    WHERE trucking_hero_user_id = p_user_id;

    -- 2. Delete from child public.trucking_hero_user
    DELETE FROM public.trucking_hero_user
    WHERE id = p_user_id;

    -- 3. Delete from parent auth.users table
    DELETE FROM auth.users
    WHERE id = p_user_id;

    /*
     delete from  public.trucking_hero_user_role where trucking_hero_user_id in ('96495ed1-2933-4de8-80b9-2b3985f5fb73');
     delete from  public.trucking_hero_user where id in ('96495ed1-2933-4de8-80b9-2b3985f5fb73');
     delete from  auth.users where id in ('96495ed1-2933-4de8-80b9-2b3985f5fb73');
     */

    -- If any step above fails, the entire procedure automatically rolls back
    -- unless you catch exceptions explicitly.
END;
$$;


ALTER PROCEDURE "public"."delete_trucking_hero_user"(IN "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."generate_trucking_hero_username"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    -- On INSERT: Only generate if username was omitted or empty
    IF TG_OP = 'INSERT' THEN
        IF NEW.username IS NULL OR NEW.username::text = ''::text THEN
            NEW.username := generate_trucking_hero_username_logic(
                NEW.first_name,
                NEW.last_name,
                NEW.trucking_hero_client_id,
                NEW.id
            );
        END IF;

    -- On UPDATE: Generate if name changed OR if username was explicitly cleared
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.first_name IS DISTINCT FROM NEW.first_name
           OR OLD.last_name IS DISTINCT FROM NEW.last_name
           OR NEW.username IS NULL
           OR NEW.username::text = ''::text THEN
            NEW.username := generate_trucking_hero_username_logic(
                NEW.first_name,
                NEW.last_name,
                NEW.trucking_hero_client_id,
                NEW.id
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."generate_trucking_hero_username"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."generate_trucking_hero_username_logic"("p_first_name" "text", "p_last_name" "text", "p_client_id" "uuid", "p_user_id" "uuid" DEFAULT NULL::"uuid") RETURNS "text"
    LANGUAGE "plpgsql"
    AS $$
DECLARE
    v_first_name   TEXT;
    v_surname_base TEXT := '';
    v_suffix       TEXT := '';
    v_base         TEXT;
    v_candidate    TEXT;
    v_counter      INTEGER := 2; -- Start at 2 to avoid redundant loop iteration
    v_word         TEXT;
BEGIN
    -- 1. Format First Name: Strip non-alphanumeric and UPPERCASE
    v_first_name := UPPER(regexp_replace(COALESCE(p_first_name, ''), '[^a-zA-Z0-9]', '', 'g'));

    -- 2. Extract First Letter of EACH word in Surname (sanitized)
    IF p_last_name IS NOT NULL AND TRIM(p_last_name) <> '' THEN
        FOR v_word IN SELECT unnest(regexp_split_to_array(TRIM(p_last_name), '\s+')) LOOP
            v_word := regexp_replace(v_word, '[^a-zA-Z0-9]', '', 'g');
            IF LENGTH(v_word) > 0 THEN
                v_surname_base := v_surname_base || UPPER(LEFT(v_word, 1));
            END IF;
        END LOOP;
    END IF;

    -- 3. Extract Client Suffix (with NULL protection)
    SELECT COALESCE(UPPER(regexp_replace(suffix, '[^a-zA-Z0-9]', '', 'g')), '')
    INTO v_suffix
    FROM public.trucking_hero_client
    WHERE id = p_client_id;

    v_suffix := COALESCE(v_suffix, ''); -- Fallback if client record is not found

    -- 4. Combine Base Name with fallback for empty names
    v_base := v_first_name || v_surname_base;
    IF v_base = '' THEN
        v_base := 'USER';
    END IF;

    -- Initial candidate starting with counter 1
    v_candidate := v_base || '1' || v_suffix;

    -- 5. Collision Check Loop
    WHILE EXISTS (
        SELECT 1
        FROM public.trucking_hero_user
        WHERE username = v_candidate
          AND (p_user_id IS NULL OR id != p_user_id)
    ) LOOP
        v_candidate := v_base || v_counter::text || v_suffix;
        v_counter := v_counter + 1;
    END LOOP;

    RETURN v_candidate;
END;
$$;


ALTER FUNCTION "public"."generate_trucking_hero_username_logic"("p_first_name" "text", "p_last_name" "text", "p_client_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_jwt_user_trucking_hero_client_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE
    AS $$
  SELECT COALESCE(
    (auth.jwt() -> 'app_metadata' ->> 'trucking_hero_client_id')::uuid,
    '00000000-0000-0000-0000-000000000000'::uuid
  );
$$;


ALTER FUNCTION "public"."get_jwt_user_trucking_hero_client_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_next_expense_number"("p_trucking_hero_client_id" "uuid") RETURNS bigint
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    next_num BIGINT;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('expense_number_' || p_trucking_hero_client_id::text));
    SELECT COALESCE(MAX(expense_number), 0) + 1
    INTO next_num
    FROM public.expense_header
    WHERE trucking_hero_client_id = p_trucking_hero_client_id;
    RETURN next_num;
END;
$$;


ALTER FUNCTION "public"."get_next_expense_number"("p_trucking_hero_client_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_next_load_order_number"("p_trucking_hero_client_id" "uuid") RETURNS bigint
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$ 
DECLARE 
  next_num BIGINT; 
BEGIN 
  PERFORM pg_advisory_xact_lock(hashtext(p_trucking_hero_client_id::text));
  SELECT COALESCE(MAX(load_order_number), 0) + 1 
  INTO next_num 
  FROM public.load_order 
  WHERE trucking_hero_client_id = p_trucking_hero_client_id; 
  RETURN next_num; 
END; $$;


ALTER FUNCTION "public"."get_next_load_order_number"("p_trucking_hero_client_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_parameter_value"("p_trucking_hero_client_id" "uuid", "p_parameter_code" character varying) RETURNS "text"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_param_value TEXT;
BEGIN
    -- 1. Try fetching tenant override value
    SELECT tcp.value
      INTO v_param_value
      FROM public.trucking_hero_client_parameter tcp
      JOIN public.parameter p ON p.id = tcp.parameter_id
     WHERE tcp.trucking_hero_client_id = p_trucking_hero_client_id
       AND p.code = p_parameter_code
       AND p.status = 'active';

    -- 2. Fall back to global parameter default if tenant override is null
    --    or if the tenant tried overwriting the default with NULL
    IF v_param_value IS NULL THEN
        SELECT p.default_value
          INTO v_param_value
          FROM public.parameter p
         WHERE p.code = p_parameter_code
           AND p.status = 'active';
    END IF;

    -- 3. If the parameter doesn't exist or the value is NULL, 
    --    raise a descriptive exception
    IF v_param_value IS NULL THEN
        RAISE EXCEPTION 'Value for configuration parameter "%" not found.', p_parameter_code
            USING HINT = 'Ensure the parameter exists, is active, and contains a valid value.',
                  ERRCODE = 'P0001'; 
    END IF;

    RETURN v_param_value;
END;
$$;


ALTER FUNCTION "public"."get_parameter_value"("p_trucking_hero_client_id" "uuid", "p_parameter_code" character varying) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_truck_prior_max_odometer"("p_truck_id" "uuid", "p_expense_date" "date", "p_exclude_expense_id" "uuid" DEFAULT NULL::"uuid") RETURNS numeric
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_max_odo NUMERIC(16,2);
BEGIN
    SELECT MAX(efd.odometer_km)
    INTO v_max_odo
    FROM public.expense_fuel_detail efd
    JOIN public.expense_header eh ON eh.id = efd.expense_header_id
    JOIN public.expense_detail ed ON ed.expense_header_id = eh.id
    WHERE ed.truck_id = p_truck_id
      AND eh.is_deleted = false
      AND ed.is_deleted = false
      AND eh.expense_date <= p_expense_date
      AND efd.odometer_km IS NOT NULL
      AND (p_exclude_expense_id IS NULL OR eh.id <> p_exclude_expense_id);

    RETURN v_max_odo;
END;
$$;


ALTER FUNCTION "public"."get_truck_prior_max_odometer"("p_truck_id" "uuid", "p_expense_date" "date", "p_exclude_expense_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_trucking_hero_username"("p_user_id" "uuid") RETURNS character varying
    LANGUAGE "sql" STABLE
    AS $$
    SELECT COALESCE(thu.username, 'UNKNOWN')
      FROM public.trucking_hero_user thu
     WHERE thu.id = p_user_id;
$$;


ALTER FUNCTION "public"."get_trucking_hero_username"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."has_any_role"("required_roles" "text"[]) RETURNS boolean
    LANGUAGE "sql" STABLE PARALLEL SAFE
    AS $$
SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(coalesce(auth.jwt() -> 'app_metadata' -> 'user_roles', '[]'::jsonb)) AS role
    WHERE role = ANY(required_roles)
);
$$;


ALTER FUNCTION "public"."has_any_role"("required_roles" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."has_role"("required_role" "text") RETURNS boolean
    LANGUAGE "sql" STABLE PARALLEL SAFE
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(coalesce(auth.jwt() -> 'app_metadata' -> 'user_roles', '[]'::jsonb)) AS role
    WHERE role = required_role
  );
$$;


ALTER FUNCTION "public"."has_role"("required_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_jwt_user_client_contractor"() RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_client_id uuid;
BEGIN
    v_client_id := public.get_jwt_user_trucking_hero_client_id();
    IF v_client_id IS NULL THEN
        RETURN false;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.trucking_hero_client
        WHERE id = v_client_id
          AND client_type = 'Contractor'::public.trucking_hero_client_type_enum
    );
END;
$$;


ALTER FUNCTION "public"."is_jwt_user_client_contractor"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_trucking_hero_client_administrative"() RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
v_client_id text;
BEGIN
  -- Extract client ID from JWT
  v_client_id := auth.jwt() -> 'app_metadata' ->> 'trucking_hero_client_id';

  -- Return false early if missing or empty
  IF v_client_id IS NULL OR v_client_id = '' THEN
    RETURN false;
END IF;

  -- Query the table bypassing RLS
RETURN EXISTS (
    SELECT 1
    FROM trucking_hero_client
    WHERE id = v_client_id::uuid
        AND administrative_ind = TRUE
);
EXCEPTION
  WHEN invalid_text_representation THEN
    -- Returns false if the UUID cast fails
    RETURN false;
END;
$$;


ALTER FUNCTION "public"."is_trucking_hero_client_administrative"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_validate_load_order_edit"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$ 
DECLARE 
  v_old_weighted BOOLEAN; 
  v_new_weighted BOOLEAN; 
BEGIN 
  IF OLD.commodity_id IS DISTINCT FROM NEW.commodity_id THEN 
    SELECT is_weighted_commodity INTO v_old_weighted FROM public.commodity WHERE id = OLD.commodity_id; 
    SELECT is_weighted_commodity INTO v_new_weighted FROM public.commodity WHERE id = NEW.commodity_id; 
    IF v_old_weighted IS DISTINCT FROM v_new_weighted THEN 
      RAISE EXCEPTION 'Cannot edit load order commodity to a different weighted commodity type.'; 
    END IF; 
  END IF; 
  RETURN NEW; 
END; $$;


ALTER FUNCTION "public"."is_validate_load_order_edit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."recalculate_negotiated_fuel_expenses"("p_expense_ids" "uuid"[]) RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_client_id UUID;
    v_expense_id UUID;
    v_updated_count INT := 0;
    v_completed_count INT := 0;
    v_skipped_ids UUID[] := ARRAY[]::UUID[];

    v_header RECORD;
    v_fuel RECORD;
    v_rate NUMERIC(10,2);
    v_new_amount NUMERIC(16,2);
    v_max_amount NUMERIC(16,2);
    v_is_eligible BOOLEAN;
    v_can_complete BOOLEAN;
    v_new_status public.expense_status_enum;
BEGIN
    v_client_id := public.get_jwt_user_trucking_hero_client_id();
    IF v_client_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: user client ID not found in token.';
    END IF;

    IF p_expense_ids IS NULL OR array_length(p_expense_ids, 1) = 0 THEN
        RETURN jsonb_build_object(
            'updated_count', 0,
            'completed_count', 0,
            'skipped_ids', ARRAY[]::UUID[]
        );
    END IF;

    FOREACH v_expense_id IN ARRAY p_expense_ids
    LOOP
        -- Look up expense header and fuel detail
        SELECT eh.*, et.max_expense_amount
        INTO v_header
        FROM public.expense_header eh
        JOIN public.expense_type et ON et.id = eh.expense_type_id
        WHERE eh.id = v_expense_id
          AND eh.trucking_hero_client_id = v_client_id
          AND eh.is_deleted = false
          AND eh.status = 'Incomplete'::public.expense_status_enum;

        IF v_header.id IS NULL THEN
            v_skipped_ids := array_append(v_skipped_ids, v_expense_id);
            CONTINUE;
        END IF;

        SELECT efd.*, lt.name AS loc_type_name
        INTO v_fuel
        FROM public.expense_fuel_detail efd
        JOIN public.location l ON l.id = efd.location_id
        JOIN public.location_type lt ON lt.id = l.location_type_id
        WHERE efd.expense_header_id = v_expense_id;

        IF v_fuel.expense_header_id IS NULL OR v_fuel.loc_type_name <> 'Fuel - Negotiated' OR v_fuel.litres_pumped IS NULL OR v_fuel.litres_pumped <= 0 THEN
            v_skipped_ids := array_append(v_skipped_ids, v_expense_id);
            CONTINUE;
        END IF;

        -- Find negotiated price for location and date
        SELECT lfp.price_rand_litre INTO v_rate
        FROM public.location_fuel_price lfp
        WHERE lfp.location_id = v_fuel.location_id
          AND lfp.effective_start_date <= v_header.expense_date
          AND lfp.effective_end_date >= v_header.expense_date
        LIMIT 1;

        IF v_rate IS NULL OR v_rate <= 0 THEN
            v_skipped_ids := array_append(v_skipped_ids, v_expense_id);
            CONTINUE;
        END IF;

        v_new_amount := ROUND(v_fuel.litres_pumped * v_rate, 2);

        -- Check max_expense_amount cap
        IF v_header.max_expense_amount IS NOT NULL AND v_header.max_expense_amount > 0 AND v_new_amount > v_header.max_expense_amount THEN
            v_skipped_ids := array_append(v_skipped_ids, v_expense_id);
            CONTINUE;
        END IF;

        -- Check if all completion criteria are met
        v_can_complete := (
            v_new_amount > 0 AND
            v_header.slip_doc_url IS NOT NULL AND v_header.slip_doc_url <> '' AND
            v_header.financial_reference_number IS NOT NULL AND v_header.financial_reference_number <> '' AND
            v_fuel.odometer_km IS NOT NULL AND v_fuel.odometer_km > 0 AND
            v_fuel.odometer_photo_url IS NOT NULL AND v_fuel.odometer_photo_url <> '' AND
            v_fuel.pump_photo_1_url IS NOT NULL AND v_fuel.pump_photo_1_url <> ''
        );

        IF v_can_complete THEN
            v_new_status := 'Complete'::public.expense_status_enum;
            v_completed_count := v_completed_count + 1;
        ELSE
            v_new_status := 'Incomplete'::public.expense_status_enum;
        END IF;

        -- Update fuel detail price
        UPDATE public.expense_fuel_detail
        SET price_per_litre = v_rate,
            updated_by = auth.uid(),
            updated_on = CURRENT_TIMESTAMP
        WHERE expense_header_id = v_expense_id;

        -- Update detail amount
        UPDATE public.expense_detail
        SET amount_incl_vat = v_new_amount,
            updated_by = auth.uid(),
            updated_on = CURRENT_TIMESTAMP
        WHERE expense_header_id = v_expense_id
          AND is_deleted = false;

        -- Update header amount and status
        UPDATE public.expense_header
        SET amount_incl_vat = v_new_amount,
            status = v_new_status,
            updated_by = auth.uid(),
            updated_on = CURRENT_TIMESTAMP
        WHERE id = v_expense_id;

        v_updated_count := v_updated_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'updated_count', v_updated_count,
        'completed_count', v_completed_count,
        'skipped_ids', v_skipped_ids
    );
END;
$$;


ALTER FUNCTION "public"."recalculate_negotiated_fuel_expenses"("p_expense_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reject_and_clone_load_order"("p_rejected_load_order_id" "uuid", "p_rejection_reason_id" "uuid", "p_end_odometer_km" numeric, "p_end_odometer_photo_url" "text", "p_user_id" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$ 
DECLARE 
  v_old_load public.load_order%ROWTYPE; 
  v_old_dropoff_stop public.load_order_stop%ROWTYPE; 
  v_rejected_load_status_id UUID;
  v_accepted_load_status_id UUID;
  v_done_trip_status_id UUID; 
  v_pickup_trip_status_id UUID; 
  v_pickup_stop_type_id UUID; 
  v_dropoff_stop_type_id UUID; 
  v_new_load_id UUID; 
  v_root_cloned_number BIGINT;
BEGIN 
  SELECT * INTO v_old_load 
  FROM public.load_order 
  WHERE id = p_rejected_load_order_id 
    AND is_deleted = FALSE;      

  IF NOT FOUND THEN 
    RAISE EXCEPTION 'Active load order not found: %', p_rejected_load_order_id; 
  END IF;      

  SELECT id INTO v_rejected_load_status_id FROM public.load_order_status WHERE name = 'Rejected';
  SELECT id INTO v_accepted_load_status_id FROM public.load_order_status WHERE name = 'Accepted';
  SELECT id INTO v_done_trip_status_id FROM public.trip_status WHERE name = 'Done with trip'; 
  SELECT id INTO v_pickup_trip_status_id FROM public.trip_status WHERE name = 'Done with pickups'; 
  SELECT id INTO v_pickup_stop_type_id FROM public.trip_stop_type WHERE code = 'PICKUP'; 
  SELECT id INTO v_dropoff_stop_type_id FROM public.trip_stop_type WHERE code = 'DROPOFF';      

  -- Cascading root cloned load number rule
  v_root_cloned_number := COALESCE(v_old_load.cloned_load_order_number, v_old_load.load_order_number);

  -- Update rejected load status, rejection reason, trip status, and cloned_load_order_number
  UPDATE public.load_order 
  SET load_order_status_id = v_rejected_load_status_id,
      load_rejection_reason_id = p_rejection_reason_id, 
      trip_status_id = v_done_trip_status_id, 
      trip_status_updated_on = CURRENT_TIMESTAMP,
      cloned_load_order_number = v_root_cloned_number,
      updated_by = p_user_id, 
      updated_on = CURRENT_TIMESTAMP 
  WHERE id = p_rejected_load_order_id;      

  -- Find final dropoff stop on rejected load to record end odometer reading & photo
  SELECT * INTO v_old_dropoff_stop 
  FROM public.load_order_stop 
  WHERE load_order_id = p_rejected_load_order_id 
    AND stop_type_id = v_dropoff_stop_type_id 
  ORDER BY location_sequence_number DESC LIMIT 1;      

  IF FOUND THEN 
    UPDATE public.load_order_stop 
    SET odometer_km = p_end_odometer_km, 
        odometer_photo_url = p_end_odometer_photo_url, 
        is_completed = true,
        completed_on = CURRENT_TIMESTAMP,
        updated_by = p_user_id, 
        updated_on = CURRENT_TIMESTAMP 
    WHERE id = v_old_dropoff_stop.id; 
  END IF;      

  -- Create cloned replacement load order with current_stop_sequence = 2
  INSERT INTO public.load_order ( 
    trucking_hero_client_id, 
    master_client_id,
    load_order_status_id, 
    trip_status_id, 
    trip_status_updated_on,
    current_stop_sequence,
    commodity_id, 
    truck_id, 
    load_confirmation_number,
    load_confirmation_doc_url,
    truck_stop_order_doc_url,
    empty_pickup_weight_ton, 
    full_pickup_weight_ton, 
    load_doc_url, 
    cloned_load_order_number, 
    created_by, 
    updated_by 
  ) VALUES ( 
    v_old_load.trucking_hero_client_id, 
    v_old_load.master_client_id,
    v_accepted_load_status_id, 
    v_pickup_trip_status_id, 
    CURRENT_TIMESTAMP,
    2,
    v_old_load.commodity_id, 
    v_old_load.truck_id, 
    v_old_load.load_confirmation_number,
    v_old_load.load_confirmation_doc_url,
    v_old_load.truck_stop_order_doc_url,
    v_old_load.empty_pickup_weight_ton, 
    v_old_load.full_pickup_weight_ton, 
    v_old_load.load_doc_url, 
    v_root_cloned_number, 
    p_user_id, 
    p_user_id 
  ) RETURNING id INTO v_new_load_id;      

  -- Create initial Pickup Stop on new load matching the rejected load's dropoff location
  -- and mark it completed since it represents completed pickup phase
  IF v_old_dropoff_stop.id IS NOT NULL THEN 
    INSERT INTO public.load_order_stop ( 
      trucking_hero_client_id, 
      load_order_id, 
      stop_type_id, 
      location_id, 
      location_sequence_number, 
      scheduled_date, 
      odometer_km, 
      odometer_photo_url, 
      is_completed,
      completed_on,
      created_by, 
      updated_by 
    ) VALUES ( 
      v_old_load.trucking_hero_client_id, 
      v_new_load_id, 
      v_pickup_stop_type_id, 
      v_old_dropoff_stop.location_id, 
      1, 
      CURRENT_DATE, 
      p_end_odometer_km, 
      p_end_odometer_photo_url, 
      true,
      CURRENT_TIMESTAMP,
      p_user_id, 
      p_user_id 
    ); 
  END IF;      

  -- Clone assigned drivers to the new load order
  INSERT INTO public.load_order_driver ( 
    trucking_hero_client_id, 
    load_order_id, 
    driver_id, 
    is_takeover_driver, 
    created_by, 
    updated_by 
  ) 
  SELECT trucking_hero_client_id, 
         v_new_load_id, 
         driver_id, 
         is_takeover_driver, 
         p_user_id, 
         p_user_id     
  FROM public.load_order_driver 
  WHERE load_order_id = p_rejected_load_order_id;      

  RETURN v_new_load_id; 
END; $$;


ALTER FUNCTION "public"."reject_and_clone_load_order"("p_rejected_load_order_id" "uuid", "p_rejection_reason_id" "uuid", "p_end_odometer_km" numeric, "p_end_odometer_photo_url" "text", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_expense_transaction"("p_payload" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_client_id UUID;
    v_client_type public.trucking_hero_client_type_enum;
    v_fuel_order_usage public.feature_usage_enum;

    v_id UUID;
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
    IF v_client_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: user client ID not found in token.';
    END IF;

    SELECT client_type, fuel_order_usage 
    INTO v_client_type, v_fuel_order_usage
    FROM public.trucking_hero_client
    WHERE id = v_client_id;

    IF v_client_type IS DISTINCT FROM 'Contractor'::public.trucking_hero_client_type_enum THEN
        RAISE EXCEPTION 'Expenses can only be recorded for Contractor clients.';
    END IF;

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

    -- If creating new record and it is Fuel, check fuel_order_usage
    IF v_id IS NULL AND v_is_fuel AND v_fuel_order_usage = 'Required'::public.feature_usage_enum THEN
        RAISE EXCEPTION 'Fuel order is required before capturing fuel expense.';
    END IF;

    -- Check if editing existing header
    IF v_id IS NOT NULL THEN
        SELECT eh.*, et.system_code, es.name AS scope_name
        INTO v_existing_header
        FROM public.expense_header eh
        JOIN public.expense_type et ON et.id = eh.expense_type_id
        JOIN public.expense_scope es ON es.id = et.expense_scope_id
        WHERE eh.id = v_id
          AND eh.trucking_hero_client_id = v_client_id
          AND eh.is_deleted = false;

        IF v_existing_header.id IS NULL THEN
            RAISE EXCEPTION 'Expense record not found.';
        END IF;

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

            -- Single truck fuel detail amount should match total amount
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

    -- Upsert Header
    IF v_id IS NOT NULL THEN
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
        RETURNING id, expense_number INTO v_header_id, v_expense_number;
    ELSE
        INSERT INTO public.expense_header (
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
        ) RETURNING id, expense_number INTO v_header_id, v_expense_number;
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

    -- Upsert Detail Lines
    FOR v_detail_line IN SELECT * FROM jsonb_array_elements(v_details_json)
    LOOP
        v_detail_id := (v_detail_line->>'id')::UUID;
        v_detail_truck_id := (v_detail_line->>'truck_id')::UUID;
        v_detail_amount := CASE 
            WHEN v_is_fuel THEN v_amount_incl_vat 
            ELSE COALESCE((v_detail_line->>'amount_incl_vat')::NUMERIC(16,2), 0.00)
        END;

        IF v_detail_id IS NOT NULL THEN
            UPDATE public.expense_detail
            SET truck_id = v_detail_truck_id,
                amount_incl_vat = v_detail_amount,
                vat_rate_perc = v_vat_rate_perc,
                is_deleted = false,
                updated_by = auth.uid(),
                updated_on = CURRENT_TIMESTAMP
            WHERE id = v_detail_id AND expense_header_id = v_header_id
            RETURNING id INTO v_detail_id;

            IF v_detail_id IS NOT NULL THEN
                v_detail_ids_processed := array_append(v_detail_ids_processed, v_detail_id);
            END IF;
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


ALTER FUNCTION "public"."save_expense_transaction"("p_payload" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_fuel_order"("p_payload" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_client_id UUID;
    v_client_type public.trucking_hero_client_type_enum;
    v_fuel_order_usage public.feature_usage_enum;
    v_fuel_type_id UUID;
    v_id UUID;
    v_expense_date DATE;
    v_payment_method public.payment_method_enum;
    v_location_id UUID;
    v_truck_id UUID;
    v_driver_id UUID;
    v_supplier_order_number VARCHAR(100);
    v_supplier_order_doc_url TEXT;
    v_loc_type_name VARCHAR(150);
    v_truck_exists BOOLEAN;
    v_header_id UUID;
    v_expense_number BIGINT;
    v_existing_status public.expense_status_enum;
BEGIN
    v_client_id := public.get_jwt_user_trucking_hero_client_id();
    IF v_client_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: user client ID not found in token.';
    END IF;

    -- Verify client type and fuel order usage
    SELECT client_type, fuel_order_usage 
    INTO v_client_type, v_fuel_order_usage
    FROM public.trucking_hero_client
    WHERE id = v_client_id;

    IF v_client_type IS DISTINCT FROM 'Contractor'::public.trucking_hero_client_type_enum THEN
        RAISE EXCEPTION 'Fuel orders are only available for Contractor clients.';
    END IF;

    IF v_fuel_order_usage = 'Disabled'::public.feature_usage_enum THEN
        RAISE EXCEPTION 'Fuel orders are disabled for this client.';
    END IF;

    -- Look up system FUEL expense type
    SELECT id INTO v_fuel_type_id
    FROM public.expense_type
    WHERE trucking_hero_client_id = v_client_id AND system_code = 'FUEL'
    LIMIT 1;

    IF v_fuel_type_id IS NULL THEN
        RAISE EXCEPTION 'Fuel expense type not configured for client.';
    END IF;

    -- Parse payload
    v_id := (p_payload->>'id')::UUID;
    v_expense_date := COALESCE((p_payload->>'expense_date')::DATE, CURRENT_DATE);
    v_payment_method := COALESCE((p_payload->>'payment_method')::public.payment_method_enum, 'Account'::public.payment_method_enum);
    v_location_id := (p_payload->>'location_id')::UUID;
    v_truck_id := (p_payload->>'truck_id')::UUID;
    v_driver_id := (p_payload->>'driver_id')::UUID;
    v_supplier_order_number := NULLIF(TRIM(p_payload->>'supplier_order_number'), '');
    v_supplier_order_doc_url := NULLIF(TRIM(p_payload->>'supplier_order_doc_url'), '');

    IF v_location_id IS NULL THEN
        RAISE EXCEPTION 'Location is required for fuel order.';
    END IF;

    IF v_truck_id IS NULL THEN
        RAISE EXCEPTION 'Truck is required for fuel order.';
    END IF;

    -- Validate location
    SELECT lt.name INTO v_loc_type_name
    FROM public.location l
    JOIN public.location_type lt ON lt.id = l.location_type_id
    WHERE l.id = v_location_id
      AND l.trucking_hero_client_id = v_client_id
      AND l.status = 'active'
      AND lt.name IN ('Fuel - Commercial', 'Fuel - Negotiated');

    IF v_loc_type_name IS NULL THEN
        RAISE EXCEPTION 'Invalid or inactive fuel location specified.';
    END IF;

    -- Validate truck
    SELECT EXISTS (
        SELECT 1 FROM public.truck
        WHERE id = v_truck_id
          AND trucking_hero_client_id = v_client_id
          AND status = 'active'
    ) INTO v_truck_exists;

    IF NOT v_truck_exists THEN
        RAISE EXCEPTION 'Invalid or inactive truck specified.';
    END IF;

    IF v_id IS NOT NULL THEN
        -- Verify existing header
        SELECT id, expense_number, status
        INTO v_header_id, v_expense_number, v_existing_status
        FROM public.expense_header
        WHERE id = v_id
          AND trucking_hero_client_id = v_client_id
          AND is_deleted = false;

        IF v_header_id IS NULL THEN
            RAISE EXCEPTION 'Fuel order not found.';
        END IF;

        IF v_existing_status <> 'Open Order'::public.expense_status_enum THEN
            RAISE EXCEPTION 'Only open fuel orders can be updated via save_fuel_order.';
        END IF;

        -- Update header
        UPDATE public.expense_header
        SET expense_date = v_expense_date,
            payment_method = v_payment_method,
            driver_id = v_driver_id,
            supplier_order_number = v_supplier_order_number,
            supplier_order_doc_url = v_supplier_order_doc_url,
            updated_by = auth.uid(),
            updated_on = CURRENT_TIMESTAMP
        WHERE id = v_header_id;

        -- Update or insert fuel detail
        INSERT INTO public.expense_fuel_detail (
            expense_header_id, trucking_hero_client_id, location_id,
            created_by, updated_by
        ) VALUES (
            v_header_id, v_client_id, v_location_id,
            auth.uid(), auth.uid()
        )
        ON CONFLICT (expense_header_id) DO UPDATE
        SET location_id = EXCLUDED.location_id,
            updated_by = auth.uid(),
            updated_on = CURRENT_TIMESTAMP;

        -- Update expense_detail
        UPDATE public.expense_detail
        SET truck_id = v_truck_id,
            amount_incl_vat = 0.00,
            vat_rate_perc = 0.0000,
            is_deleted = false,
            updated_by = auth.uid(),
            updated_on = CURRENT_TIMESTAMP
        WHERE expense_header_id = v_header_id;

        IF NOT FOUND THEN
            INSERT INTO public.expense_detail (
                trucking_hero_client_id, expense_header_id, truck_id,
                amount_incl_vat, vat_rate_perc, created_by, updated_by
            ) VALUES (
                v_client_id, v_header_id, v_truck_id,
                0.00, 0.0000, auth.uid(), auth.uid()
            );
        END IF;
    ELSE
        -- Insert new Open Order
        INSERT INTO public.expense_header (
            trucking_hero_client_id,
            expense_type_id,
            expense_date,
            status,
            amount_incl_vat,
            vat_rate_perc,
            payment_method,
            driver_id,
            supplier_order_number,
            supplier_order_doc_url,
            has_linked_fuel_order,
            created_by,
            updated_by
        ) VALUES (
            v_client_id,
            v_fuel_type_id,
            v_expense_date,
            'Open Order'::public.expense_status_enum,
            0.00,
            0.0000,
            v_payment_method,
            v_driver_id,
            v_supplier_order_number,
            v_supplier_order_doc_url,
            false,
            auth.uid(),
            auth.uid()
        ) RETURNING id, expense_number INTO v_header_id, v_expense_number;

        -- Insert fuel detail
        INSERT INTO public.expense_fuel_detail (
            expense_header_id,
            trucking_hero_client_id,
            location_id,
            created_by,
            updated_by
        ) VALUES (
            v_header_id,
            v_client_id,
            v_location_id,
            auth.uid(),
            auth.uid()
        );

        -- Insert expense detail (single truck)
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
            v_truck_id,
            0.00,
            0.0000,
            auth.uid(),
            auth.uid()
        );
    END IF;

    RETURN jsonb_build_object(
        'id', v_header_id,
        'expense_number', v_expense_number,
        'status', 'Open Order'
    );
END;
$$;


ALTER FUNCTION "public"."save_fuel_order"("p_payload" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_expense_number_trigger"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
    IF NEW.expense_number IS NULL THEN
        NEW.expense_number := public.get_next_expense_number(NEW.trucking_hero_client_id);
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_expense_number_trigger"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_insert_audit_fields"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    system_user_id UUID := '00000000-0000-0000-0000-000000000000';
BEGIN
    IF NEW.created_by IS NULL THEN
        NEW.created_by := COALESCE(auth.uid(), system_user_id);
    END IF;

    IF NEW.updated_by IS NULL THEN
        NEW.updated_by := COALESCE(auth.uid(), system_user_id);
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_insert_audit_fields"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_load_order_number_trigger"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$ 
BEGIN 
  IF NEW.load_order_number IS NULL THEN 
    NEW.load_order_number := public.get_next_load_order_number(NEW.trucking_hero_client_id); 
  END IF; 
  RETURN NEW; 
END; $$;


ALTER FUNCTION "public"."set_load_order_number_trigger"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_load_order_stop_completed_on"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_completed = true THEN
      NEW.completed_on := COALESCE(NEW.completed_on, CURRENT_TIMESTAMP);
    ELSE
      NEW.completed_on := NULL;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.is_completed = true AND OLD.is_completed IS DISTINCT FROM NEW.is_completed THEN
      NEW.completed_on := COALESCE(NEW.completed_on, CURRENT_TIMESTAMP);
    ELSIF NEW.is_completed = false THEN
      NEW.completed_on := NULL;
    END IF;
  END IF;
  RETURN NEW;
END; $$;


ALTER FUNCTION "public"."set_load_order_stop_completed_on"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_load_order_stop_queue_updated_on"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.queue_order_number IS NOT NULL THEN
      NEW.queue_updated_on := COALESCE(NEW.queue_updated_on, CURRENT_TIMESTAMP);
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.queue_order_number IS DISTINCT FROM NEW.queue_order_number THEN
      NEW.queue_updated_on := CURRENT_TIMESTAMP;
    END IF;
  END IF;
  RETURN NEW;
END; $$;


ALTER FUNCTION "public"."set_load_order_stop_queue_updated_on"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_load_order_trip_status_updated_on"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF OLD.trip_status_id IS DISTINCT FROM NEW.trip_status_id THEN
    NEW.trip_status_updated_on := CURRENT_TIMESTAMP;
  END IF;
  RETURN NEW;
END; $$;


ALTER FUNCTION "public"."set_load_order_trip_status_updated_on"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_update_audit_fields"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    system_user_id UUID := '00000000-0000-0000-0000-000000000000';
BEGIN
    NEW.updated_on = CURRENT_TIMESTAMP;
    NEW.updated_by := COALESCE(auth.uid(), system_user_id);
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_update_audit_fields"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_on"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_on = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_updated_on"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."soft_delete_expense"("p_expense_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_client_id UUID;
    v_header_id UUID;
BEGIN
    v_client_id := public.get_jwt_user_trucking_hero_client_id();
    IF v_client_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: user client ID not found in token.';
    END IF;

    -- Verify user has permission on Contractor client
    IF NOT (public.is_jwt_user_client_contractor() AND public.has_any_role(ARRAY['sys_admin'::text, 'fin_admin'::text, 'controller'::text])) THEN
        RAISE EXCEPTION 'Forbidden: insufficient role or client type.';
    END IF;

    UPDATE public.expense_header
    SET is_deleted = true,
        updated_by = auth.uid(),
        updated_on = CURRENT_TIMESTAMP
    WHERE id = p_expense_id
      AND trucking_hero_client_id = v_client_id
      AND is_deleted = false
    RETURNING id INTO v_header_id;

    IF v_header_id IS NULL THEN
        RAISE EXCEPTION 'Expense record not found or already deleted.';
    END IF;

    RETURN true;
END;
$$;


ALTER FUNCTION "public"."soft_delete_expense"("p_expense_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trg_protect_system_fuel_expense_type"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_single_truck_scope_id UUID;
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.system_code = 'FUEL' THEN
            RAISE EXCEPTION 'Cannot delete system-managed Fuel expense type.';
        END IF;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        SELECT id INTO v_single_truck_scope_id FROM public.expense_scope WHERE name = 'Single Truck' LIMIT 1;

        IF OLD.system_code = 'FUEL' THEN
            IF NEW.system_code IS DISTINCT FROM OLD.system_code THEN
                RAISE EXCEPTION 'Cannot change system_code on system-managed Fuel expense type.';
            END IF;
            IF NEW.status IS DISTINCT FROM 'active' THEN
                RAISE EXCEPTION 'Cannot deactivate system-managed Fuel expense type.';
            END IF;
            IF NEW.expense_scope_id IS DISTINCT FROM v_single_truck_scope_id THEN
                RAISE EXCEPTION 'Cannot change scope on system-managed Fuel expense type.';
            END IF;
            IF NEW.is_driver_expense IS NOT TRUE THEN
                RAISE EXCEPTION 'Cannot unset is_driver_expense on system-managed Fuel expense type.';
            END IF;
        ELSIF OLD.system_code IS NULL AND NEW.system_code = 'FUEL' THEN
            IF NEW.status IS DISTINCT FROM 'active' OR NEW.expense_scope_id IS DISTINCT FROM v_single_truck_scope_id OR NEW.is_driver_expense IS NOT TRUE THEN
                RAISE EXCEPTION 'System-managed Fuel expense type must be active, Single Truck scope, and driver expense.';
            END IF;
        END IF;
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trg_protect_system_fuel_expense_type"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trg_provision_contractor_fuel_expense_type"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_single_truck_scope_id UUID;
    v_existing_fuel_id UUID;
BEGIN
    IF NEW.client_type = 'Contractor'::public.trucking_hero_client_type_enum THEN
        SELECT id INTO v_single_truck_scope_id FROM public.expense_scope WHERE name = 'Single Truck' LIMIT 1;

        -- Check if system_code = 'FUEL' already exists for this client
        IF NOT EXISTS (
            SELECT 1 FROM public.expense_type
            WHERE trucking_hero_client_id = NEW.id AND system_code = 'FUEL'
        ) THEN
            -- Check if case-insensitive 'Fuel' name exists
            SELECT id INTO v_existing_fuel_id
            FROM public.expense_type
            WHERE trucking_hero_client_id = NEW.id AND LOWER(name) = 'fuel'
            LIMIT 1;

            IF v_existing_fuel_id IS NOT NULL THEN
                UPDATE public.expense_type
                SET system_code = 'FUEL',
                    expense_scope_id = v_single_truck_scope_id,
                    status = 'active',
                    is_driver_expense = TRUE,
                    vat_rate_type = 'zero-rated',
                    updated_on = CURRENT_TIMESTAMP
                WHERE id = v_existing_fuel_id;
            ELSE
                INSERT INTO public.expense_type (
                    trucking_hero_client_id,
                    name,
                    system_code,
                    expense_scope_id,
                    is_driver_expense,
                    max_expense_amount,
                    expense_allocation,
                    is_copy_previous_enabled,
                    status,
                    vat_rate_type
                ) VALUES (
                    NEW.id,
                    'Fuel',
                    'FUEL',
                    v_single_truck_scope_id,
                    TRUE,
                    NULL,
                    'Same Amount per Truck',
                    FALSE,
                    'active',
                    'zero-rated'
                );
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trg_provision_contractor_fuel_expense_type"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trg_sync_location_lookup"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    -- We only care if there is actually a city provided
    IF NEW.city IS NOT NULL AND TRIM(NEW.city) != '' THEN
        INSERT INTO public.location_lookup (
            location_lookup_country_id, 
            state_province, 
            city, 
            suburb
        )
        VALUES (
            NEW.location_country_id,
            COALESCE(NEW.state_province, ''),
            TRIM(NEW.city),
            COALESCE(NEW.suburb, '')
        )
        ON CONFLICT (location_lookup_country_id, state_province, city, suburb) 
        DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trg_sync_location_lookup"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."commodity" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "name" character varying(50) NOT NULL,
    "is_weighted_commodity" boolean DEFAULT false NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."commodity" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."country" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(100) NOT NULL,
    "iso2_code" character(2) NOT NULL,
    "iso3_code" character(3) NOT NULL,
    "iso_number" character(3) NOT NULL,
    "iso_dail_prefix_number" character varying(5) NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."country" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expense_detail" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "expense_header_id" "uuid" NOT NULL,
    "truck_id" "uuid" NOT NULL,
    "amount_incl_vat" numeric(16,2) DEFAULT 0.00 NOT NULL,
    "vat_rate_perc" numeric(15,4) DEFAULT 0.0000 NOT NULL,
    "amount_excl_vat" numeric(16,2) GENERATED ALWAYS AS ("round"(("amount_incl_vat" / (1.0 + ("vat_rate_perc" / 100.0))), 2)) STORED,
    "is_deleted" boolean DEFAULT false NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT "expense_detail_amount_incl_vat_check" CHECK (("amount_incl_vat" >= (0)::numeric)),
    CONSTRAINT "expense_detail_vat_rate_perc_check" CHECK ((("vat_rate_perc" >= (0)::numeric) AND ("vat_rate_perc" <= (100)::numeric)))
);


ALTER TABLE "public"."expense_detail" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expense_fuel_detail" (
    "expense_header_id" "uuid" NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "location_id" "uuid" NOT NULL,
    "litres_pumped" numeric(16,2),
    "price_per_litre" numeric(10,2),
    "odometer_km" numeric(16,2),
    "odometer_photo_url" "text",
    "pump_photo_1_url" "text",
    "pump_photo_2_url" "text",
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT "expense_fuel_detail_litres_pumped_check" CHECK ((("litres_pumped" IS NULL) OR ("litres_pumped" > (0)::numeric))),
    CONSTRAINT "expense_fuel_detail_odometer_km_check" CHECK ((("odometer_km" IS NULL) OR ("odometer_km" > (0)::numeric))),
    CONSTRAINT "expense_fuel_detail_price_per_litre_check" CHECK ((("price_per_litre" IS NULL) OR ("price_per_litre" >= (0)::numeric)))
);


ALTER TABLE "public"."expense_fuel_detail" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expense_header" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "expense_number" bigint NOT NULL,
    "expense_type_id" "uuid" NOT NULL,
    "expense_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "status" "public"."expense_status_enum" DEFAULT 'Incomplete'::"public"."expense_status_enum" NOT NULL,
    "amount_incl_vat" numeric(16,2) DEFAULT 0.00 NOT NULL,
    "vat_rate_perc" numeric(15,4) DEFAULT 0.0000 NOT NULL,
    "amount_excl_vat" numeric(16,2) GENERATED ALWAYS AS ("round"(("amount_incl_vat" / (1.0 + ("vat_rate_perc" / 100.0))), 2)) STORED,
    "vat_amount" numeric(16,2) GENERATED ALWAYS AS (("amount_incl_vat" - "round"(("amount_incl_vat" / (1.0 + ("vat_rate_perc" / 100.0))), 2))) STORED,
    "payment_method" "public"."payment_method_enum" DEFAULT 'Account'::"public"."payment_method_enum" NOT NULL,
    "slip_doc_url" "text",
    "driver_id" "uuid",
    "supplier_order_number" character varying(100),
    "supplier_order_doc_url" "text",
    "is_docs_checked" boolean DEFAULT false NOT NULL,
    "financial_reference_number" character varying(100),
    "has_linked_fuel_order" boolean DEFAULT false NOT NULL,
    "is_deleted" boolean DEFAULT false NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT "expense_header_amount_incl_vat_check" CHECK (("amount_incl_vat" >= (0)::numeric)),
    CONSTRAINT "expense_header_vat_rate_perc_check" CHECK ((("vat_rate_perc" >= (0)::numeric) AND ("vat_rate_perc" <= (100)::numeric)))
);


ALTER TABLE "public"."expense_header" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expense_scope" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(50) NOT NULL,
    "description" "text",
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."expense_scope" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expense_type" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "name" character varying(100) NOT NULL,
    "expense_scope_id" "uuid" NOT NULL,
    "is_driver_expense" boolean DEFAULT false NOT NULL,
    "max_expense_amount" numeric(16,2),
    "expense_allocation" "public"."expense_allocation_enum" DEFAULT 'Same Amount per Truck'::"public"."expense_allocation_enum",
    "is_copy_previous_enabled" boolean DEFAULT false NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "vat_rate_type" "public"."vat_rate_type_enum" DEFAULT 'standard'::"public"."vat_rate_type_enum" NOT NULL,
    "system_code" character varying(30)
);


ALTER TABLE "public"."expense_type" OWNER TO "postgres";


COMMENT ON COLUMN "public"."expense_type"."vat_rate_type" IS 'VAT rate classification (standard, zero-rated, exempt) applicable to this expense type';



CREATE TABLE IF NOT EXISTS "public"."expense_type_truck" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "expense_type_id" "uuid" NOT NULL,
    "truck_id" "uuid" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."expense_type_truck" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."fire_extinguisher" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "name" character varying(50) NOT NULL,
    "purchased_on" "date" NOT NULL,
    "next_service_on" "date" NOT NULL,
    "fire_extinguisher_category_id" "uuid" NOT NULL,
    "size_kg" numeric(3,1) NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT "fire_extinguisher_size_kg_check" CHECK (("size_kg" = ANY (ARRAY[1.0, 1.5, 2.0, 2.5, 3.0, 4.5, 5.0, 6.0, 9.0])))
);


ALTER TABLE "public"."fire_extinguisher" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."fire_extinguisher_category" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(50) NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."fire_extinguisher_category" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."invoice_status" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(30) NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."invoice_status" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."load_order" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "master_client_id" "uuid" NOT NULL,
    "load_order_number" bigint NOT NULL,
    "load_order_status_id" "uuid" NOT NULL,
    "trip_status_id" "uuid" NOT NULL,
    "trip_status_updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    "commodity_id" "uuid" NOT NULL,
    "truck_id" "uuid",
    "load_confirmation_number" character varying(100),
    "load_confirmation_doc_url" "text",
    "truck_stop_order_doc_url" "text",
    "is_deleted" boolean DEFAULT false NOT NULL,
    "empty_pickup_weight_ton" numeric(12,3),
    "full_pickup_weight_ton" numeric(12,3),
    "net_pickup_weight_ton" numeric(12,3) GENERATED ALWAYS AS (("full_pickup_weight_ton" - "empty_pickup_weight_ton")) STORED,
    "empty_dropoff_weight_ton" numeric(12,3),
    "full_dropoff_weight_ton" numeric(12,3),
    "net_dropoff_weight_ton" numeric(12,3) GENERATED ALWAYS AS (("full_dropoff_weight_ton" - "empty_dropoff_weight_ton")) STORED,
    "load_doc_url" "text",
    "offload_doc_url" "text",
    "proof_of_delivery_number" character varying(50),
    "proof_of_delivery_doc_url" "text",
    "load_rejection_reason_id" "uuid",
    "cloned_load_order_number" bigint,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "current_stop_sequence" integer DEFAULT 1 NOT NULL,
    CONSTRAINT "chk_load_order_current_stop_sequence" CHECK (("current_stop_sequence" >= 1))
);


ALTER TABLE "public"."load_order" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."load_order_driver" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "load_order_id" "uuid" NOT NULL,
    "driver_id" "uuid" NOT NULL,
    "is_takeover_driver" boolean DEFAULT false NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."load_order_driver" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."load_order_invoice" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "load_order_id" "uuid" NOT NULL,
    "invoice_number" character varying(100),
    "invoice_date" "date",
    "invoice_status_id" "uuid" NOT NULL,
    "is_documents_checked" boolean DEFAULT false NOT NULL,
    "is_physical_docs_received" boolean DEFAULT false NOT NULL,
    "invoice_sent_date" "date",
    "invoice_paid_date" "date",
    "weight_invoiced_ton" numeric(12,3),
    "price_per_ton_excl_vat" numeric(12,3),
    "invoice_amount_excl_vat" numeric(12,3) GENERATED ALWAYS AS (("weight_invoiced_ton" * "price_per_ton_excl_vat")) STORED,
    "vat_rate_perc" numeric(15,4) DEFAULT 15.0000 NOT NULL,
    "vat_amount" numeric(12,3) GENERATED ALWAYS AS ((("weight_invoiced_ton" * "price_per_ton_excl_vat") * ("vat_rate_perc" / 100.00))) STORED,
    "invoiced_amount_incl_vat" numeric(12,3) GENERATED ALWAYS AS ((("weight_invoiced_ton" * "price_per_ton_excl_vat") * (1.00 + ("vat_rate_perc" / 100.00)))) STORED,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."load_order_invoice" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."load_order_message" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "load_order_id" "uuid" NOT NULL,
    "sender_user_id" "uuid" NOT NULL,
    "message_text" "text" NOT NULL,
    "is_acknowledged" boolean DEFAULT false NOT NULL,
    "acknowledged_by" "uuid",
    "acknowledged_on" timestamp with time zone,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."load_order_message" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."load_order_status" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(30) NOT NULL,
    "description" "text",
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."load_order_status" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."load_order_stop" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "load_order_id" "uuid" NOT NULL,
    "stop_type_id" "uuid" NOT NULL,
    "location_id" "uuid" NOT NULL,
    "location_sequence_number" integer NOT NULL,
    "scheduled_date" "date",
    "scheduled_time" time without time zone,
    "alternative_route_url" "text",
    "odometer_km" numeric(15,2),
    "odometer_photo_url" "text",
    "queue_order_number" integer,
    "queue_updated_on" timestamp with time zone,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "is_completed" boolean DEFAULT false NOT NULL,
    "completed_on" timestamp with time zone
);


ALTER TABLE "public"."load_order_stop" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."load_order_weight_variance_view" WITH ("security_invoker"='true') AS
 SELECT "id" AS "load_order_id",
    "trucking_hero_client_id",
    "load_order_number",
    "truck_id",
    "commodity_id",
    "net_pickup_weight_ton",
    "net_dropoff_weight_ton",
    "abs"((COALESCE("net_pickup_weight_ton", 0.000) - COALESCE("net_dropoff_weight_ton", 0.000))) AS "weight_variance_ton",
        CASE
            WHEN (COALESCE("net_pickup_weight_ton", (0)::numeric) > (0)::numeric) THEN (("abs"((COALESCE("net_pickup_weight_ton", (0)::numeric) - COALESCE("net_dropoff_weight_ton", (0)::numeric))) / "net_pickup_weight_ton") * 100.0)
            ELSE 0.00
        END AS "weight_variance_perc",
    COALESCE(("public"."get_parameter_value"("trucking_hero_client_id", 'WEIGHT_PERC_VARIANCE_THRESHOLD_TONS'::character varying))::numeric, 0.00) AS "tenant_variance_threshold_perc",
        CASE
            WHEN (("net_pickup_weight_ton" IS NOT NULL) AND ("net_dropoff_weight_ton" IS NOT NULL) AND ("net_pickup_weight_ton" > (0)::numeric) AND ((("abs"(("net_pickup_weight_ton" - "net_dropoff_weight_ton")) / "net_pickup_weight_ton") * 100.0) >= COALESCE(("public"."get_parameter_value"("trucking_hero_client_id", 'WEIGHT_PERC_VARIANCE_THRESHOLD_TONS'::character varying))::numeric, 0.00))) THEN true
            ELSE false
        END AS "has_weight_variance_flag"
   FROM "public"."load_order" "lo"
  WHERE ("is_deleted" = false);


ALTER VIEW "public"."load_order_weight_variance_view" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."load_rejection_reason" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "reason" character varying(50) NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."load_rejection_reason" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."location" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "name" character varying(100) NOT NULL,
    "location_type_id" "uuid" NOT NULL,
    "has_weight_scale" boolean DEFAULT false NOT NULL,
    "coordinates" "extensions"."geography"(Point,4326) NOT NULL,
    "location_country_id" "uuid" NOT NULL,
    "address_line_1" character varying(255),
    "address_line_2" character varying(255),
    "suburb" character varying(150),
    "city" character varying(150) NOT NULL,
    "state_province" character varying(150),
    "postal_code" character varying(10),
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."location" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."location_fuel_price" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "location_id" "uuid" NOT NULL,
    "effective_start_date" "date" NOT NULL,
    "effective_end_date" "date" NOT NULL,
    "price_rand_litre" numeric(10,2) NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."location_fuel_price" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."location_lookup" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "location_lookup_country_id" "uuid" NOT NULL,
    "state_province" character varying(150) DEFAULT ''::character varying NOT NULL,
    "city" character varying(150) NOT NULL,
    "suburb" character varying(150) DEFAULT ''::character varying NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."location_lookup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."location_type" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(150) NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."location_type" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."master_client" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(255) NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid" NOT NULL,
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL
);


ALTER TABLE "public"."master_client" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parameter" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parameter_category_id" "uuid" NOT NULL,
    "code" character varying(100) NOT NULL,
    "name" character varying(150) NOT NULL,
    "description" "text",
    "value_type" character varying(20) DEFAULT 'string'::character varying NOT NULL,
    "default_value" "text" DEFAULT '0'::"text" NOT NULL,
    "is_encrypted" boolean DEFAULT false NOT NULL,
    "is_tenant_editable" boolean DEFAULT true NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT "parameter_value_type_check" CHECK ((("value_type")::"text" = ANY ((ARRAY['string'::character varying, 'number'::character varying, 'boolean'::character varying, 'json'::character varying])::"text"[])))
);


ALTER TABLE "public"."parameter" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parameter_category" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" character varying(50) NOT NULL,
    "name" character varying(100) NOT NULL,
    "description" "text",
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."parameter_category" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."service_interval_category" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(50) NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."service_interval_category" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."time_zone" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" character varying(10) NOT NULL,
    "name" character varying(255) NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid" NOT NULL,
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL
);


ALTER TABLE "public"."time_zone" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trailer" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "name" character varying(50) NOT NULL,
    "registration_number" character varying(25) NOT NULL,
    "vin_number" character varying(25),
    "license_expiry_on" "date" NOT NULL,
    "service_interval_category" "uuid" NOT NULL,
    "service_interval" numeric,
    "last_serviced_on" "date",
    "last_service_odometer_km" numeric,
    "make" character varying(50),
    "type" character varying(50),
    "payload_ton" numeric(6,3),
    "payload_m3" numeric(8,3),
    "trailer_photo_doc_url" "text",
    "registration_photo_doc_url" "text",
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."trailer" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_status" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(50) NOT NULL,
    "description" "text",
    "display_order" integer DEFAULT 1 NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."trip_status" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_stop_type" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" character varying(20) NOT NULL,
    "name" character varying(30) NOT NULL,
    "description" character varying(100),
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."trip_stop_type" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."truck" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "name" character varying(50) NOT NULL,
    "registration_number" character varying(25) NOT NULL,
    "vin_number" character varying(25) NOT NULL,
    "license_expiry_on" "date" NOT NULL,
    "service_interval_km" numeric(15,2) NOT NULL,
    "service_interval_months" numeric(3,0),
    "last_serviced_on" "date" NOT NULL,
    "next_service_on" "date",
    "last_service_odometer_km" numeric(16,2) NOT NULL,
    "next_service_km" numeric(16,2),
    "make" character varying(50),
    "model" character varying(50),
    "max_weight_ton" numeric(6,3) NOT NULL,
    "payload_ton" numeric(6,3),
    "payload_m3" numeric(8,3),
    "fuel_tank_capacity_litre" numeric(16,2) NOT NULL,
    "max_range_per_tank_km" numeric(8,2) NOT NULL,
    "has_cameras_onboard" boolean DEFAULT false NOT NULL,
    "maintenance_plan_expiry_on" "date",
    "warranty_expiry_on" "date",
    "warranty_expiry_km" numeric(16,2),
    "truck_photo_doc_url" "text",
    "registration_photo_doc_url" "text",
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."truck" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."truck_current_load_view" WITH ("security_invoker"='true') AS
 WITH "ranked_active_loads" AS (
         SELECT "lo"."id" AS "load_order_id",
            "lo"."trucking_hero_client_id",
            "lo"."truck_id",
            "lo"."load_order_number",
            "row_number"() OVER (PARTITION BY "lo"."trucking_hero_client_id", "lo"."truck_id" ORDER BY (("ts"."name")::"text" = 'Trip not started'::"text"), "lo"."load_order_number") AS "rank_index"
           FROM ("public"."load_order" "lo"
             JOIN "public"."trip_status" "ts" ON (("lo"."trip_status_id" = "ts"."id")))
          WHERE (("lo"."truck_id" IS NOT NULL) AND ("lo"."is_deleted" = false) AND (("ts"."name")::"text" <> 'Done with trip'::"text"))
        )
 SELECT "load_order_id",
    "trucking_hero_client_id",
    "truck_id",
    "load_order_number",
    ("rank_index" = 1) AS "is_current_load"
   FROM "ranked_active_loads";


ALTER VIEW "public"."truck_current_load_view" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."truck_fire_extinguisher" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "truck_id" "uuid" NOT NULL,
    "fire_extinguisher_id" "uuid" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."truck_fire_extinguisher" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."truck_trailer" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "truck_id" "uuid" NOT NULL,
    "trailer_id" "uuid" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."truck_trailer" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trucking_hero_client" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(255) NOT NULL,
    "time_zone_id" "uuid",
    "status" "public"."client_status_enum" DEFAULT 'trial'::"public"."client_status_enum" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid" NOT NULL,
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "client_type" "public"."trucking_hero_client_type_enum" DEFAULT 'Contractor'::"public"."trucking_hero_client_type_enum" NOT NULL,
    "suffix" character varying(4) NOT NULL,
    "administrative_ind" boolean DEFAULT false NOT NULL,
    "use_invoice_module_ind" boolean DEFAULT true NOT NULL,
    "fuel_order_usage" "public"."feature_usage_enum" DEFAULT 'Required'::"public"."feature_usage_enum" NOT NULL
);


ALTER TABLE "public"."trucking_hero_client" OWNER TO "postgres";


COMMENT ON COLUMN "public"."trucking_hero_client"."administrative_ind" IS 'Allow a Trucking Hero Client to manage other Trucking Hero clients';



COMMENT ON COLUMN "public"."trucking_hero_client"."use_invoice_module_ind" IS 'Indicates whether the tenant has access to and makes use of the application invoice module';



COMMENT ON COLUMN "public"."trucking_hero_client"."fuel_order_usage" IS 'Determines how the tenant uses Fuel Orders (Required, Optional, Disabled) and whether Fuel Orders are mandatory before capturing driver fuel expenses';



CREATE TABLE IF NOT EXISTS "public"."trucking_hero_client_client" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "master_client_id" "uuid" NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid" NOT NULL,
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "master_client_permission" "public"."trucking_hero_client_master_permission_enum" DEFAULT 'none'::"public"."trucking_hero_client_master_permission_enum" NOT NULL,
    "status" "public"."record_status_enum" DEFAULT 'active'::"public"."record_status_enum" NOT NULL
);


ALTER TABLE "public"."trucking_hero_client_client" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trucking_hero_client_parameter" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "parameter_id" "uuid" NOT NULL,
    "value" "text" NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."trucking_hero_client_parameter" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trucking_hero_user" (
    "id" "uuid" NOT NULL,
    "trucking_hero_client_id" "uuid" NOT NULL,
    "username" character varying(255) NOT NULL,
    "first_name" character varying(255),
    "last_name" character varying(255),
    "email" character varying(255),
    "mobile_phone" character varying(20),
    "secondary_phone" character varying(20),
    "status" "public"."user_status_enum" DEFAULT 'active'::"public"."user_status_enum" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid" NOT NULL,
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "drivers_license_expiry_date" "date",
    "prdp_expiry_date" "date",
    "prdp_license_photo_doc_url" "text"
);


ALTER TABLE "public"."trucking_hero_user" OWNER TO "postgres";


COMMENT ON COLUMN "public"."trucking_hero_user"."drivers_license_expiry_date" IS 'Expiry date of the driver''s license';



COMMENT ON COLUMN "public"."trucking_hero_user"."prdp_expiry_date" IS 'Expiry date of the Professional Driving Permit (PrDP)';



COMMENT ON COLUMN "public"."trucking_hero_user"."prdp_license_photo_doc_url" IS 'URL to the stored photo of the PrDP license';



CREATE TABLE IF NOT EXISTS "public"."trucking_hero_user_role" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trucking_hero_user_id" "uuid" NOT NULL,
    "app_role" "public"."app_role_enum" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid" NOT NULL,
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE "public"."trucking_hero_user_role" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."vat_rate" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "country_id" "uuid" NOT NULL,
    "vat_rate_type" "public"."vat_rate_type_enum" DEFAULT 'standard'::"public"."vat_rate_type_enum" NOT NULL,
    "effective_start_date" "date" NOT NULL,
    "effective_end_date" "date" NOT NULL,
    "vat_rate_perc" numeric(15,4) NOT NULL,
    "created_by" "uuid",
    "created_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updated_by" "uuid",
    "updated_on" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT "chk_vat_rate_dates" CHECK (("effective_start_date" <= "effective_end_date")),
    CONSTRAINT "chk_vat_rate_perc" CHECK ((("vat_rate_perc" >= (0)::numeric) AND ("vat_rate_perc" <= (100)::numeric)))
);


ALTER TABLE "public"."vat_rate" OWNER TO "postgres";


ALTER TABLE ONLY "public"."commodity"
    ADD CONSTRAINT "commodity_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."country"
    ADD CONSTRAINT "country_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."location_fuel_price"
    ADD CONSTRAINT "exclude_overlapping_fuel_prices" EXCLUDE USING "gist" ("location_id" WITH =, "daterange"("effective_start_date", "effective_end_date", '[]'::"text") WITH &&);



ALTER TABLE ONLY "public"."expense_detail"
    ADD CONSTRAINT "expense_detail_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expense_fuel_detail"
    ADD CONSTRAINT "expense_fuel_detail_pkey" PRIMARY KEY ("expense_header_id");



ALTER TABLE ONLY "public"."expense_header"
    ADD CONSTRAINT "expense_header_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expense_scope"
    ADD CONSTRAINT "expense_scope_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expense_type"
    ADD CONSTRAINT "expense_type_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expense_type_truck"
    ADD CONSTRAINT "expense_type_truck_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."fire_extinguisher_category"
    ADD CONSTRAINT "fire_extinguisher_category_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."fire_extinguisher"
    ADD CONSTRAINT "fire_extinguisher_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."invoice_status"
    ADD CONSTRAINT "invoice_status_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."load_order_driver"
    ADD CONSTRAINT "load_order_driver_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."load_order_invoice"
    ADD CONSTRAINT "load_order_invoice_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."load_order_message"
    ADD CONSTRAINT "load_order_message_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."load_order"
    ADD CONSTRAINT "load_order_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."load_order_status"
    ADD CONSTRAINT "load_order_status_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."load_order_stop"
    ADD CONSTRAINT "load_order_stop_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."load_rejection_reason"
    ADD CONSTRAINT "load_rejection_reason_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."location_fuel_price"
    ADD CONSTRAINT "location_fuel_price_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."location_lookup"
    ADD CONSTRAINT "location_lookup_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."location"
    ADD CONSTRAINT "location_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."location_type"
    ADD CONSTRAINT "location_type_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."master_client"
    ADD CONSTRAINT "master_client_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."vat_rate"
    ADD CONSTRAINT "no_overlapping_vat_rate_periods" EXCLUDE USING "gist" ("country_id" WITH =, "vat_rate_type" WITH =, "daterange"("effective_start_date", "effective_end_date", '[]'::"text") WITH &&);



ALTER TABLE ONLY "public"."parameter_category"
    ADD CONSTRAINT "parameter_category_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parameter"
    ADD CONSTRAINT "parameter_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."service_interval_category"
    ADD CONSTRAINT "service_interval_category_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."time_zone"
    ADD CONSTRAINT "time_zone_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."time_zone"
    ADD CONSTRAINT "time_zone_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trailer"
    ADD CONSTRAINT "trailer_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_status"
    ADD CONSTRAINT "trip_status_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_stop_type"
    ADD CONSTRAINT "trip_stop_type_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."truck_fire_extinguisher"
    ADD CONSTRAINT "truck_fire_extinguisher_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."truck"
    ADD CONSTRAINT "truck_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."truck_trailer"
    ADD CONSTRAINT "truck_trailer_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trucking_hero_client_client"
    ADD CONSTRAINT "trucking_hero_client_client_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trucking_hero_client_parameter"
    ADD CONSTRAINT "trucking_hero_client_parameter_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trucking_hero_client"
    ADD CONSTRAINT "trucking_hero_client_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trucking_hero_user"
    ADD CONSTRAINT "trucking_hero_user_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trucking_hero_user_role"
    ADD CONSTRAINT "trucking_hero_user_role_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trucking_hero_user"
    ADD CONSTRAINT "trucking_hero_user_username_key" UNIQUE ("username");



ALTER TABLE ONLY "public"."location_lookup"
    ADD CONSTRAINT "uq_captured_location" UNIQUE ("location_lookup_country_id", "state_province", "city", "suburb");



ALTER TABLE ONLY "public"."load_order_invoice"
    ADD CONSTRAINT "uq_client_invoice_number" UNIQUE ("trucking_hero_client_id", "invoice_number");



ALTER TABLE ONLY "public"."trucking_hero_client_parameter"
    ADD CONSTRAINT "uq_client_parameter" UNIQUE ("trucking_hero_client_id", "parameter_id");



ALTER TABLE ONLY "public"."commodity"
    ADD CONSTRAINT "uq_commodity_client" UNIQUE ("trucking_hero_client_id", "name");



ALTER TABLE ONLY "public"."country"
    ADD CONSTRAINT "uq_country_iso2" UNIQUE ("iso2_code");



ALTER TABLE ONLY "public"."expense_header"
    ADD CONSTRAINT "uq_expense_header_client_num" UNIQUE ("trucking_hero_client_id", "expense_number");



ALTER TABLE ONLY "public"."expense_scope"
    ADD CONSTRAINT "uq_expense_scope_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."expense_type"
    ADD CONSTRAINT "uq_expense_type_client" UNIQUE ("trucking_hero_client_id", "name");



ALTER TABLE ONLY "public"."expense_type_truck"
    ADD CONSTRAINT "uq_expense_type_truck" UNIQUE ("expense_type_id", "truck_id");



ALTER TABLE ONLY "public"."fire_extinguisher_category"
    ADD CONSTRAINT "uq_fire_extinguisher_category_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."fire_extinguisher"
    ADD CONSTRAINT "uq_fireextinguisher_client" UNIQUE ("trucking_hero_client_id", "name");



ALTER TABLE ONLY "public"."invoice_status"
    ADD CONSTRAINT "uq_invoice_status_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."load_order"
    ADD CONSTRAINT "uq_load_order_client" UNIQUE ("trucking_hero_client_id", "load_order_number");



ALTER TABLE ONLY "public"."load_order_invoice"
    ADD CONSTRAINT "uq_load_order_invoice_load_order" UNIQUE ("load_order_id");



ALTER TABLE ONLY "public"."load_order_status"
    ADD CONSTRAINT "uq_load_order_status_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."load_rejection_reason"
    ADD CONSTRAINT "uq_load_rejection_reason_client_reason" UNIQUE ("trucking_hero_client_id", "reason");



ALTER TABLE ONLY "public"."location"
    ADD CONSTRAINT "uq_location_client" UNIQUE ("trucking_hero_client_id", "name");



ALTER TABLE ONLY "public"."location_type"
    ADD CONSTRAINT "uq_location_type_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."master_client"
    ADD CONSTRAINT "uq_master_client_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."trucking_hero_client_client"
    ADD CONSTRAINT "uq_master_trucking_hero_client" UNIQUE ("master_client_id", "trucking_hero_client_id");



ALTER TABLE ONLY "public"."parameter_category"
    ADD CONSTRAINT "uq_parameter_category_code" UNIQUE ("code");



ALTER TABLE ONLY "public"."parameter"
    ADD CONSTRAINT "uq_parameter_code" UNIQUE ("code");



ALTER TABLE ONLY "public"."service_interval_category"
    ADD CONSTRAINT "uq_service_interval_category_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."trailer"
    ADD CONSTRAINT "uq_trailer_client" UNIQUE ("trucking_hero_client_id", "name");



ALTER TABLE ONLY "public"."trip_status"
    ADD CONSTRAINT "uq_trip_status_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."trip_stop_type"
    ADD CONSTRAINT "uq_trip_stop_type_code" UNIQUE ("code");



ALTER TABLE ONLY "public"."trip_stop_type"
    ADD CONSTRAINT "uq_trip_stop_type_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."truck"
    ADD CONSTRAINT "uq_truck_client" UNIQUE ("trucking_hero_client_id", "name");



ALTER TABLE ONLY "public"."truck_fire_extinguisher"
    ADD CONSTRAINT "uq_truck_fire_extinguisher" UNIQUE ("fire_extinguisher_id");



ALTER TABLE ONLY "public"."truck_trailer"
    ADD CONSTRAINT "uq_truck_trailer" UNIQUE ("trailer_id");



ALTER TABLE ONLY "public"."trucking_hero_client"
    ADD CONSTRAINT "uq_trucking_hero_client_name" UNIQUE ("name");



ALTER TABLE ONLY "public"."trucking_hero_client"
    ADD CONSTRAINT "uq_trucking_hero_client_suffix" UNIQUE ("suffix");



ALTER TABLE ONLY "public"."trucking_hero_user_role"
    ADD CONSTRAINT "uq_trucking_hero_user_role" UNIQUE ("trucking_hero_user_id", "app_role");



ALTER TABLE ONLY "public"."vat_rate"
    ADD CONSTRAINT "vat_rate_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_client_parameter_client_id" ON "public"."trucking_hero_client_parameter" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_client_parameter_param_id" ON "public"."trucking_hero_client_parameter" USING "btree" ("parameter_id");



CREATE INDEX "idx_commodity_client" ON "public"."commodity" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_country_name" ON "public"."country" USING "btree" ("name");



CREATE INDEX "idx_expense_detail_client" ON "public"."expense_detail" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_expense_detail_header" ON "public"."expense_detail" USING "btree" ("expense_header_id");



CREATE INDEX "idx_expense_detail_truck" ON "public"."expense_detail" USING "btree" ("truck_id");



CREATE INDEX "idx_expense_fuel_detail_client" ON "public"."expense_fuel_detail" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_expense_fuel_detail_location" ON "public"."expense_fuel_detail" USING "btree" ("location_id");



CREATE INDEX "idx_expense_header_client_date" ON "public"."expense_header" USING "btree" ("trucking_hero_client_id", "expense_date");



CREATE INDEX "idx_expense_header_client_status" ON "public"."expense_header" USING "btree" ("trucking_hero_client_id", "status");



CREATE INDEX "idx_expense_header_driver" ON "public"."expense_header" USING "btree" ("driver_id");



CREATE INDEX "idx_expense_header_type" ON "public"."expense_header" USING "btree" ("expense_type_id");



CREATE INDEX "idx_expense_scope_name" ON "public"."expense_scope" USING "btree" ("name");



CREATE INDEX "idx_expense_type_client" ON "public"."expense_type" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_expense_type_scope" ON "public"."expense_type" USING "btree" ("expense_scope_id");



CREATE INDEX "idx_expense_type_truck_expense" ON "public"."expense_type_truck" USING "btree" ("expense_type_id");



CREATE INDEX "idx_expense_type_truck_truck" ON "public"."expense_type_truck" USING "btree" ("truck_id");



CREATE INDEX "idx_fire_extinguisher_category" ON "public"."fire_extinguisher" USING "btree" ("fire_extinguisher_category_id");



CREATE INDEX "idx_fire_extinguisher_category_name" ON "public"."fire_extinguisher_category" USING "btree" ("name");



CREATE INDEX "idx_fire_extinguisher_client" ON "public"."fire_extinguisher" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_invoice_status_status" ON "public"."invoice_status" USING "btree" ("status");



CREATE INDEX "idx_load_order_active_truck" ON "public"."load_order" USING "btree" ("trucking_hero_client_id", "truck_id") WHERE ("is_deleted" = false);



CREATE INDEX "idx_load_order_client" ON "public"."load_order" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_load_order_cloned_num" ON "public"."load_order" USING "btree" ("cloned_load_order_number");



CREATE INDEX "idx_load_order_commodity" ON "public"."load_order" USING "btree" ("commodity_id");



CREATE INDEX "idx_load_order_driver_client" ON "public"."load_order_driver" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_load_order_driver_driver" ON "public"."load_order_driver" USING "btree" ("driver_id");



CREATE INDEX "idx_load_order_driver_load" ON "public"."load_order_driver" USING "btree" ("load_order_id");



CREATE INDEX "idx_load_order_invoice_client" ON "public"."load_order_invoice" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_load_order_invoice_load" ON "public"."load_order_invoice" USING "btree" ("load_order_id");



CREATE INDEX "idx_load_order_invoice_status" ON "public"."load_order_invoice" USING "btree" ("invoice_status_id");



CREATE INDEX "idx_load_order_master_client" ON "public"."load_order" USING "btree" ("master_client_id");



CREATE INDEX "idx_load_order_message_ack" ON "public"."load_order_message" USING "btree" ("is_acknowledged");



CREATE INDEX "idx_load_order_message_client" ON "public"."load_order_message" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_load_order_message_load" ON "public"."load_order_message" USING "btree" ("load_order_id");



CREATE INDEX "idx_load_order_message_sender" ON "public"."load_order_message" USING "btree" ("sender_user_id");



CREATE INDEX "idx_load_order_rejection_reason" ON "public"."load_order" USING "btree" ("load_rejection_reason_id");



CREATE INDEX "idx_load_order_status" ON "public"."load_order" USING "btree" ("load_order_status_id");



CREATE INDEX "idx_load_order_status_status" ON "public"."load_order_status" USING "btree" ("status");



CREATE INDEX "idx_load_order_stop_client" ON "public"."load_order_stop" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_load_order_stop_completed" ON "public"."load_order_stop" USING "btree" ("load_order_id", "is_completed");



CREATE INDEX "idx_load_order_stop_load" ON "public"."load_order_stop" USING "btree" ("load_order_id");



CREATE INDEX "idx_load_order_stop_location" ON "public"."load_order_stop" USING "btree" ("location_id");



CREATE INDEX "idx_load_order_stop_seq" ON "public"."load_order_stop" USING "btree" ("load_order_id", "location_sequence_number");



CREATE INDEX "idx_load_order_stop_type" ON "public"."load_order_stop" USING "btree" ("stop_type_id");



CREATE INDEX "idx_load_order_trip_status" ON "public"."load_order" USING "btree" ("trip_status_id");



CREATE INDEX "idx_load_order_truck" ON "public"."load_order" USING "btree" ("truck_id");



CREATE INDEX "idx_load_rejection_reason_client" ON "public"."load_rejection_reason" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_location_client" ON "public"."location" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_location_coordinates" ON "public"."location" USING "gist" ("coordinates");



CREATE INDEX "idx_location_country" ON "public"."location" USING "btree" ("location_country_id");



CREATE INDEX "idx_location_fuel_price_location" ON "public"."location_fuel_price" USING "btree" ("location_id");



CREATE INDEX "idx_location_type" ON "public"."location" USING "btree" ("location_type_id");



CREATE INDEX "idx_location_type_name" ON "public"."location_type" USING "btree" ("name");



CREATE INDEX "idx_lookup_city_trgm" ON "public"."location_lookup" USING "gin" ("city" "public"."gin_trgm_ops");



CREATE INDEX "idx_lookup_state_province_trgm" ON "public"."location_lookup" USING "gin" ("state_province" "public"."gin_trgm_ops");



CREATE INDEX "idx_lookup_suburb_trgm" ON "public"."location_lookup" USING "gin" ("suburb" "public"."gin_trgm_ops");



CREATE INDEX "idx_parameter_category_id" ON "public"."parameter" USING "btree" ("parameter_category_id");



CREATE INDEX "idx_parameter_code_status" ON "public"."parameter" USING "btree" ("code", "status");



CREATE INDEX "idx_service_interval_category_name" ON "public"."service_interval_category" USING "btree" ("name");



CREATE INDEX "idx_trailer_client" ON "public"."trailer" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_trailer_service_interval_category" ON "public"."trailer" USING "btree" ("service_interval_category");



CREATE INDEX "idx_trip_status_order" ON "public"."trip_status" USING "btree" ("display_order");



CREATE INDEX "idx_trip_status_status" ON "public"."trip_status" USING "btree" ("status");



CREATE INDEX "idx_trip_stop_type_status" ON "public"."trip_stop_type" USING "btree" ("status");



CREATE INDEX "idx_truck_client" ON "public"."truck" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_truck_fe_fe" ON "public"."truck_fire_extinguisher" USING "btree" ("fire_extinguisher_id");



CREATE INDEX "idx_truck_fe_truck" ON "public"."truck_fire_extinguisher" USING "btree" ("truck_id");



CREATE INDEX "idx_truck_make" ON "public"."truck" USING "btree" ("make");



CREATE INDEX "idx_truck_status" ON "public"."truck" USING "btree" ("status");



CREATE INDEX "idx_truck_trailer_trailer" ON "public"."truck_trailer" USING "btree" ("trailer_id");



CREATE INDEX "idx_truck_trailer_truck" ON "public"."truck_trailer" USING "btree" ("truck_id");



CREATE INDEX "idx_trucking_hero_client_tz" ON "public"."trucking_hero_client" USING "btree" ("time_zone_id");



CREATE INDEX "idx_trucking_hero_user_trucking_hero_client" ON "public"."trucking_hero_user" USING "btree" ("trucking_hero_client_id");



CREATE INDEX "idx_vat_rate_country_id" ON "public"."vat_rate" USING "btree" ("country_id");



CREATE INDEX "idx_vat_rate_effective_dates" ON "public"."vat_rate" USING "btree" ("effective_start_date", "effective_end_date");



CREATE UNIQUE INDEX "uq_expense_type_system_code" ON "public"."expense_type" USING "btree" ("trucking_hero_client_id", "system_code") WHERE ("system_code" IS NOT NULL);



CREATE OR REPLACE TRIGGER "trg_afr_insert_update_location" AFTER INSERT OR UPDATE OF "location_country_id", "state_province", "city", "suburb" ON "public"."location" FOR EACH ROW EXECUTE FUNCTION "public"."trg_sync_location_lookup"();



CREATE OR REPLACE TRIGGER "trg_aft_ins_upd_client_fuel_expense_type" AFTER INSERT OR UPDATE OF "client_type" ON "public"."trucking_hero_client" FOR EACH ROW EXECUTE FUNCTION "public"."trg_provision_contractor_fuel_expense_type"();



CREATE OR REPLACE TRIGGER "trg_aft_upd_expense_header_soft_delete" AFTER UPDATE OF "is_deleted" ON "public"."expense_header" FOR EACH ROW EXECUTE FUNCTION "public"."cascade_expense_header_soft_delete"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_client_parameter" BEFORE INSERT ON "public"."trucking_hero_client_parameter" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_commodity" BEFORE INSERT ON "public"."commodity" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_country" BEFORE INSERT ON "public"."country" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_expense_detail" BEFORE INSERT ON "public"."expense_detail" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_expense_fuel_detail" BEFORE INSERT ON "public"."expense_fuel_detail" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_expense_header" BEFORE INSERT ON "public"."expense_header" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_expense_scope" BEFORE INSERT ON "public"."expense_scope" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_expense_type" BEFORE INSERT ON "public"."expense_type" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_expense_type_truck" BEFORE INSERT ON "public"."expense_type_truck" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_fire_extinguisher" BEFORE INSERT ON "public"."fire_extinguisher" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_fire_extinguisher_category" BEFORE INSERT ON "public"."fire_extinguisher_category" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_invoice_status" BEFORE INSERT ON "public"."invoice_status" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_load_order" BEFORE INSERT ON "public"."load_order" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_load_order_driver" BEFORE INSERT ON "public"."load_order_driver" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_load_order_invoice" BEFORE INSERT ON "public"."load_order_invoice" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_load_order_message" BEFORE INSERT ON "public"."load_order_message" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_load_order_status" BEFORE INSERT ON "public"."load_order_status" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_load_order_stop" BEFORE INSERT ON "public"."load_order_stop" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_load_rejection_reason" BEFORE INSERT ON "public"."load_rejection_reason" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_location" BEFORE INSERT ON "public"."location" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_location_fuel_price" BEFORE INSERT ON "public"."location_fuel_price" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_location_lookup" BEFORE INSERT ON "public"."location_lookup" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_location_type" BEFORE INSERT ON "public"."location_type" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_master_client" BEFORE INSERT ON "public"."master_client" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_parameter" BEFORE INSERT ON "public"."parameter" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_parameter_category" BEFORE INSERT ON "public"."parameter_category" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_service_interval_category" BEFORE INSERT ON "public"."service_interval_category" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_set_expense_number" BEFORE INSERT ON "public"."expense_header" FOR EACH ROW EXECUTE FUNCTION "public"."set_expense_number_trigger"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_set_load_order_number" BEFORE INSERT ON "public"."load_order" FOR EACH ROW EXECUTE FUNCTION "public"."set_load_order_number_trigger"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_time_zone" BEFORE INSERT ON "public"."time_zone" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_trailer" BEFORE INSERT ON "public"."trailer" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_trg_bfr_ins_trucking_hero_client_client" BEFORE INSERT ON "public"."trucking_hero_client_client" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_trip_status" BEFORE INSERT ON "public"."trip_status" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_trip_stop_type" BEFORE INSERT ON "public"."trip_stop_type" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_truck" BEFORE INSERT ON "public"."truck" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_truck_fire_extinguisher" BEFORE INSERT ON "public"."truck_fire_extinguisher" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_truck_trailer" BEFORE INSERT ON "public"."truck_trailer" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_trucking_hero_client" BEFORE INSERT ON "public"."trucking_hero_client" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_trucking_hero_user_role" BEFORE INSERT ON "public"."trucking_hero_user_role" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_upd_client_parameter_editable" BEFORE INSERT OR UPDATE ON "public"."trucking_hero_client_parameter" FOR EACH ROW EXECUTE FUNCTION "public"."check_parameter_tenant_editable"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_upd_load_order_stop_completed_on" BEFORE INSERT OR UPDATE ON "public"."load_order_stop" FOR EACH ROW EXECUTE FUNCTION "public"."set_load_order_stop_completed_on"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_upd_load_order_stop_queue_time" BEFORE INSERT OR UPDATE ON "public"."load_order_stop" FOR EACH ROW EXECUTE FUNCTION "public"."set_load_order_stop_queue_updated_on"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_upd_trucking_hero_user_username" BEFORE INSERT OR UPDATE OF "first_name", "last_name", "username" ON "public"."trucking_hero_user" FOR EACH ROW EXECUTE FUNCTION "public"."generate_trucking_hero_username"();



CREATE OR REPLACE TRIGGER "trg_bfr_ins_vat_rate" BEFORE INSERT ON "public"."vat_rate" FOR EACH ROW EXECUTE FUNCTION "public"."set_insert_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_client_parameter" BEFORE UPDATE ON "public"."trucking_hero_client_parameter" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_commodity" BEFORE UPDATE ON "public"."commodity" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_country" BEFORE UPDATE ON "public"."country" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_del_protect_fuel_expense_type" BEFORE DELETE OR UPDATE ON "public"."expense_type" FOR EACH ROW EXECUTE FUNCTION "public"."trg_protect_system_fuel_expense_type"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_expense_detail" BEFORE UPDATE ON "public"."expense_detail" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_expense_fuel_detail" BEFORE UPDATE ON "public"."expense_fuel_detail" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_expense_header" BEFORE UPDATE ON "public"."expense_header" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_expense_scope" BEFORE UPDATE ON "public"."expense_scope" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_expense_type" BEFORE UPDATE ON "public"."expense_type" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_expense_type_truck" BEFORE UPDATE ON "public"."expense_type_truck" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_fire_extinguisher" BEFORE UPDATE ON "public"."fire_extinguisher" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_fire_extinguisher_category" BEFORE UPDATE ON "public"."fire_extinguisher_category" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_invoice_status" BEFORE UPDATE ON "public"."invoice_status" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_load_order" BEFORE UPDATE ON "public"."load_order" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_load_order_driver" BEFORE UPDATE ON "public"."load_order_driver" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_load_order_invoice" BEFORE UPDATE ON "public"."load_order_invoice" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_load_order_message" BEFORE UPDATE ON "public"."load_order_message" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_load_order_status" BEFORE UPDATE ON "public"."load_order_status" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_load_order_stop" BEFORE UPDATE ON "public"."load_order_stop" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_load_order_trip_status_time" BEFORE UPDATE ON "public"."load_order" FOR EACH ROW EXECUTE FUNCTION "public"."set_load_order_trip_status_updated_on"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_load_order_validate_edit" BEFORE UPDATE ON "public"."load_order" FOR EACH ROW EXECUTE FUNCTION "public"."is_validate_load_order_edit"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_load_rejection_reason" BEFORE UPDATE ON "public"."load_rejection_reason" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_location" BEFORE UPDATE ON "public"."location" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_location_fuel_price" BEFORE UPDATE ON "public"."location_fuel_price" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_location_lookup" BEFORE UPDATE ON "public"."location_lookup" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_location_type" BEFORE UPDATE ON "public"."location_type" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_master_client" BEFORE UPDATE ON "public"."master_client" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_parameter" BEFORE UPDATE ON "public"."parameter" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_parameter_category" BEFORE UPDATE ON "public"."parameter_category" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_service_interval_category" BEFORE UPDATE ON "public"."service_interval_category" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_time_zone" BEFORE UPDATE ON "public"."time_zone" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_trailer" BEFORE UPDATE ON "public"."trailer" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_trip_status" BEFORE UPDATE ON "public"."trip_status" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_trip_stop_type" BEFORE UPDATE ON "public"."trip_stop_type" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_truck" BEFORE UPDATE ON "public"."truck" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_truck_fire_extinguisher" BEFORE UPDATE ON "public"."truck_fire_extinguisher" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_truck_trailer" BEFORE UPDATE ON "public"."truck_trailer" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_trucking_hero_client" BEFORE UPDATE ON "public"."trucking_hero_client" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_trucking_hero_client_client" BEFORE UPDATE ON "public"."trucking_hero_client_client" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_trucking_hero_user_role" BEFORE UPDATE ON "public"."trucking_hero_user_role" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_bfr_upd_vat_rate" BEFORE UPDATE ON "public"."vat_rate" FOR EACH ROW EXECUTE FUNCTION "public"."set_update_audit_fields"();



CREATE OR REPLACE TRIGGER "trg_cleanup_inactive_fire_extinguisher" BEFORE UPDATE ON "public"."fire_extinguisher" FOR EACH ROW EXECUTE FUNCTION "public"."cleanup_inactive_fire_extinguisher"();



CREATE OR REPLACE TRIGGER "trg_cleanup_inactive_trailer" BEFORE UPDATE ON "public"."trailer" FOR EACH ROW EXECUTE FUNCTION "public"."cleanup_inactive_trailer"();



CREATE OR REPLACE TRIGGER "trg_cleanup_inactive_truck" BEFORE UPDATE ON "public"."truck" FOR EACH ROW EXECUTE FUNCTION "public"."cleanup_inactive_truck"();



ALTER TABLE ONLY "public"."commodity"
    ADD CONSTRAINT "commodity_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_detail"
    ADD CONSTRAINT "expense_detail_expense_header_id_fkey" FOREIGN KEY ("expense_header_id") REFERENCES "public"."expense_header"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_detail"
    ADD CONSTRAINT "expense_detail_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "public"."truck"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."expense_detail"
    ADD CONSTRAINT "expense_detail_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_fuel_detail"
    ADD CONSTRAINT "expense_fuel_detail_expense_header_id_fkey" FOREIGN KEY ("expense_header_id") REFERENCES "public"."expense_header"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_fuel_detail"
    ADD CONSTRAINT "expense_fuel_detail_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."location"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."expense_fuel_detail"
    ADD CONSTRAINT "expense_fuel_detail_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_header"
    ADD CONSTRAINT "expense_header_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "public"."trucking_hero_user"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."expense_header"
    ADD CONSTRAINT "expense_header_expense_type_id_fkey" FOREIGN KEY ("expense_type_id") REFERENCES "public"."expense_type"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."expense_header"
    ADD CONSTRAINT "expense_header_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_type"
    ADD CONSTRAINT "expense_type_expense_scope_id_fkey" FOREIGN KEY ("expense_scope_id") REFERENCES "public"."expense_scope"("id");



ALTER TABLE ONLY "public"."expense_type_truck"
    ADD CONSTRAINT "expense_type_truck_expense_type_id_fkey" FOREIGN KEY ("expense_type_id") REFERENCES "public"."expense_type"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_type_truck"
    ADD CONSTRAINT "expense_type_truck_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "public"."truck"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_type"
    ADD CONSTRAINT "expense_type_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."fire_extinguisher"
    ADD CONSTRAINT "fire_extinguisher_fire_extinguisher_category_id_fkey" FOREIGN KEY ("fire_extinguisher_category_id") REFERENCES "public"."fire_extinguisher_category"("id");



ALTER TABLE ONLY "public"."fire_extinguisher"
    ADD CONSTRAINT "fire_extinguisher_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."fire_extinguisher"
    ADD CONSTRAINT "fk_fire_extinguisher_created_by" FOREIGN KEY ("created_by") REFERENCES "public"."trucking_hero_user"("id");



ALTER TABLE ONLY "public"."fire_extinguisher"
    ADD CONSTRAINT "fk_fire_extinguisher_updated_by" FOREIGN KEY ("updated_by") REFERENCES "public"."trucking_hero_user"("id");



ALTER TABLE ONLY "public"."load_order"
    ADD CONSTRAINT "load_order_commodity_id_fkey" FOREIGN KEY ("commodity_id") REFERENCES "public"."commodity"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order_driver"
    ADD CONSTRAINT "load_order_driver_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "public"."trucking_hero_user"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order_driver"
    ADD CONSTRAINT "load_order_driver_load_order_id_fkey" FOREIGN KEY ("load_order_id") REFERENCES "public"."load_order"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."load_order_driver"
    ADD CONSTRAINT "load_order_driver_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."load_order_invoice"
    ADD CONSTRAINT "load_order_invoice_invoice_status_id_fkey" FOREIGN KEY ("invoice_status_id") REFERENCES "public"."invoice_status"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order_invoice"
    ADD CONSTRAINT "load_order_invoice_load_order_id_fkey" FOREIGN KEY ("load_order_id") REFERENCES "public"."load_order"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."load_order_invoice"
    ADD CONSTRAINT "load_order_invoice_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."load_order"
    ADD CONSTRAINT "load_order_load_order_status_id_fkey" FOREIGN KEY ("load_order_status_id") REFERENCES "public"."load_order_status"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order"
    ADD CONSTRAINT "load_order_load_rejection_reason_id_fkey" FOREIGN KEY ("load_rejection_reason_id") REFERENCES "public"."load_rejection_reason"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order"
    ADD CONSTRAINT "load_order_master_client_id_fkey" FOREIGN KEY ("master_client_id") REFERENCES "public"."master_client"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order_message"
    ADD CONSTRAINT "load_order_message_acknowledged_by_fkey" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."trucking_hero_user"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."load_order_message"
    ADD CONSTRAINT "load_order_message_load_order_id_fkey" FOREIGN KEY ("load_order_id") REFERENCES "public"."load_order"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."load_order_message"
    ADD CONSTRAINT "load_order_message_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "public"."trucking_hero_user"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order_message"
    ADD CONSTRAINT "load_order_message_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."load_order_stop"
    ADD CONSTRAINT "load_order_stop_load_order_id_fkey" FOREIGN KEY ("load_order_id") REFERENCES "public"."load_order"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."load_order_stop"
    ADD CONSTRAINT "load_order_stop_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."location"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order_stop"
    ADD CONSTRAINT "load_order_stop_stop_type_id_fkey" FOREIGN KEY ("stop_type_id") REFERENCES "public"."trip_stop_type"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order_stop"
    ADD CONSTRAINT "load_order_stop_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."load_order"
    ADD CONSTRAINT "load_order_trip_status_id_fkey" FOREIGN KEY ("trip_status_id") REFERENCES "public"."trip_status"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order"
    ADD CONSTRAINT "load_order_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "public"."truck"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."load_order"
    ADD CONSTRAINT "load_order_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."load_rejection_reason"
    ADD CONSTRAINT "load_rejection_reason_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."location_fuel_price"
    ADD CONSTRAINT "location_fuel_price_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."location_fuel_price"
    ADD CONSTRAINT "location_fuel_price_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."location"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."location_fuel_price"
    ADD CONSTRAINT "location_fuel_price_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."location"
    ADD CONSTRAINT "location_location_country_id_fkey" FOREIGN KEY ("location_country_id") REFERENCES "public"."country"("id");



ALTER TABLE ONLY "public"."location"
    ADD CONSTRAINT "location_location_type_id_fkey" FOREIGN KEY ("location_type_id") REFERENCES "public"."location_type"("id");



ALTER TABLE ONLY "public"."location_lookup"
    ADD CONSTRAINT "location_lookup_location_lookup_country_id_fkey" FOREIGN KEY ("location_lookup_country_id") REFERENCES "public"."country"("id");



ALTER TABLE ONLY "public"."location"
    ADD CONSTRAINT "location_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parameter"
    ADD CONSTRAINT "parameter_parameter_category_id_fkey" FOREIGN KEY ("parameter_category_id") REFERENCES "public"."parameter_category"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."trailer"
    ADD CONSTRAINT "trailer_service_interval_category_fkey" FOREIGN KEY ("service_interval_category") REFERENCES "public"."service_interval_category"("id");



ALTER TABLE ONLY "public"."trailer"
    ADD CONSTRAINT "trailer_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."truck_fire_extinguisher"
    ADD CONSTRAINT "truck_fire_extinguisher_fire_extinguisher_id_fkey" FOREIGN KEY ("fire_extinguisher_id") REFERENCES "public"."fire_extinguisher"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."truck_fire_extinguisher"
    ADD CONSTRAINT "truck_fire_extinguisher_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "public"."truck"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."truck_trailer"
    ADD CONSTRAINT "truck_trailer_trailer_id_fkey" FOREIGN KEY ("trailer_id") REFERENCES "public"."trailer"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."truck_trailer"
    ADD CONSTRAINT "truck_trailer_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "public"."truck"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."truck"
    ADD CONSTRAINT "truck_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trucking_hero_client_client"
    ADD CONSTRAINT "trucking_hero_client_client_master_client_id_fkey" FOREIGN KEY ("master_client_id") REFERENCES "public"."master_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trucking_hero_client_client"
    ADD CONSTRAINT "trucking_hero_client_client_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trucking_hero_client_parameter"
    ADD CONSTRAINT "trucking_hero_client_parameter_parameter_id_fkey" FOREIGN KEY ("parameter_id") REFERENCES "public"."parameter"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."trucking_hero_client_parameter"
    ADD CONSTRAINT "trucking_hero_client_parameter_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trucking_hero_client"
    ADD CONSTRAINT "trucking_hero_client_time_zone_id_fkey" FOREIGN KEY ("time_zone_id") REFERENCES "public"."time_zone"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."trucking_hero_user"
    ADD CONSTRAINT "trucking_hero_user_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trucking_hero_user_role"
    ADD CONSTRAINT "trucking_hero_user_role_trucking_hero_user_id_fkey" FOREIGN KEY ("trucking_hero_user_id") REFERENCES "public"."trucking_hero_user"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trucking_hero_user"
    ADD CONSTRAINT "trucking_hero_user_trucking_hero_client_id_fkey" FOREIGN KEY ("trucking_hero_client_id") REFERENCES "public"."trucking_hero_client"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."vat_rate"
    ADD CONSTRAINT "vat_rate_country_id_fkey" FOREIGN KEY ("country_id") REFERENCES "public"."country"("id") ON DELETE RESTRICT;



CREATE POLICY "Commodity INSERT" ON "public"."commodity" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Commodity SELECT" ON "public"."commodity" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid"));



CREATE POLICY "Commodity UPDATE" ON "public"."commodity" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Country INSERT" ON "public"."country" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Country SELECT" ON "public"."country" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Country UPDATE" ON "public"."country" FOR UPDATE TO "authenticated" USING ("public"."has_any_role"(ARRAY['sys_admin'::"text"])) WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Expense Scope INSERT" ON "public"."expense_scope" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Expense Scope SELECT" ON "public"."expense_scope" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Expense Scope UPDATE" ON "public"."expense_scope" FOR UPDATE TO "authenticated" USING ("public"."has_any_role"(ARRAY['sys_admin'::"text"])) WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Expense Type INSERT" ON "public"."expense_type" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Expense Type SELECT" ON "public"."expense_type" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid"));



CREATE POLICY "Expense Type Truck DELETE" ON "public"."expense_type_truck" FOR DELETE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."expense_type" "et"
  WHERE (("et"."id" = "expense_type_truck"."expense_type_id") AND ("et"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Expense Type Truck INSERT" ON "public"."expense_type_truck" FOR INSERT TO "authenticated" WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."expense_type" "et"
  WHERE (("et"."id" = "expense_type_truck"."expense_type_id") AND ("et"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Expense Type Truck SELECT" ON "public"."expense_type_truck" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."expense_type" "et"
  WHERE (("et"."id" = "expense_type_truck"."expense_type_id") AND ("et"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))));



CREATE POLICY "Expense Type Truck UPDATE" ON "public"."expense_type_truck" FOR UPDATE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."expense_type" "et"
  WHERE (("et"."id" = "expense_type_truck"."expense_type_id") AND ("et"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"]))) WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."expense_type" "et"
  WHERE (("et"."id" = "expense_type_truck"."expense_type_id") AND ("et"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Expense Type UPDATE" ON "public"."expense_type" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Fire Extinguisher Category INSERT" ON "public"."fire_extinguisher_category" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Fire Extinguisher Category SELECT" ON "public"."fire_extinguisher_category" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Fire Extinguisher Category UPDATE" ON "public"."fire_extinguisher_category" FOR UPDATE TO "authenticated" USING ("public"."has_any_role"(ARRAY['sys_admin'::"text"])) WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Fire Extinguisher INSERT" ON "public"."fire_extinguisher" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Fire Extinguisher SELECT" ON "public"."fire_extinguisher" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid"));



CREATE POLICY "Fire Extinguisher UPDATE" ON "public"."fire_extinguisher" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Load Rejection Reason INSERT" ON "public"."load_rejection_reason" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Load Rejection Reason SELECT" ON "public"."load_rejection_reason" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid"));



CREATE POLICY "Load Rejection Reason UPDATE" ON "public"."load_rejection_reason" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Location Fuel Price DELETE" ON "public"."location_fuel_price" FOR DELETE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."location" "l"
  WHERE (("l"."id" = "location_fuel_price"."location_id") AND ("l"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text"])));



CREATE POLICY "Location Fuel Price INSERT" ON "public"."location_fuel_price" FOR INSERT TO "authenticated" WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."location" "l"
  WHERE (("l"."id" = "location_fuel_price"."location_id") AND ("l"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text"])));



CREATE POLICY "Location Fuel Price SELECT" ON "public"."location_fuel_price" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."location" "l"
  WHERE (("l"."id" = "location_fuel_price"."location_id") AND ("l"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))));



CREATE POLICY "Location Fuel Price UPDATE" ON "public"."location_fuel_price" FOR UPDATE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."location" "l"
  WHERE (("l"."id" = "location_fuel_price"."location_id") AND ("l"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text"]))) WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."location" "l"
  WHERE (("l"."id" = "location_fuel_price"."location_id") AND ("l"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text"])));



CREATE POLICY "Location INSERT" ON "public"."location" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text", 'fin_admin'::"text"])));



CREATE POLICY "Location Lookup INSERT" ON "public"."location_lookup" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Location Lookup SELECT" ON "public"."location_lookup" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Location Lookup UPDATE" ON "public"."location_lookup" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Location SELECT" ON "public"."location" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid"));



CREATE POLICY "Location Type INSERT" ON "public"."location_type" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Location Type SELECT" ON "public"."location_type" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Location Type UPDATE" ON "public"."location_type" FOR UPDATE TO "authenticated" USING ("public"."has_any_role"(ARRAY['sys_admin'::"text"])) WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Location UPDATE" ON "public"."location" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text", 'fin_admin'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text", 'fin_admin'::"text"])));



CREATE POLICY "Master Client EDIT" ON "public"."master_client" FOR UPDATE TO "authenticated" USING ("public"."has_any_role"(ARRAY['sys_admin'::"text"])) WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Master Client INSERT" ON "public"."master_client" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Master Client SELECT" ON "public"."master_client" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Master Client UPDATE" ON "public"."master_client" FOR UPDATE TO "authenticated" USING ("public"."has_any_role"(ARRAY['sys_admin'::"text"])) WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Parameter Category DELETE" ON "public"."parameter_category" FOR DELETE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"()));



CREATE POLICY "Parameter Category INSERT" ON "public"."parameter_category" FOR INSERT TO "authenticated" WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"()));



CREATE POLICY "Parameter Category SELECT" ON "public"."parameter_category" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Parameter Category UPDATE" ON "public"."parameter_category" FOR UPDATE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"())) WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"()));



CREATE POLICY "Parameter DELETE" ON "public"."parameter" FOR DELETE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"()));



CREATE POLICY "Parameter INSERT" ON "public"."parameter" FOR INSERT TO "authenticated" WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"()));



CREATE POLICY "Parameter SELECT" ON "public"."parameter" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Parameter UPDATE" ON "public"."parameter" FOR UPDATE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"())) WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"()));



CREATE POLICY "Service Interval Category INSERT" ON "public"."service_interval_category" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Service Interval Category SELECT" ON "public"."service_interval_category" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Service Interval Category UPDATE" ON "public"."service_interval_category" FOR UPDATE TO "authenticated" USING ("public"."has_any_role"(ARRAY['sys_admin'::"text"])) WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Time Zone SELECT" ON "public"."time_zone" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Trailer INSERT" ON "public"."trailer" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Trailer SELECT" ON "public"."trailer" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid"));



CREATE POLICY "Trailer UPDATE" ON "public"."trailer" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Truck Fire Extinguisher DELETE" ON "public"."truck_fire_extinguisher" FOR DELETE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_fire_extinguisher"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Truck Fire Extinguisher INSERT" ON "public"."truck_fire_extinguisher" FOR INSERT TO "authenticated" WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_fire_extinguisher"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Truck Fire Extinguisher SELECT" ON "public"."truck_fire_extinguisher" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_fire_extinguisher"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))));



CREATE POLICY "Truck Fire Extinguisher UPDATE" ON "public"."truck_fire_extinguisher" FOR UPDATE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_fire_extinguisher"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"]))) WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_fire_extinguisher"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Truck INSERT" ON "public"."truck" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Truck SELECT" ON "public"."truck" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid"));



CREATE POLICY "Truck Trailer DELETE" ON "public"."truck_trailer" FOR DELETE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_trailer"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Truck Trailer INSERT" ON "public"."truck_trailer" FOR INSERT TO "authenticated" WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_trailer"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Truck Trailer SELECT" ON "public"."truck_trailer" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_trailer"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))));



CREATE POLICY "Truck Trailer UPDATE" ON "public"."truck_trailer" FOR UPDATE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_trailer"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"]))) WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."truck" "t"
  WHERE (("t"."id" = "truck_trailer"."truck_id") AND ("t"."trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid")))) AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Truck UPDATE" ON "public"."truck" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'controller'::"text"])));



CREATE POLICY "Trucking Hero Client Client DELETE" ON "public"."trucking_hero_client_client" FOR DELETE TO "authenticated" USING ("public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"]));



CREATE POLICY "Trucking Hero Client Client INSERT" ON "public"."trucking_hero_client_client" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"]));



CREATE POLICY "Trucking Hero Client Client SELECT" ON "public"."trucking_hero_client_client" FOR SELECT TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") OR ("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"())));



CREATE POLICY "Trucking Hero Client Client UPDATE" ON "public"."trucking_hero_client_client" FOR UPDATE TO "authenticated" USING ("public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])) WITH CHECK ("public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"]));



CREATE POLICY "Trucking Hero Client INSERT" ON "public"."trucking_hero_client" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Trucking Hero Client Isolation READ" ON "public"."trucking_hero_user" FOR SELECT USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



CREATE POLICY "Trucking Hero Client Parameter DELETE" ON "public"."trucking_hero_client_parameter" FOR DELETE TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Trucking Hero Client Parameter INSERT" ON "public"."trucking_hero_client_parameter" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Trucking Hero Client Parameter SELECT" ON "public"."trucking_hero_client_parameter" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid"));



CREATE POLICY "Trucking Hero Client Parameter UPDATE" ON "public"."trucking_hero_client_parameter" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") AND "public"."has_any_role"(ARRAY['super_user'::"text", 'sys_admin'::"text"])));



CREATE POLICY "Trucking Hero Client SELECT" ON "public"."trucking_hero_client" FOR SELECT TO "authenticated" USING ((("id" = ((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'trucking_hero_client_id'::"text"))::"uuid") OR ("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"())));



CREATE POLICY "Trucking Hero Client UPDATE" ON "public"."trucking_hero_client" FOR UPDATE TO "authenticated" USING ("public"."has_any_role"(ARRAY['sys_admin'::"text"])) WITH CHECK ("public"."has_any_role"(ARRAY['sys_admin'::"text"]));



CREATE POLICY "Trucking Hero User Client Isolation READ" ON "public"."trucking_hero_user" FOR SELECT USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



CREATE POLICY "Trucking Hero User Role Client Isolation READ" ON "public"."trucking_hero_user_role" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."trucking_hero_user"
  WHERE (("trucking_hero_user"."id" = "trucking_hero_user_role"."trucking_hero_user_id") AND ("trucking_hero_user"."trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"())))));



CREATE POLICY "Trucking Hero User Role Management" ON "public"."trucking_hero_user_role" USING ("public"."has_any_role"(ARRAY['controller'::"text", 'super_user'::"text", 'sys_admin'::"text"]));



CREATE POLICY "Vat Rate DELETE" ON "public"."vat_rate" FOR DELETE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"()));



CREATE POLICY "Vat Rate INSERT" ON "public"."vat_rate" FOR INSERT TO "authenticated" WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"()));



CREATE POLICY "Vat Rate SELECT" ON "public"."vat_rate" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Vat Rate UPDATE" ON "public"."vat_rate" FOR UPDATE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"())) WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND "public"."is_trucking_hero_client_administrative"()));



ALTER TABLE "public"."commodity" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."country" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."expense_detail" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "expense_detail_delete" ON "public"."expense_detail" FOR DELETE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"])));



CREATE POLICY "expense_detail_insert" ON "public"."expense_detail" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"])));



CREATE POLICY "expense_detail_select" ON "public"."expense_detail" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



CREATE POLICY "expense_detail_update" ON "public"."expense_detail" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"])));



ALTER TABLE "public"."expense_fuel_detail" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "expense_fuel_detail_delete" ON "public"."expense_fuel_detail" FOR DELETE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"])));



CREATE POLICY "expense_fuel_detail_insert" ON "public"."expense_fuel_detail" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"])));



CREATE POLICY "expense_fuel_detail_select" ON "public"."expense_fuel_detail" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



CREATE POLICY "expense_fuel_detail_update" ON "public"."expense_fuel_detail" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"])));



ALTER TABLE "public"."expense_header" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "expense_header_delete" ON "public"."expense_header" FOR DELETE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"])));



CREATE POLICY "expense_header_insert" ON "public"."expense_header" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"])));



CREATE POLICY "expense_header_select" ON "public"."expense_header" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



CREATE POLICY "expense_header_update" ON "public"."expense_header" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."is_jwt_user_client_contractor"() AND "public"."has_any_role"(ARRAY['sys_admin'::"text", 'fin_admin'::"text", 'controller'::"text"])));



ALTER TABLE "public"."expense_scope" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."expense_type" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."expense_type_truck" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."fire_extinguisher" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."fire_extinguisher_category" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."invoice_status" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "invoice_status_delete" ON "public"."invoice_status" FOR DELETE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



CREATE POLICY "invoice_status_insert" ON "public"."invoice_status" FOR INSERT TO "authenticated" WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



CREATE POLICY "invoice_status_select" ON "public"."invoice_status" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "invoice_status_update" ON "public"."invoice_status" FOR UPDATE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid"))) WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



ALTER TABLE "public"."load_order" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "load_order_delete" ON "public"."load_order" FOR DELETE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text"])));



ALTER TABLE "public"."load_order_driver" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "load_order_driver_delete" ON "public"."load_order_driver" FOR DELETE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text"])));



CREATE POLICY "load_order_driver_insert" ON "public"."load_order_driver" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text"])));



CREATE POLICY "load_order_driver_select" ON "public"."load_order_driver" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



CREATE POLICY "load_order_driver_update" ON "public"."load_order_driver" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text"])));



CREATE POLICY "load_order_insert" ON "public"."load_order" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text"])));



ALTER TABLE "public"."load_order_invoice" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "load_order_invoice_delete" ON "public"."load_order_invoice" FOR DELETE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'fin_admin'::"text", 'sys_admin'::"text"])));



CREATE POLICY "load_order_invoice_insert" ON "public"."load_order_invoice" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'fin_admin'::"text", 'sys_admin'::"text"])));



CREATE POLICY "load_order_invoice_select" ON "public"."load_order_invoice" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



CREATE POLICY "load_order_invoice_update" ON "public"."load_order_invoice" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'fin_admin'::"text", 'sys_admin'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'fin_admin'::"text", 'sys_admin'::"text"])));



ALTER TABLE "public"."load_order_message" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "load_order_message_delete" ON "public"."load_order_message" FOR DELETE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text"])));



CREATE POLICY "load_order_message_insert" ON "public"."load_order_message" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'fin_admin'::"text", 'sys_admin'::"text", 'driver'::"text"])));



CREATE POLICY "load_order_message_select" ON "public"."load_order_message" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



CREATE POLICY "load_order_message_update" ON "public"."load_order_message" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'fin_admin'::"text", 'sys_admin'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'fin_admin'::"text", 'sys_admin'::"text"])));



CREATE POLICY "load_order_select" ON "public"."load_order" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



ALTER TABLE "public"."load_order_status" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "load_order_status_delete" ON "public"."load_order_status" FOR DELETE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



CREATE POLICY "load_order_status_insert" ON "public"."load_order_status" FOR INSERT TO "authenticated" WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



CREATE POLICY "load_order_status_select" ON "public"."load_order_status" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "load_order_status_update" ON "public"."load_order_status" FOR UPDATE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid"))) WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



ALTER TABLE "public"."load_order_stop" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "load_order_stop_delete" ON "public"."load_order_stop" FOR DELETE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text"])));



CREATE POLICY "load_order_stop_insert" ON "public"."load_order_stop" FOR INSERT TO "authenticated" WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text"])));



CREATE POLICY "load_order_stop_select" ON "public"."load_order_stop" FOR SELECT TO "authenticated" USING (("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()));



CREATE POLICY "load_order_stop_update" ON "public"."load_order_stop" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text", 'driver'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'sys_admin'::"text", 'driver'::"text"])));



CREATE POLICY "load_order_update" ON "public"."load_order" FOR UPDATE TO "authenticated" USING ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'fin_admin'::"text", 'sys_admin'::"text"]))) WITH CHECK ((("trucking_hero_client_id" = "public"."get_jwt_user_trucking_hero_client_id"()) AND "public"."has_any_role"(ARRAY['controller'::"text", 'fin_admin'::"text", 'sys_admin'::"text"])));



ALTER TABLE "public"."load_rejection_reason" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."location" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."location_fuel_price" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."location_lookup" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."location_type" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."master_client" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parameter" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parameter_category" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."service_interval_category" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."time_zone" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trailer" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_status" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trip_status_delete" ON "public"."trip_status" FOR DELETE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



CREATE POLICY "trip_status_insert" ON "public"."trip_status" FOR INSERT TO "authenticated" WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



CREATE POLICY "trip_status_select" ON "public"."trip_status" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "trip_status_update" ON "public"."trip_status" FOR UPDATE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid"))) WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



ALTER TABLE "public"."trip_stop_type" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trip_stop_type_delete" ON "public"."trip_stop_type" FOR DELETE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



CREATE POLICY "trip_stop_type_insert" ON "public"."trip_stop_type" FOR INSERT TO "authenticated" WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



CREATE POLICY "trip_stop_type_select" ON "public"."trip_stop_type" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "trip_stop_type_update" ON "public"."trip_stop_type" FOR UPDATE TO "authenticated" USING (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid"))) WITH CHECK (("public"."has_any_role"(ARRAY['sys_admin'::"text"]) AND ("public"."get_jwt_user_trucking_hero_client_id"() = '5fcb6a59-7160-42e5-a2e0-284e4b14859a'::"uuid")));



ALTER TABLE "public"."truck" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."truck_fire_extinguisher" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."truck_trailer" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trucking_hero_client" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trucking_hero_client_client" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trucking_hero_client_parameter" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trucking_hero_user" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trucking_hero_user_role" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."vat_rate" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";
GRANT USAGE ON SCHEMA "public" TO "supabase_auth_admin";



GRANT ALL ON FUNCTION "public"."bulk_import_location_fuel_prices"("p_records" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."bulk_import_location_fuel_prices"("p_records" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."bulk_import_location_fuel_prices"("p_records" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."cascade_expense_header_soft_delete"() TO "anon";
GRANT ALL ON FUNCTION "public"."cascade_expense_header_soft_delete"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cascade_expense_header_soft_delete"() TO "service_role";



GRANT ALL ON FUNCTION "public"."check_parameter_tenant_editable"() TO "anon";
GRANT ALL ON FUNCTION "public"."check_parameter_tenant_editable"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_parameter_tenant_editable"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cleanup_inactive_fire_extinguiher"() TO "anon";
GRANT ALL ON FUNCTION "public"."cleanup_inactive_fire_extinguiher"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cleanup_inactive_fire_extinguiher"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cleanup_inactive_fire_extinguisher"() TO "anon";
GRANT ALL ON FUNCTION "public"."cleanup_inactive_fire_extinguisher"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cleanup_inactive_fire_extinguisher"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cleanup_inactive_trailer"() TO "anon";
GRANT ALL ON FUNCTION "public"."cleanup_inactive_trailer"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cleanup_inactive_trailer"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cleanup_inactive_truck"() TO "anon";
GRANT ALL ON FUNCTION "public"."cleanup_inactive_truck"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cleanup_inactive_truck"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."custom_access_token_hook"("event" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."custom_access_token_hook"("event" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."custom_access_token_hook"("event" "jsonb") TO "supabase_auth_admin";



GRANT ALL ON PROCEDURE "public"."delete_trucking_hero_user"(IN "p_user_id" "uuid") TO "anon";
GRANT ALL ON PROCEDURE "public"."delete_trucking_hero_user"(IN "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON PROCEDURE "public"."delete_trucking_hero_user"(IN "p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."generate_trucking_hero_username"() TO "anon";
GRANT ALL ON FUNCTION "public"."generate_trucking_hero_username"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."generate_trucking_hero_username"() TO "service_role";



GRANT ALL ON FUNCTION "public"."generate_trucking_hero_username_logic"("p_first_name" "text", "p_last_name" "text", "p_client_id" "uuid", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."generate_trucking_hero_username_logic"("p_first_name" "text", "p_last_name" "text", "p_client_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."generate_trucking_hero_username_logic"("p_first_name" "text", "p_last_name" "text", "p_client_id" "uuid", "p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_jwt_user_trucking_hero_client_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_jwt_user_trucking_hero_client_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_jwt_user_trucking_hero_client_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_next_expense_number"("p_trucking_hero_client_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_next_expense_number"("p_trucking_hero_client_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_next_expense_number"("p_trucking_hero_client_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_next_load_order_number"("p_trucking_hero_client_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_next_load_order_number"("p_trucking_hero_client_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_next_load_order_number"("p_trucking_hero_client_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_parameter_value"("p_trucking_hero_client_id" "uuid", "p_parameter_code" character varying) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_parameter_value"("p_trucking_hero_client_id" "uuid", "p_parameter_code" character varying) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_parameter_value"("p_trucking_hero_client_id" "uuid", "p_parameter_code" character varying) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_truck_prior_max_odometer"("p_truck_id" "uuid", "p_expense_date" "date", "p_exclude_expense_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_truck_prior_max_odometer"("p_truck_id" "uuid", "p_expense_date" "date", "p_exclude_expense_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_truck_prior_max_odometer"("p_truck_id" "uuid", "p_expense_date" "date", "p_exclude_expense_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_trucking_hero_username"("p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_trucking_hero_username"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_trucking_hero_username"("p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."has_any_role"("required_roles" "text"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."has_any_role"("required_roles" "text"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."has_any_role"("required_roles" "text"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."has_role"("required_role" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."has_role"("required_role" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."has_role"("required_role" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_jwt_user_client_contractor"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_jwt_user_client_contractor"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_jwt_user_client_contractor"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_trucking_hero_client_administrative"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_trucking_hero_client_administrative"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_trucking_hero_client_administrative"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_validate_load_order_edit"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_validate_load_order_edit"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_validate_load_order_edit"() TO "service_role";



GRANT ALL ON FUNCTION "public"."recalculate_negotiated_fuel_expenses"("p_expense_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."recalculate_negotiated_fuel_expenses"("p_expense_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."recalculate_negotiated_fuel_expenses"("p_expense_ids" "uuid"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."reject_and_clone_load_order"("p_rejected_load_order_id" "uuid", "p_rejection_reason_id" "uuid", "p_end_odometer_km" numeric, "p_end_odometer_photo_url" "text", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."reject_and_clone_load_order"("p_rejected_load_order_id" "uuid", "p_rejection_reason_id" "uuid", "p_end_odometer_km" numeric, "p_end_odometer_photo_url" "text", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."reject_and_clone_load_order"("p_rejected_load_order_id" "uuid", "p_rejection_reason_id" "uuid", "p_end_odometer_km" numeric, "p_end_odometer_photo_url" "text", "p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "anon";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "service_role";



GRANT ALL ON FUNCTION "public"."save_expense_transaction"("p_payload" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."save_expense_transaction"("p_payload" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."save_expense_transaction"("p_payload" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."save_fuel_order"("p_payload" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."save_fuel_order"("p_payload" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."save_fuel_order"("p_payload" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_expense_number_trigger"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_expense_number_trigger"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_expense_number_trigger"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_insert_audit_fields"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_insert_audit_fields"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_insert_audit_fields"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_load_order_number_trigger"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_load_order_number_trigger"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_load_order_number_trigger"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_load_order_stop_completed_on"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_load_order_stop_completed_on"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_load_order_stop_completed_on"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_load_order_stop_queue_updated_on"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_load_order_stop_queue_updated_on"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_load_order_stop_queue_updated_on"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_load_order_trip_status_updated_on"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_load_order_trip_status_updated_on"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_load_order_trip_status_updated_on"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_update_audit_fields"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_update_audit_fields"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_update_audit_fields"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_on"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_on"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_on"() TO "service_role";



GRANT ALL ON FUNCTION "public"."soft_delete_expense"("p_expense_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."soft_delete_expense"("p_expense_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."soft_delete_expense"("p_expense_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."trg_protect_system_fuel_expense_type"() TO "anon";
GRANT ALL ON FUNCTION "public"."trg_protect_system_fuel_expense_type"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_protect_system_fuel_expense_type"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trg_provision_contractor_fuel_expense_type"() TO "anon";
GRANT ALL ON FUNCTION "public"."trg_provision_contractor_fuel_expense_type"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_provision_contractor_fuel_expense_type"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trg_sync_location_lookup"() TO "anon";
GRANT ALL ON FUNCTION "public"."trg_sync_location_lookup"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_sync_location_lookup"() TO "service_role";



GRANT ALL ON TABLE "public"."commodity" TO "anon";
GRANT ALL ON TABLE "public"."commodity" TO "authenticated";
GRANT ALL ON TABLE "public"."commodity" TO "service_role";



GRANT ALL ON TABLE "public"."country" TO "anon";
GRANT ALL ON TABLE "public"."country" TO "authenticated";
GRANT ALL ON TABLE "public"."country" TO "service_role";



GRANT ALL ON TABLE "public"."expense_detail" TO "anon";
GRANT ALL ON TABLE "public"."expense_detail" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_detail" TO "service_role";



GRANT ALL ON TABLE "public"."expense_fuel_detail" TO "anon";
GRANT ALL ON TABLE "public"."expense_fuel_detail" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_fuel_detail" TO "service_role";



GRANT ALL ON TABLE "public"."expense_header" TO "anon";
GRANT ALL ON TABLE "public"."expense_header" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_header" TO "service_role";



GRANT ALL ON TABLE "public"."expense_scope" TO "anon";
GRANT ALL ON TABLE "public"."expense_scope" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_scope" TO "service_role";



GRANT ALL ON TABLE "public"."expense_type" TO "anon";
GRANT ALL ON TABLE "public"."expense_type" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_type" TO "service_role";



GRANT ALL ON TABLE "public"."expense_type_truck" TO "anon";
GRANT ALL ON TABLE "public"."expense_type_truck" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_type_truck" TO "service_role";



GRANT ALL ON TABLE "public"."fire_extinguisher" TO "anon";
GRANT ALL ON TABLE "public"."fire_extinguisher" TO "authenticated";
GRANT ALL ON TABLE "public"."fire_extinguisher" TO "service_role";



GRANT ALL ON TABLE "public"."fire_extinguisher_category" TO "anon";
GRANT ALL ON TABLE "public"."fire_extinguisher_category" TO "authenticated";
GRANT ALL ON TABLE "public"."fire_extinguisher_category" TO "service_role";



GRANT ALL ON TABLE "public"."invoice_status" TO "anon";
GRANT ALL ON TABLE "public"."invoice_status" TO "authenticated";
GRANT ALL ON TABLE "public"."invoice_status" TO "service_role";



GRANT ALL ON TABLE "public"."load_order" TO "anon";
GRANT ALL ON TABLE "public"."load_order" TO "authenticated";
GRANT ALL ON TABLE "public"."load_order" TO "service_role";



GRANT ALL ON TABLE "public"."load_order_driver" TO "anon";
GRANT ALL ON TABLE "public"."load_order_driver" TO "authenticated";
GRANT ALL ON TABLE "public"."load_order_driver" TO "service_role";



GRANT ALL ON TABLE "public"."load_order_invoice" TO "anon";
GRANT ALL ON TABLE "public"."load_order_invoice" TO "authenticated";
GRANT ALL ON TABLE "public"."load_order_invoice" TO "service_role";



GRANT ALL ON TABLE "public"."load_order_message" TO "anon";
GRANT ALL ON TABLE "public"."load_order_message" TO "authenticated";
GRANT ALL ON TABLE "public"."load_order_message" TO "service_role";



GRANT ALL ON TABLE "public"."load_order_status" TO "anon";
GRANT ALL ON TABLE "public"."load_order_status" TO "authenticated";
GRANT ALL ON TABLE "public"."load_order_status" TO "service_role";



GRANT ALL ON TABLE "public"."load_order_stop" TO "anon";
GRANT ALL ON TABLE "public"."load_order_stop" TO "authenticated";
GRANT ALL ON TABLE "public"."load_order_stop" TO "service_role";



GRANT ALL ON TABLE "public"."load_order_weight_variance_view" TO "anon";
GRANT ALL ON TABLE "public"."load_order_weight_variance_view" TO "authenticated";
GRANT ALL ON TABLE "public"."load_order_weight_variance_view" TO "service_role";



GRANT ALL ON TABLE "public"."load_rejection_reason" TO "anon";
GRANT ALL ON TABLE "public"."load_rejection_reason" TO "authenticated";
GRANT ALL ON TABLE "public"."load_rejection_reason" TO "service_role";



GRANT ALL ON TABLE "public"."location" TO "anon";
GRANT ALL ON TABLE "public"."location" TO "authenticated";
GRANT ALL ON TABLE "public"."location" TO "service_role";



GRANT ALL ON TABLE "public"."location_fuel_price" TO "anon";
GRANT ALL ON TABLE "public"."location_fuel_price" TO "authenticated";
GRANT ALL ON TABLE "public"."location_fuel_price" TO "service_role";



GRANT ALL ON TABLE "public"."location_lookup" TO "anon";
GRANT ALL ON TABLE "public"."location_lookup" TO "authenticated";
GRANT ALL ON TABLE "public"."location_lookup" TO "service_role";



GRANT ALL ON TABLE "public"."location_type" TO "anon";
GRANT ALL ON TABLE "public"."location_type" TO "authenticated";
GRANT ALL ON TABLE "public"."location_type" TO "service_role";



GRANT ALL ON TABLE "public"."master_client" TO "anon";
GRANT ALL ON TABLE "public"."master_client" TO "authenticated";
GRANT ALL ON TABLE "public"."master_client" TO "service_role";



GRANT ALL ON TABLE "public"."parameter" TO "anon";
GRANT ALL ON TABLE "public"."parameter" TO "authenticated";
GRANT ALL ON TABLE "public"."parameter" TO "service_role";



GRANT ALL ON TABLE "public"."parameter_category" TO "anon";
GRANT ALL ON TABLE "public"."parameter_category" TO "authenticated";
GRANT ALL ON TABLE "public"."parameter_category" TO "service_role";



GRANT ALL ON TABLE "public"."service_interval_category" TO "anon";
GRANT ALL ON TABLE "public"."service_interval_category" TO "authenticated";
GRANT ALL ON TABLE "public"."service_interval_category" TO "service_role";



GRANT ALL ON TABLE "public"."time_zone" TO "anon";
GRANT ALL ON TABLE "public"."time_zone" TO "authenticated";
GRANT ALL ON TABLE "public"."time_zone" TO "service_role";



GRANT ALL ON TABLE "public"."trailer" TO "anon";
GRANT ALL ON TABLE "public"."trailer" TO "authenticated";
GRANT ALL ON TABLE "public"."trailer" TO "service_role";



GRANT ALL ON TABLE "public"."trip_status" TO "anon";
GRANT ALL ON TABLE "public"."trip_status" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_status" TO "service_role";



GRANT ALL ON TABLE "public"."trip_stop_type" TO "anon";
GRANT ALL ON TABLE "public"."trip_stop_type" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_stop_type" TO "service_role";



GRANT ALL ON TABLE "public"."truck" TO "anon";
GRANT ALL ON TABLE "public"."truck" TO "authenticated";
GRANT ALL ON TABLE "public"."truck" TO "service_role";



GRANT ALL ON TABLE "public"."truck_current_load_view" TO "anon";
GRANT ALL ON TABLE "public"."truck_current_load_view" TO "authenticated";
GRANT ALL ON TABLE "public"."truck_current_load_view" TO "service_role";



GRANT ALL ON TABLE "public"."truck_fire_extinguisher" TO "anon";
GRANT ALL ON TABLE "public"."truck_fire_extinguisher" TO "authenticated";
GRANT ALL ON TABLE "public"."truck_fire_extinguisher" TO "service_role";



GRANT ALL ON TABLE "public"."truck_trailer" TO "anon";
GRANT ALL ON TABLE "public"."truck_trailer" TO "authenticated";
GRANT ALL ON TABLE "public"."truck_trailer" TO "service_role";



GRANT ALL ON TABLE "public"."trucking_hero_client" TO "anon";
GRANT ALL ON TABLE "public"."trucking_hero_client" TO "authenticated";
GRANT ALL ON TABLE "public"."trucking_hero_client" TO "service_role";



GRANT ALL ON TABLE "public"."trucking_hero_client_client" TO "anon";
GRANT ALL ON TABLE "public"."trucking_hero_client_client" TO "authenticated";
GRANT ALL ON TABLE "public"."trucking_hero_client_client" TO "service_role";



GRANT ALL ON TABLE "public"."trucking_hero_client_parameter" TO "anon";
GRANT ALL ON TABLE "public"."trucking_hero_client_parameter" TO "authenticated";
GRANT ALL ON TABLE "public"."trucking_hero_client_parameter" TO "service_role";



GRANT ALL ON TABLE "public"."trucking_hero_user" TO "anon";
GRANT ALL ON TABLE "public"."trucking_hero_user" TO "authenticated";
GRANT ALL ON TABLE "public"."trucking_hero_user" TO "service_role";



GRANT ALL ON TABLE "public"."trucking_hero_user_role" TO "anon";
GRANT ALL ON TABLE "public"."trucking_hero_user_role" TO "authenticated";
GRANT ALL ON TABLE "public"."trucking_hero_user_role" TO "service_role";



GRANT ALL ON TABLE "public"."vat_rate" TO "anon";
GRANT ALL ON TABLE "public"."vat_rate" TO "authenticated";
GRANT ALL ON TABLE "public"."vat_rate" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







