create type client_status_enum as enum ('trial', 'active', 'inactive');

alter type client_status_enum owner to postgres;

create type user_status_enum as enum ('inactive', 'active');

alter type user_status_enum owner to postgres;

create type app_role_enum as enum ('driver', 'admin', 'fin_admin', 'controller', 'manager', 'super_user', 'sys_admin');

alter type app_role_enum owner to postgres;

create type trucking_hero_client_type_enum as enum ('Contractor', 'Master Client');

alter type trucking_hero_client_type_enum owner to postgres;

create type trucking_hero_client_master_permission_enum as enum ('none', 'basic');

alter type trucking_hero_client_master_permission_enum owner to postgres;

create type record_status_enum as enum ('inactive', 'active');

alter type record_status_enum owner to postgres;

create type expense_allocation_enum as enum ('Different Amount per Truck', 'Same Amount per Truck');

alter type expense_allocation_enum owner to postgres;

-- Unknown how to generate base type type

alter type gtrgm owner to supabase_admin;

create type vat_rate_type_enum as enum ('standard', 'zero-rated', 'exempt');

alter type vat_rate_type_enum owner to postgres;

create type feature_usage_enum as enum ('Required', 'Optional', 'Disabled');

comment on type feature_usage_enum is 'Generic feature workflow mode: Required (feature mandatory for related sub-operations), Optional (feature enabled without blocking related sub-operations), Disabled (feature turned off)';

alter type feature_usage_enum owner to postgres;

create type payment_method_enum as enum ('Account', 'Fleet Card', 'Cash', 'EFT', 'Bank Card');

alter type payment_method_enum owner to postgres;

create type expense_status_enum as enum ('Open Order', 'Incomplete', 'Complete');

alter type expense_status_enum owner to postgres;

create table time_zone
(
    id         uuid                     default gen_random_uuid()            not null
        primary key,
    code       varchar(10)                                                   not null
        unique,
    name       varchar(255)                                                  not null,
    created_by uuid                                                          not null,
    created_on timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by uuid                                                          not null,
    updated_on timestamp with time zone default CURRENT_TIMESTAMP            not null,
    status     record_status_enum       default 'active'::record_status_enum not null
);

alter table time_zone
    owner to postgres;

grant delete, insert, references, select, trigger, truncate, update on time_zone to anon;

grant delete, insert, references, select, trigger, truncate, update on time_zone to authenticated;

grant delete, insert, references, select, trigger, truncate, update on time_zone to service_role;

create table master_client
(
    id         uuid                     default gen_random_uuid()            not null
        primary key,
    name       varchar(255)                                                  not null
        constraint uq_master_client_name
            unique,
    created_by uuid                                                          not null,
    created_on timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by uuid                                                          not null,
    updated_on timestamp with time zone default CURRENT_TIMESTAMP            not null,
    status     record_status_enum       default 'active'::record_status_enum not null
);

alter table master_client
    owner to postgres;

grant delete, insert, references, select, trigger, truncate, update on master_client to anon;

grant delete, insert, references, select, trigger, truncate, update on master_client to authenticated;

grant delete, insert, references, select, trigger, truncate, update on master_client to service_role;

create table trucking_hero_client
(
    id                     uuid                           default gen_random_uuid()                            not null
        primary key,
    name                   varchar(255)                                                                        not null
        constraint uq_trucking_hero_client_name
            unique,
    time_zone_id           uuid
        references time_zone
            on delete restrict,
    status                 client_status_enum             default 'trial'::client_status_enum                  not null,
    created_by             uuid                                                                                not null,
    created_on             timestamp with time zone       default CURRENT_TIMESTAMP                            not null,
    updated_by             uuid                                                                                not null,
    updated_on             timestamp with time zone       default CURRENT_TIMESTAMP                            not null,
    client_type            trucking_hero_client_type_enum default 'Contractor'::trucking_hero_client_type_enum not null,
    suffix                 varchar(4)                                                                          not null
        constraint uq_trucking_hero_client_suffix
            unique,
    administrative_ind     boolean                        default false                                        not null,
    use_invoice_module_ind boolean                        default true                                         not null,
    fuel_order_usage       feature_usage_enum             default 'Required'::feature_usage_enum               not null
);

comment on column trucking_hero_client.administrative_ind is 'Allow a Trucking Hero Client to manage other Trucking Hero clients';

comment on column trucking_hero_client.use_invoice_module_ind is 'Indicates whether the tenant has access to and makes use of the application invoice module';

comment on column trucking_hero_client.fuel_order_usage is 'Determines how the tenant uses Fuel Orders (Required, Optional, Disabled) and whether Fuel Orders are mandatory before capturing driver fuel expenses';

alter table trucking_hero_client
    owner to postgres;

create index idx_trucking_hero_client_tz
    on trucking_hero_client (time_zone_id);

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_client to anon;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_client to authenticated;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_client to service_role;

create table trucking_hero_user
(
    id                          uuid                                                        not null
        primary key
        references auth.users
            on delete cascade,
    trucking_hero_client_id     uuid                                                        not null
        references trucking_hero_client
            on delete cascade,
    username                    varchar(255)                                                not null
        unique,
    first_name                  varchar(255),
    last_name                   varchar(255),
    email                       varchar(255),
    mobile_phone                varchar(20),
    secondary_phone             varchar(20),
    status                      user_status_enum         default 'active'::user_status_enum not null,
    created_by                  uuid                                                        not null,
    created_on                  timestamp with time zone default CURRENT_TIMESTAMP          not null,
    updated_by                  uuid                                                        not null,
    updated_on                  timestamp with time zone default CURRENT_TIMESTAMP          not null,
    drivers_license_expiry_date date,
    prdp_expiry_date            date,
    prdp_license_photo_doc_url  text
);

comment on column trucking_hero_user.drivers_license_expiry_date is 'Expiry date of the driver''s license';

comment on column trucking_hero_user.prdp_expiry_date is 'Expiry date of the Professional Driving Permit (PrDP)';

comment on column trucking_hero_user.prdp_license_photo_doc_url is 'URL to the stored photo of the PrDP license';

alter table trucking_hero_user
    owner to postgres;

create index idx_trucking_hero_user_trucking_hero_client
    on trucking_hero_user (trucking_hero_client_id);

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_user to anon;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_user to authenticated;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_user to service_role;

create table trucking_hero_client_client
(
    id                       uuid                                        default gen_random_uuid()                                   not null
        primary key,
    master_client_id         uuid                                                                                                    not null
        references master_client
            on delete cascade,
    trucking_hero_client_id  uuid                                                                                                    not null
        references trucking_hero_client
            on delete cascade,
    created_by               uuid                                                                                                    not null,
    created_on               timestamp with time zone                    default CURRENT_TIMESTAMP                                   not null,
    updated_by               uuid                                                                                                    not null,
    updated_on               timestamp with time zone                    default CURRENT_TIMESTAMP                                   not null,
    master_client_permission trucking_hero_client_master_permission_enum default 'none'::trucking_hero_client_master_permission_enum not null,
    status                   record_status_enum                          default 'active'::record_status_enum                        not null,
    constraint uq_master_trucking_hero_client
        unique (master_client_id, trucking_hero_client_id)
);

alter table trucking_hero_client_client
    owner to postgres;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_client_client to anon;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_client_client to authenticated;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_client_client to service_role;

create table trucking_hero_user_role
(
    id                    uuid                     default gen_random_uuid() not null
        primary key,
    trucking_hero_user_id uuid                                               not null
        references trucking_hero_user
            on delete cascade,
    app_role              app_role_enum                                      not null,
    created_by            uuid                                               not null,
    created_on            timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by            uuid                                               not null,
    updated_on            timestamp with time zone default CURRENT_TIMESTAMP not null,
    constraint uq_trucking_hero_user_role
        unique (trucking_hero_user_id, app_role)
);

alter table trucking_hero_user_role
    owner to postgres;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_user_role to anon;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_user_role to authenticated;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_user_role to service_role;

create table load_rejection_reason
(
    id                      uuid                     default gen_random_uuid()            not null
        primary key,
    trucking_hero_client_id uuid                                                          not null
        references trucking_hero_client
            on delete cascade,
    reason                  varchar(50)                                                   not null,
    status                  record_status_enum       default 'active'::record_status_enum not null,
    created_by              uuid,
    created_on              timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by              uuid,
    updated_on              timestamp with time zone default CURRENT_TIMESTAMP            not null,
    constraint uq_load_rejection_reason_client_reason
        unique (trucking_hero_client_id, reason)
);

alter table load_rejection_reason
    owner to postgres;

create index idx_load_rejection_reason_client
    on load_rejection_reason (trucking_hero_client_id);

grant delete, insert, references, select, trigger, truncate, update on load_rejection_reason to anon;

grant delete, insert, references, select, trigger, truncate, update on load_rejection_reason to authenticated;

grant delete, insert, references, select, trigger, truncate, update on load_rejection_reason to service_role;

create table commodity
(
    id                      uuid                     default gen_random_uuid()            not null
        primary key,
    trucking_hero_client_id uuid                                                          not null
        references trucking_hero_client
            on delete cascade,
    name                    varchar(50)                                                   not null,
    is_weighted_commodity   boolean                  default false                        not null,
    status                  record_status_enum       default 'active'::record_status_enum not null,
    created_by              uuid,
    created_on              timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by              uuid,
    updated_on              timestamp with time zone default CURRENT_TIMESTAMP            not null,
    constraint uq_commodity_client
        unique (trucking_hero_client_id, name)
);

alter table commodity
    owner to postgres;

create index idx_commodity_client
    on commodity (trucking_hero_client_id);

grant delete, insert, references, select, trigger, truncate, update on commodity to anon;

grant delete, insert, references, select, trigger, truncate, update on commodity to authenticated;

grant delete, insert, references, select, trigger, truncate, update on commodity to service_role;

create table fire_extinguisher_category
(
    id         uuid                     default gen_random_uuid()            not null
        primary key,
    name       varchar(50)                                                   not null
        constraint uq_fire_extinguisher_category_name
            unique,
    status     record_status_enum       default 'active'::record_status_enum not null,
    created_by uuid,
    created_on timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by uuid,
    updated_on timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table fire_extinguisher_category
    owner to postgres;

create index idx_fire_extinguisher_category_name
    on fire_extinguisher_category (name);

grant delete, insert, references, select, trigger, truncate, update on fire_extinguisher_category to anon;

grant delete, insert, references, select, trigger, truncate, update on fire_extinguisher_category to authenticated;

grant delete, insert, references, select, trigger, truncate, update on fire_extinguisher_category to service_role;

create table fire_extinguisher
(
    id                            uuid                     default gen_random_uuid()            not null
        primary key,
    trucking_hero_client_id       uuid                                                          not null
        references trucking_hero_client
            on delete cascade,
    name                          varchar(50)                                                   not null,
    purchased_on                  date                                                          not null,
    next_service_on               date                                                          not null,
    fire_extinguisher_category_id uuid                                                          not null
        references fire_extinguisher_category,
    size_kg                       numeric(3, 1)                                                 not null
        constraint fire_extinguisher_size_kg_check
            check (size_kg = ANY (ARRAY [1.0, 1.5, 2.0, 2.5, 3.0, 4.5, 5.0, 6.0, 9.0])),
    status                        record_status_enum       default 'active'::record_status_enum not null,
    created_by                    uuid
        constraint fk_fire_extinguisher_created_by
            references trucking_hero_user,
    created_on                    timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by                    uuid
        constraint fk_fire_extinguisher_updated_by
            references trucking_hero_user,
    updated_on                    timestamp with time zone default CURRENT_TIMESTAMP            not null,
    constraint uq_fireextinguisher_client
        unique (trucking_hero_client_id, name)
);

alter table fire_extinguisher
    owner to postgres;

create index idx_fire_extinguisher_client
    on fire_extinguisher (trucking_hero_client_id);

create index idx_fire_extinguisher_category
    on fire_extinguisher (fire_extinguisher_category_id);

grant delete, insert, references, select, trigger, truncate, update on fire_extinguisher to anon;

grant delete, insert, references, select, trigger, truncate, update on fire_extinguisher to authenticated;

grant delete, insert, references, select, trigger, truncate, update on fire_extinguisher to service_role;

create table service_interval_category
(
    id         uuid                     default gen_random_uuid()            not null
        primary key,
    name       varchar(50)                                                   not null
        constraint uq_service_interval_category_name
            unique,
    status     record_status_enum       default 'active'::record_status_enum not null,
    created_by uuid,
    created_on timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by uuid,
    updated_on timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table service_interval_category
    owner to postgres;

create index idx_service_interval_category_name
    on service_interval_category (name);

grant delete, insert, references, select, trigger, truncate, update on service_interval_category to anon;

grant delete, insert, references, select, trigger, truncate, update on service_interval_category to authenticated;

grant delete, insert, references, select, trigger, truncate, update on service_interval_category to service_role;

create table trailer
(
    id                         uuid                     default gen_random_uuid()            not null
        primary key,
    trucking_hero_client_id    uuid                                                          not null
        references trucking_hero_client
            on delete cascade,
    name                       varchar(50)                                                   not null,
    registration_number        varchar(25)                                                   not null,
    vin_number                 varchar(25),
    license_expiry_on          date                                                          not null,
    service_interval_category  uuid                                                          not null
        references service_interval_category,
    service_interval           numeric,
    last_serviced_on           date,
    last_service_odometer_km   numeric,
    make                       varchar(50),
    type                       varchar(50),
    payload_ton                numeric(6, 3),
    payload_m3                 numeric(8, 3),
    trailer_photo_doc_url      text,
    registration_photo_doc_url text,
    status                     record_status_enum       default 'active'::record_status_enum not null,
    created_by                 uuid,
    created_on                 timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by                 uuid,
    updated_on                 timestamp with time zone default CURRENT_TIMESTAMP            not null,
    constraint uq_trailer_client
        unique (trucking_hero_client_id, name)
);

alter table trailer
    owner to postgres;

create index idx_trailer_client
    on trailer (trucking_hero_client_id);

create index idx_trailer_service_interval_category
    on trailer (service_interval_category);

grant delete, insert, references, select, trigger, truncate, update on trailer to anon;

grant delete, insert, references, select, trigger, truncate, update on trailer to authenticated;

grant delete, insert, references, select, trigger, truncate, update on trailer to service_role;

create table truck
(
    id                         uuid                     default gen_random_uuid()            not null
        primary key,
    trucking_hero_client_id    uuid                                                          not null
        references trucking_hero_client
            on delete cascade,
    name                       varchar(50)                                                   not null,
    registration_number        varchar(25)                                                   not null,
    vin_number                 varchar(25)                                                   not null,
    license_expiry_on          date                                                          not null,
    service_interval_km        numeric(15, 2)                                                not null,
    service_interval_months    numeric(3),
    last_serviced_on           date                                                          not null,
    next_service_on            date,
    last_service_odometer_km   numeric(16, 2)                                                not null,
    next_service_km            numeric(16, 2),
    make                       varchar(50),
    model                      varchar(50),
    max_weight_ton             numeric(6, 3)                                                 not null,
    payload_ton                numeric(6, 3),
    payload_m3                 numeric(8, 3),
    fuel_tank_capacity_litre   numeric(16, 2)                                                not null,
    max_range_per_tank_km      numeric(8, 2)                                                 not null,
    has_cameras_onboard        boolean                  default false                        not null,
    maintenance_plan_expiry_on date,
    warranty_expiry_on         date,
    warranty_expiry_km         numeric(16, 2),
    truck_photo_doc_url        text,
    registration_photo_doc_url text,
    status                     record_status_enum       default 'active'::record_status_enum not null,
    created_by                 uuid,
    created_on                 timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by                 uuid,
    updated_on                 timestamp with time zone default CURRENT_TIMESTAMP            not null,
    constraint uq_truck_client
        unique (trucking_hero_client_id, name)
);

alter table truck
    owner to postgres;

create index idx_truck_client
    on truck (trucking_hero_client_id);

create index idx_truck_status
    on truck (status);

create index idx_truck_make
    on truck (make);

grant delete, insert, references, select, trigger, truncate, update on truck to anon;

grant delete, insert, references, select, trigger, truncate, update on truck to authenticated;

grant delete, insert, references, select, trigger, truncate, update on truck to service_role;

create table truck_trailer
(
    id         uuid                     default gen_random_uuid() not null
        primary key,
    truck_id   uuid                                               not null
        references truck
            on delete cascade,
    trailer_id uuid                                               not null
        constraint uq_truck_trailer
            unique
        references trailer
            on delete cascade,
    created_by uuid,
    created_on timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by uuid,
    updated_on timestamp with time zone default CURRENT_TIMESTAMP not null
);

alter table truck_trailer
    owner to postgres;

create index idx_truck_trailer_truck
    on truck_trailer (truck_id);

create index idx_truck_trailer_trailer
    on truck_trailer (trailer_id);

grant delete, insert, references, select, trigger, truncate, update on truck_trailer to anon;

grant delete, insert, references, select, trigger, truncate, update on truck_trailer to authenticated;

grant delete, insert, references, select, trigger, truncate, update on truck_trailer to service_role;

create table truck_fire_extinguisher
(
    id                   uuid                     default gen_random_uuid() not null
        primary key,
    truck_id             uuid                                               not null
        references truck
            on delete cascade,
    fire_extinguisher_id uuid                                               not null
        constraint uq_truck_fire_extinguisher
            unique
        references fire_extinguisher
            on delete cascade,
    created_by           uuid,
    created_on           timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by           uuid,
    updated_on           timestamp with time zone default CURRENT_TIMESTAMP not null
);

alter table truck_fire_extinguisher
    owner to postgres;

create index idx_truck_fe_truck
    on truck_fire_extinguisher (truck_id);

create index idx_truck_fe_fe
    on truck_fire_extinguisher (fire_extinguisher_id);

grant delete, insert, references, select, trigger, truncate, update on truck_fire_extinguisher to anon;

grant delete, insert, references, select, trigger, truncate, update on truck_fire_extinguisher to authenticated;

grant delete, insert, references, select, trigger, truncate, update on truck_fire_extinguisher to service_role;

create table expense_scope
(
    id          uuid                     default gen_random_uuid()            not null
        primary key,
    name        varchar(50)                                                   not null
        constraint uq_expense_scope_name
            unique,
    description text,
    status      record_status_enum       default 'active'::record_status_enum not null,
    created_by  uuid,
    created_on  timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by  uuid,
    updated_on  timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table expense_scope
    owner to postgres;

create index idx_expense_scope_name
    on expense_scope (name);

grant delete, insert, references, select, trigger, truncate, update on expense_scope to anon;

grant delete, insert, references, select, trigger, truncate, update on expense_scope to authenticated;

grant delete, insert, references, select, trigger, truncate, update on expense_scope to service_role;

create table expense_type
(
    id                       uuid                     default gen_random_uuid()              not null
        primary key,
    trucking_hero_client_id  uuid                                                            not null
        references trucking_hero_client
            on delete cascade,
    name                     varchar(100)                                                    not null,
    expense_scope_id         uuid                                                            not null
        references expense_scope,
    is_driver_expense        boolean                  default false                          not null,
    max_expense_amount       numeric(16, 2),
    expense_allocation       expense_allocation_enum  default 'Same Amount per Truck'::expense_allocation_enum,
    is_copy_previous_enabled boolean                  default false                          not null,
    status                   record_status_enum       default 'active'::record_status_enum   not null,
    created_by               uuid,
    created_on               timestamp with time zone default CURRENT_TIMESTAMP              not null,
    updated_by               uuid,
    updated_on               timestamp with time zone default CURRENT_TIMESTAMP              not null,
    vat_rate_type            vat_rate_type_enum       default 'standard'::vat_rate_type_enum not null,
    system_code              varchar(30),
    constraint uq_expense_type_client
        unique (trucking_hero_client_id, name)
);

comment on column expense_type.vat_rate_type is 'VAT rate classification (standard, zero-rated, exempt) applicable to this expense type';

alter table expense_type
    owner to postgres;

create index idx_expense_type_client
    on expense_type (trucking_hero_client_id);

create index idx_expense_type_scope
    on expense_type (expense_scope_id);

create unique index uq_expense_type_system_code
    on expense_type (trucking_hero_client_id, system_code)
    where (system_code IS NOT NULL);

grant delete, insert, references, select, trigger, truncate, update on expense_type to anon;

grant delete, insert, references, select, trigger, truncate, update on expense_type to authenticated;

grant delete, insert, references, select, trigger, truncate, update on expense_type to service_role;

create table expense_type_truck
(
    id              uuid                     default gen_random_uuid() not null
        primary key,
    expense_type_id uuid                                               not null
        references expense_type
            on delete cascade,
    truck_id        uuid                                               not null
        references truck
            on delete cascade,
    created_by      uuid,
    created_on      timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by      uuid,
    updated_on      timestamp with time zone default CURRENT_TIMESTAMP not null,
    constraint uq_expense_type_truck
        unique (expense_type_id, truck_id)
);

alter table expense_type_truck
    owner to postgres;

create index idx_expense_type_truck_expense
    on expense_type_truck (expense_type_id);

create index idx_expense_type_truck_truck
    on expense_type_truck (truck_id);

grant delete, insert, references, select, trigger, truncate, update on expense_type_truck to anon;

grant delete, insert, references, select, trigger, truncate, update on expense_type_truck to authenticated;

grant delete, insert, references, select, trigger, truncate, update on expense_type_truck to service_role;

create table country
(
    id                     uuid                     default gen_random_uuid()            not null
        primary key,
    name                   varchar(100)                                                  not null,
    iso2_code              char(2)                                                       not null
        constraint uq_country_iso2
            unique,
    iso3_code              char(3)                                                       not null,
    iso_number             char(3)                                                       not null,
    iso_dail_prefix_number varchar(5)                                                    not null,
    status                 record_status_enum       default 'active'::record_status_enum not null,
    created_by             uuid,
    created_on             timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by             uuid,
    updated_on             timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table country
    owner to postgres;

create index idx_country_name
    on country (name);

grant delete, insert, references, select, trigger, truncate, update on country to anon;

grant delete, insert, references, select, trigger, truncate, update on country to authenticated;

grant delete, insert, references, select, trigger, truncate, update on country to service_role;

create table location_type
(
    id         uuid                     default gen_random_uuid()            not null
        primary key,
    name       varchar(150)                                                  not null
        constraint uq_location_type_name
            unique,
    status     record_status_enum       default 'active'::record_status_enum not null,
    created_by uuid,
    created_on timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by uuid,
    updated_on timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table location_type
    owner to postgres;

create index idx_location_type_name
    on location_type (name);

grant delete, insert, references, select, trigger, truncate, update on location_type to anon;

grant delete, insert, references, select, trigger, truncate, update on location_type to authenticated;

grant delete, insert, references, select, trigger, truncate, update on location_type to service_role;

create table location_lookup
(
    id                         uuid                     default gen_random_uuid()            not null
        primary key,
    location_lookup_country_id uuid                                                          not null
        references country,
    state_province             varchar(150)             default ''::character varying        not null,
    city                       varchar(150)                                                  not null,
    suburb                     varchar(150)             default ''::character varying        not null,
    status                     record_status_enum       default 'active'::record_status_enum not null,
    created_by                 uuid,
    created_on                 timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by                 uuid,
    updated_on                 timestamp with time zone default CURRENT_TIMESTAMP            not null,
    constraint uq_captured_location
        unique (location_lookup_country_id, state_province, city, suburb)
);

alter table location_lookup
    owner to postgres;

create index idx_lookup_state_province_trgm
    on location_lookup using gin (state_province gin_trgm_ops);

create index idx_lookup_city_trgm
    on location_lookup using gin (city gin_trgm_ops);

create index idx_lookup_suburb_trgm
    on location_lookup using gin (suburb gin_trgm_ops);

grant delete, insert, references, select, trigger, truncate, update on location_lookup to anon;

grant delete, insert, references, select, trigger, truncate, update on location_lookup to authenticated;

grant delete, insert, references, select, trigger, truncate, update on location_lookup to service_role;

create table location
(
    id                      uuid                     default gen_random_uuid()            not null
        primary key,
    trucking_hero_client_id uuid                                                          not null
        references trucking_hero_client
            on delete cascade,
    name                    varchar(100)                                                  not null,
    location_type_id        uuid                                                          not null
        references location_type,
    has_weight_scale        boolean                  default false                        not null,
    coordinates             geography(Point, 4326)                                        not null,
    location_country_id     uuid                                                          not null
        references country,
    address_line_1          varchar(255),
    address_line_2          varchar(255),
    suburb                  varchar(150),
    city                    varchar(150)                                                  not null,
    state_province          varchar(150),
    postal_code             varchar(10),
    status                  record_status_enum       default 'active'::record_status_enum not null,
    created_by              uuid,
    created_on              timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by              uuid,
    updated_on              timestamp with time zone default CURRENT_TIMESTAMP            not null,
    constraint uq_location_client
        unique (trucking_hero_client_id, name)
);

alter table location
    owner to postgres;

create index idx_location_client
    on location (trucking_hero_client_id);

create index idx_location_coordinates
    on location using gist (coordinates);

create index idx_location_type
    on location (location_type_id);

create index idx_location_country
    on location (location_country_id);

grant delete, insert, references, select, trigger, truncate, update on location to anon;

grant delete, insert, references, select, trigger, truncate, update on location to authenticated;

grant delete, insert, references, select, trigger, truncate, update on location to service_role;

create table location_fuel_price
(
    id                   uuid                     default gen_random_uuid() not null
        primary key,
    location_id          uuid                                               not null
        references location
            on delete cascade,
    effective_start_date date                                               not null,
    effective_end_date   date                                               not null,
    price_rand_litre     numeric(10, 2)                                     not null,
    created_by           uuid
        references auth.users
            on delete restrict,
    created_on           timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by           uuid
        references auth.users
            on delete restrict,
    updated_on           timestamp with time zone default CURRENT_TIMESTAMP not null,
    constraint exclude_overlapping_fuel_prices
        exclude using gist (location_id with =, daterange(effective_start_date, effective_end_date, '[]'::text) with &&)
);

alter table location_fuel_price
    owner to postgres;

create index idx_location_fuel_price_location
    on location_fuel_price (location_id);

grant delete, insert, references, select, trigger, truncate, update on location_fuel_price to anon;

grant delete, insert, references, select, trigger, truncate, update on location_fuel_price to authenticated;

grant delete, insert, references, select, trigger, truncate, update on location_fuel_price to service_role;

create table vat_rate
(
    id                   uuid                     default gen_random_uuid()              not null
        primary key,
    country_id           uuid                                                            not null
        references country
            on delete restrict,
    vat_rate_type        vat_rate_type_enum       default 'standard'::vat_rate_type_enum not null,
    effective_start_date date                                                            not null,
    effective_end_date   date                                                            not null,
    vat_rate_perc        numeric(15, 4)                                                  not null
        constraint chk_vat_rate_perc
            check ((vat_rate_perc >= (0)::numeric) AND (vat_rate_perc <= (100)::numeric)),
    created_by           uuid,
    created_on           timestamp with time zone default CURRENT_TIMESTAMP              not null,
    updated_by           uuid,
    updated_on           timestamp with time zone default CURRENT_TIMESTAMP              not null,
    constraint no_overlapping_vat_rate_periods
        exclude using gist (country_id with =, vat_rate_type with =, daterange(effective_start_date, effective_end_date, '[]'::text) with &&),
    constraint chk_vat_rate_dates
        check (effective_start_date <= effective_end_date)
);

alter table vat_rate
    owner to postgres;

create index idx_vat_rate_country_id
    on vat_rate (country_id);

create index idx_vat_rate_effective_dates
    on vat_rate (effective_start_date, effective_end_date);

grant delete, insert, references, select, trigger, truncate, update on vat_rate to anon;

grant delete, insert, references, select, trigger, truncate, update on vat_rate to authenticated;

grant delete, insert, references, select, trigger, truncate, update on vat_rate to service_role;

create table parameter_category
(
    id          uuid                     default gen_random_uuid()            not null
        primary key,
    code        varchar(50)                                                   not null
        constraint uq_parameter_category_code
            unique,
    name        varchar(100)                                                  not null,
    description text,
    status      record_status_enum       default 'active'::record_status_enum not null,
    created_by  uuid,
    created_on  timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by  uuid,
    updated_on  timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table parameter_category
    owner to postgres;

grant delete, insert, references, select, trigger, truncate, update on parameter_category to anon;

grant delete, insert, references, select, trigger, truncate, update on parameter_category to authenticated;

grant delete, insert, references, select, trigger, truncate, update on parameter_category to service_role;

create table parameter
(
    id                    uuid                     default gen_random_uuid()            not null
        primary key,
    parameter_category_id uuid                                                          not null
        references parameter_category
            on delete restrict,
    code                  varchar(100)                                                  not null
        constraint uq_parameter_code
            unique,
    name                  varchar(150)                                                  not null,
    description           text,
    value_type            varchar(20)              default 'string'::character varying  not null
        constraint parameter_value_type_check
            check ((value_type)::text = ANY
                   ((ARRAY ['string'::character varying, 'number'::character varying, 'boolean'::character varying, 'json'::character varying])::text[])),
    default_value         text                     default '0'::text                    not null,
    is_encrypted          boolean                  default false                        not null,
    is_tenant_editable    boolean                  default true                         not null,
    status                record_status_enum       default 'active'::record_status_enum not null,
    created_by            uuid,
    created_on            timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by            uuid,
    updated_on            timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table parameter
    owner to postgres;

create index idx_parameter_category_id
    on parameter (parameter_category_id);

create index idx_parameter_code_status
    on parameter (code, status);

grant delete, insert, references, select, trigger, truncate, update on parameter to anon;

grant delete, insert, references, select, trigger, truncate, update on parameter to authenticated;

grant delete, insert, references, select, trigger, truncate, update on parameter to service_role;

create table trucking_hero_client_parameter
(
    id                      uuid                     default gen_random_uuid() not null
        primary key,
    trucking_hero_client_id uuid                                               not null
        references trucking_hero_client
            on delete cascade,
    parameter_id            uuid                                               not null
        references parameter
            on delete restrict,
    value                   text                                               not null,
    created_by              uuid,
    created_on              timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by              uuid,
    updated_on              timestamp with time zone default CURRENT_TIMESTAMP not null,
    constraint uq_client_parameter
        unique (trucking_hero_client_id, parameter_id)
);

alter table trucking_hero_client_parameter
    owner to postgres;

create index idx_client_parameter_client_id
    on trucking_hero_client_parameter (trucking_hero_client_id);

create index idx_client_parameter_param_id
    on trucking_hero_client_parameter (parameter_id);

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_client_parameter to anon;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_client_parameter to authenticated;

grant delete, insert, references, select, trigger, truncate, update on trucking_hero_client_parameter to service_role;

create table load_order_status
(
    id          uuid                     default gen_random_uuid()            not null
        primary key,
    name        varchar(30)                                                   not null
        constraint uq_load_order_status_name
            unique,
    description text,
    status      record_status_enum       default 'active'::record_status_enum not null,
    created_by  uuid,
    created_on  timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by  uuid,
    updated_on  timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table load_order_status
    owner to postgres;

create index idx_load_order_status_status
    on load_order_status (status);

grant delete, insert, references, select, trigger, truncate, update on load_order_status to anon;

grant delete, insert, references, select, trigger, truncate, update on load_order_status to authenticated;

grant delete, insert, references, select, trigger, truncate, update on load_order_status to service_role;

create table trip_status
(
    id            uuid                     default gen_random_uuid()            not null
        primary key,
    name          varchar(50)                                                   not null
        constraint uq_trip_status_name
            unique,
    description   text,
    display_order integer                  default 1                            not null,
    status        record_status_enum       default 'active'::record_status_enum not null,
    created_by    uuid,
    created_on    timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by    uuid,
    updated_on    timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table trip_status
    owner to postgres;

create index idx_trip_status_status
    on trip_status (status);

create index idx_trip_status_order
    on trip_status (display_order);

grant delete, insert, references, select, trigger, truncate, update on trip_status to anon;

grant delete, insert, references, select, trigger, truncate, update on trip_status to authenticated;

grant delete, insert, references, select, trigger, truncate, update on trip_status to service_role;

create table trip_stop_type
(
    id          uuid                     default gen_random_uuid()            not null
        primary key,
    code        varchar(20)                                                   not null
        constraint uq_trip_stop_type_code
            unique,
    name        varchar(30)                                                   not null
        constraint uq_trip_stop_type_name
            unique,
    description varchar(100),
    status      record_status_enum       default 'active'::record_status_enum not null,
    created_by  uuid,
    created_on  timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by  uuid,
    updated_on  timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table trip_stop_type
    owner to postgres;

create index idx_trip_stop_type_status
    on trip_stop_type (status);

grant delete, insert, references, select, trigger, truncate, update on trip_stop_type to anon;

grant delete, insert, references, select, trigger, truncate, update on trip_stop_type to authenticated;

grant delete, insert, references, select, trigger, truncate, update on trip_stop_type to service_role;

create table invoice_status
(
    id         uuid                     default gen_random_uuid()            not null
        primary key,
    name       varchar(30)                                                   not null
        constraint uq_invoice_status_name
            unique,
    status     record_status_enum       default 'active'::record_status_enum not null,
    created_by uuid,
    created_on timestamp with time zone default CURRENT_TIMESTAMP            not null,
    updated_by uuid,
    updated_on timestamp with time zone default CURRENT_TIMESTAMP            not null
);

alter table invoice_status
    owner to postgres;

create index idx_invoice_status_status
    on invoice_status (status);

grant delete, insert, references, select, trigger, truncate, update on invoice_status to anon;

grant delete, insert, references, select, trigger, truncate, update on invoice_status to authenticated;

grant delete, insert, references, select, trigger, truncate, update on invoice_status to service_role;

create table load_order
(
    id                        uuid                     default gen_random_uuid() not null
        primary key,
    trucking_hero_client_id   uuid                                               not null
        references trucking_hero_client
            on delete cascade,
    master_client_id          uuid                                               not null
        references master_client
            on delete restrict,
    load_order_number         bigint                                             not null,
    load_order_status_id      uuid                                               not null
        references load_order_status
            on delete restrict,
    trip_status_id            uuid                                               not null
        references trip_status
            on delete restrict,
    trip_status_updated_on    timestamp with time zone default CURRENT_TIMESTAMP,
    commodity_id              uuid                                               not null
        references commodity
            on delete restrict,
    truck_id                  uuid
        references truck
            on delete restrict,
    load_confirmation_number  varchar(100),
    load_confirmation_doc_url text,
    truck_stop_order_doc_url  text,
    is_deleted                boolean                  default false             not null,
    empty_pickup_weight_ton   numeric(12, 3),
    full_pickup_weight_ton    numeric(12, 3),
    net_pickup_weight_ton     numeric(12, 3) generated always as ((full_pickup_weight_ton - empty_pickup_weight_ton)) stored,
    empty_dropoff_weight_ton  numeric(12, 3),
    full_dropoff_weight_ton   numeric(12, 3),
    net_dropoff_weight_ton    numeric(12, 3) generated always as ((full_dropoff_weight_ton - empty_dropoff_weight_ton)) stored,
    load_doc_url              text,
    offload_doc_url           text,
    proof_of_delivery_number  varchar(50),
    proof_of_delivery_doc_url text,
    load_rejection_reason_id  uuid
        references load_rejection_reason
            on delete restrict,
    cloned_load_order_number  bigint,
    created_by                uuid,
    created_on                timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by                uuid,
    updated_on                timestamp with time zone default CURRENT_TIMESTAMP not null,
    current_stop_sequence     integer                  default 1                 not null
        constraint chk_load_order_current_stop_sequence
            check (current_stop_sequence >= 1),
    constraint uq_load_order_client
        unique (trucking_hero_client_id, load_order_number)
);

alter table load_order
    owner to postgres;

create index idx_load_order_client
    on load_order (trucking_hero_client_id);

create index idx_load_order_master_client
    on load_order (master_client_id);

create index idx_load_order_truck
    on load_order (truck_id);

create index idx_load_order_commodity
    on load_order (commodity_id);

create index idx_load_order_trip_status
    on load_order (trip_status_id);

create index idx_load_order_status
    on load_order (load_order_status_id);

create index idx_load_order_rejection_reason
    on load_order (load_rejection_reason_id);

create index idx_load_order_cloned_num
    on load_order (cloned_load_order_number);

create index idx_load_order_active_truck
    on load_order (trucking_hero_client_id, truck_id)
    where (is_deleted = false);

grant delete, insert, references, select, trigger, truncate, update on load_order to anon;

grant delete, insert, references, select, trigger, truncate, update on load_order to authenticated;

grant delete, insert, references, select, trigger, truncate, update on load_order to service_role;

create table load_order_stop
(
    id                       uuid                     default gen_random_uuid() not null
        primary key,
    trucking_hero_client_id  uuid                                               not null
        references trucking_hero_client
            on delete cascade,
    load_order_id            uuid                                               not null
        references load_order
            on delete cascade,
    stop_type_id             uuid                                               not null
        references trip_stop_type
            on delete restrict,
    location_id              uuid                                               not null
        references location
            on delete restrict,
    location_sequence_number integer                                            not null,
    scheduled_date           date,
    scheduled_time           time,
    alternative_route_url    text,
    odometer_km              numeric(15, 2),
    odometer_photo_url       text,
    queue_order_number       integer,
    queue_updated_on         timestamp with time zone,
    created_by               uuid,
    created_on               timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by               uuid,
    updated_on               timestamp with time zone default CURRENT_TIMESTAMP not null,
    is_completed             boolean                  default false             not null,
    completed_on             timestamp with time zone
);

alter table load_order_stop
    owner to postgres;

create index idx_load_order_stop_client
    on load_order_stop (trucking_hero_client_id);

create index idx_load_order_stop_load
    on load_order_stop (load_order_id);

create index idx_load_order_stop_type
    on load_order_stop (stop_type_id);

create index idx_load_order_stop_location
    on load_order_stop (location_id);

create index idx_load_order_stop_seq
    on load_order_stop (load_order_id, location_sequence_number);

create index idx_load_order_stop_completed
    on load_order_stop (load_order_id, is_completed);

grant delete, insert, references, select, trigger, truncate, update on load_order_stop to anon;

grant delete, insert, references, select, trigger, truncate, update on load_order_stop to authenticated;

grant delete, insert, references, select, trigger, truncate, update on load_order_stop to service_role;

create table load_order_driver
(
    id                      uuid                     default gen_random_uuid() not null
        primary key,
    trucking_hero_client_id uuid                                               not null
        references trucking_hero_client
            on delete cascade,
    load_order_id           uuid                                               not null
        references load_order
            on delete cascade,
    driver_id               uuid                                               not null
        references trucking_hero_user
            on delete restrict,
    is_takeover_driver      boolean                  default false             not null,
    created_by              uuid,
    created_on              timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by              uuid,
    updated_on              timestamp with time zone default CURRENT_TIMESTAMP not null
);

alter table load_order_driver
    owner to postgres;

create index idx_load_order_driver_client
    on load_order_driver (trucking_hero_client_id);

create index idx_load_order_driver_load
    on load_order_driver (load_order_id);

create index idx_load_order_driver_driver
    on load_order_driver (driver_id);

grant delete, insert, references, select, trigger, truncate, update on load_order_driver to anon;

grant delete, insert, references, select, trigger, truncate, update on load_order_driver to authenticated;

grant delete, insert, references, select, trigger, truncate, update on load_order_driver to service_role;

create table load_order_message
(
    id                      uuid                     default gen_random_uuid() not null
        primary key,
    trucking_hero_client_id uuid                                               not null
        references trucking_hero_client
            on delete cascade,
    load_order_id           uuid                                               not null
        references load_order
            on delete cascade,
    sender_user_id          uuid                                               not null
        references trucking_hero_user
            on delete restrict,
    message_text            text                                               not null,
    is_acknowledged         boolean                  default false             not null,
    acknowledged_by         uuid
                                                                               references trucking_hero_user
                                                                                   on delete set null,
    acknowledged_on         timestamp with time zone,
    created_by              uuid,
    created_on              timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by              uuid,
    updated_on              timestamp with time zone default CURRENT_TIMESTAMP not null
);

alter table load_order_message
    owner to postgres;

create index idx_load_order_message_client
    on load_order_message (trucking_hero_client_id);

create index idx_load_order_message_load
    on load_order_message (load_order_id);

create index idx_load_order_message_sender
    on load_order_message (sender_user_id);

create index idx_load_order_message_ack
    on load_order_message (is_acknowledged);

grant delete, insert, references, select, trigger, truncate, update on load_order_message to anon;

grant delete, insert, references, select, trigger, truncate, update on load_order_message to authenticated;

grant delete, insert, references, select, trigger, truncate, update on load_order_message to service_role;

create table load_order_invoice
(
    id                        uuid                     default gen_random_uuid() not null
        primary key,
    trucking_hero_client_id   uuid                                               not null
        references trucking_hero_client
            on delete cascade,
    load_order_id             uuid                                               not null
        constraint uq_load_order_invoice_load_order
            unique
        references load_order
            on delete cascade,
    invoice_number            varchar(100),
    invoice_date              date,
    invoice_status_id         uuid                                               not null
        references invoice_status
            on delete restrict,
    is_documents_checked      boolean                  default false             not null,
    is_physical_docs_received boolean                  default false             not null,
    invoice_sent_date         date,
    invoice_paid_date         date,
    weight_invoiced_ton       numeric(12, 3),
    price_per_ton_excl_vat    numeric(12, 3),
    invoice_amount_excl_vat   numeric(12, 3) generated always as ((weight_invoiced_ton * price_per_ton_excl_vat)) stored,
    vat_rate_perc             numeric(15, 4)           default 15.0000           not null,
    vat_amount                numeric(12, 3) generated always as (((weight_invoiced_ton * price_per_ton_excl_vat) * (vat_rate_perc / 100.00))) stored,
    invoiced_amount_incl_vat  numeric(12, 3) generated always as (((weight_invoiced_ton * price_per_ton_excl_vat) *
                                                                   (1.00 + (vat_rate_perc / 100.00)))) stored,
    created_by                uuid,
    created_on                timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by                uuid,
    updated_on                timestamp with time zone default CURRENT_TIMESTAMP not null,
    constraint uq_client_invoice_number
        unique (trucking_hero_client_id, invoice_number)
);

alter table load_order_invoice
    owner to postgres;

create index idx_load_order_invoice_client
    on load_order_invoice (trucking_hero_client_id);

create index idx_load_order_invoice_load
    on load_order_invoice (load_order_id);

create index idx_load_order_invoice_status
    on load_order_invoice (invoice_status_id);

grant delete, insert, references, select, trigger, truncate, update on load_order_invoice to anon;

grant delete, insert, references, select, trigger, truncate, update on load_order_invoice to authenticated;

grant delete, insert, references, select, trigger, truncate, update on load_order_invoice to service_role;

create table expense_header
(
    id                         uuid                     default gen_random_uuid()                 not null
        primary key,
    trucking_hero_client_id    uuid                                                               not null
        references trucking_hero_client
            on delete cascade,
    expense_number             bigint                                                             not null,
    expense_type_id            uuid                                                               not null
        references expense_type
            on delete restrict,
    expense_date               date                     default CURRENT_DATE                      not null,
    status                     expense_status_enum      default 'Incomplete'::expense_status_enum not null,
    amount_incl_vat            numeric(16, 2)           default 0.00                              not null
        constraint expense_header_amount_incl_vat_check
            check (amount_incl_vat >= (0)::numeric),
    vat_rate_perc              numeric(15, 4)           default 0.0000                            not null
        constraint expense_header_vat_rate_perc_check
            check ((vat_rate_perc >= (0)::numeric) AND (vat_rate_perc <= (100)::numeric)),
    amount_excl_vat            numeric(16, 2) generated always as (round((amount_incl_vat / (1.0 + (vat_rate_perc / 100.0))), 2)) stored,
    vat_amount                 numeric(16, 2) generated always as ((amount_incl_vat -
                                                                    round((amount_incl_vat / (1.0 + (vat_rate_perc / 100.0))), 2))) stored,
    payment_method             payment_method_enum      default 'Account'::payment_method_enum    not null,
    slip_doc_url               text,
    driver_id                  uuid
        references trucking_hero_user
            on delete restrict,
    supplier_order_number      varchar(100),
    supplier_order_doc_url     text,
    is_docs_checked            boolean                  default false                             not null,
    financial_reference_number varchar(100),
    has_linked_fuel_order      boolean                  default false                             not null,
    is_deleted                 boolean                  default false                             not null,
    created_by                 uuid,
    created_on                 timestamp with time zone default CURRENT_TIMESTAMP                 not null,
    updated_by                 uuid,
    updated_on                 timestamp with time zone default CURRENT_TIMESTAMP                 not null,
    constraint uq_expense_header_client_num
        unique (trucking_hero_client_id, expense_number)
);

alter table expense_header
    owner to postgres;

create index idx_expense_header_client_date
    on expense_header (trucking_hero_client_id, expense_date);

create index idx_expense_header_client_status
    on expense_header (trucking_hero_client_id, status);

create index idx_expense_header_type
    on expense_header (expense_type_id);

create index idx_expense_header_driver
    on expense_header (driver_id);

grant delete, insert, references, select, trigger, truncate, update on expense_header to anon;

grant delete, insert, references, select, trigger, truncate, update on expense_header to authenticated;

grant delete, insert, references, select, trigger, truncate, update on expense_header to service_role;

create table expense_fuel_detail
(
    expense_header_id       uuid                                               not null
        primary key
        references expense_header
            on delete cascade,
    trucking_hero_client_id uuid                                               not null
        references trucking_hero_client
            on delete cascade,
    location_id             uuid                                               not null
        references location
            on delete restrict,
    litres_pumped           numeric(16, 2)
        constraint expense_fuel_detail_litres_pumped_check
            check ((litres_pumped IS NULL) OR (litres_pumped > (0)::numeric)),
    price_per_litre         numeric(10, 2)
        constraint expense_fuel_detail_price_per_litre_check
            check ((price_per_litre IS NULL) OR (price_per_litre >= (0)::numeric)),
    odometer_km             numeric(16, 2)
        constraint expense_fuel_detail_odometer_km_check
            check ((odometer_km IS NULL) OR (odometer_km > (0)::numeric)),
    odometer_photo_url      text,
    pump_photo_1_url        text,
    pump_photo_2_url        text,
    created_by              uuid,
    created_on              timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by              uuid,
    updated_on              timestamp with time zone default CURRENT_TIMESTAMP not null
);

alter table expense_fuel_detail
    owner to postgres;

create index idx_expense_fuel_detail_client
    on expense_fuel_detail (trucking_hero_client_id);

create index idx_expense_fuel_detail_location
    on expense_fuel_detail (location_id);

grant delete, insert, references, select, trigger, truncate, update on expense_fuel_detail to anon;

grant delete, insert, references, select, trigger, truncate, update on expense_fuel_detail to authenticated;

grant delete, insert, references, select, trigger, truncate, update on expense_fuel_detail to service_role;

create table expense_detail
(
    id                      uuid                     default gen_random_uuid() not null
        primary key,
    trucking_hero_client_id uuid                                               not null
        references trucking_hero_client
            on delete cascade,
    expense_header_id       uuid                                               not null
        references expense_header
            on delete cascade,
    truck_id                uuid                                               not null
        references truck
            on delete restrict,
    amount_incl_vat         numeric(16, 2)           default 0.00              not null
        constraint expense_detail_amount_incl_vat_check
            check (amount_incl_vat >= (0)::numeric),
    vat_rate_perc           numeric(15, 4)           default 0.0000            not null
        constraint expense_detail_vat_rate_perc_check
            check ((vat_rate_perc >= (0)::numeric) AND (vat_rate_perc <= (100)::numeric)),
    amount_excl_vat         numeric(16, 2) generated always as (round((amount_incl_vat / (1.0 + (vat_rate_perc / 100.0))), 2)) stored,
    is_deleted              boolean                  default false             not null,
    created_by              uuid,
    created_on              timestamp with time zone default CURRENT_TIMESTAMP not null,
    updated_by              uuid,
    updated_on              timestamp with time zone default CURRENT_TIMESTAMP not null
);

alter table expense_detail
    owner to postgres;

create index idx_expense_detail_client
    on expense_detail (trucking_hero_client_id);

create index idx_expense_detail_header
    on expense_detail (expense_header_id);

create index idx_expense_detail_truck
    on expense_detail (truck_id);

grant delete, insert, references, select, trigger, truncate, update on expense_detail to anon;

grant delete, insert, references, select, trigger, truncate, update on expense_detail to authenticated;

grant delete, insert, references, select, trigger, truncate, update on expense_detail to service_role;

create view truck_current_load_view
            (load_order_id, trucking_hero_client_id, truck_id, load_order_number, is_current_load) as
WITH ranked_active_loads AS (SELECT lo.id                                                                                                                                 AS load_order_id,
                                    lo.trucking_hero_client_id,
                                    lo.truck_id,
                                    lo.load_order_number,
                                    row_number()
                                    OVER (PARTITION BY lo.trucking_hero_client_id, lo.truck_id ORDER BY (ts.name::text = 'Trip not started'::text), lo.load_order_number) AS rank_index
                             FROM load_order lo
                                      JOIN trip_status ts ON lo.trip_status_id = ts.id
                             WHERE lo.truck_id IS NOT NULL
                               AND lo.is_deleted = false
                               AND ts.name::text <> 'Done with trip'::text)
SELECT load_order_id,
       trucking_hero_client_id,
       truck_id,
       load_order_number,
       rank_index = 1 AS is_current_load
FROM ranked_active_loads;

alter table truck_current_load_view
    owner to postgres;

grant delete, insert, references, select, trigger, truncate, update on truck_current_load_view to anon;

grant delete, insert, references, select, trigger, truncate, update on truck_current_load_view to authenticated;

grant delete, insert, references, select, trigger, truncate, update on truck_current_load_view to service_role;

create view load_order_weight_variance_view
            (load_order_id, trucking_hero_client_id, load_order_number, truck_id, commodity_id, net_pickup_weight_ton,
             net_dropoff_weight_ton, weight_variance_ton, weight_variance_perc, tenant_variance_threshold_perc,
             has_weight_variance_flag)
as
SELECT id                                                                                                     AS load_order_id,
       trucking_hero_client_id,
       load_order_number,
       truck_id,
       commodity_id,
       net_pickup_weight_ton,
       net_dropoff_weight_ton,
       abs(COALESCE(net_pickup_weight_ton, 0.000) -
           COALESCE(net_dropoff_weight_ton, 0.000))                                                           AS weight_variance_ton,
       CASE
           WHEN COALESCE(net_pickup_weight_ton, 0::numeric) > 0::numeric THEN
               abs(COALESCE(net_pickup_weight_ton, 0::numeric) - COALESCE(net_dropoff_weight_ton, 0::numeric)) /
               net_pickup_weight_ton * 100.0
           ELSE 0.00
           END                                                                                                AS weight_variance_perc,
       COALESCE(get_parameter_value(trucking_hero_client_id,
                                    'WEIGHT_PERC_VARIANCE_THRESHOLD_TONS'::character varying)::numeric,
                0.00)                                                                                         AS tenant_variance_threshold_perc,
       CASE
           WHEN net_pickup_weight_ton IS NOT NULL AND net_dropoff_weight_ton IS NOT NULL AND
                net_pickup_weight_ton > 0::numeric AND
                (abs(net_pickup_weight_ton - net_dropoff_weight_ton) / net_pickup_weight_ton * 100.0) >= COALESCE(
                        get_parameter_value(trucking_hero_client_id,
                                            'WEIGHT_PERC_VARIANCE_THRESHOLD_TONS'::character varying)::numeric, 0.00)
               THEN true
           ELSE false
           END                                                                                                AS has_weight_variance_flag
FROM load_order lo
WHERE is_deleted = false;

alter table load_order_weight_variance_view
    owner to postgres;

grant delete, insert, references, select, trigger, truncate, update on load_order_weight_variance_view to anon;

grant delete, insert, references, select, trigger, truncate, update on load_order_weight_variance_view to authenticated;

grant delete, insert, references, select, trigger, truncate, update on load_order_weight_variance_view to service_role;

create function rls_auto_enable() returns event_trigger
    security definer
    SET search_path = pg_catalog
    language plpgsql
as
$$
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

alter function rls_auto_enable() owner to postgres;

grant execute on function rls_auto_enable() to anon;

grant execute on function rls_auto_enable() to authenticated;

grant execute on function rls_auto_enable() to service_role;

create function set_updated_on() returns trigger
    language plpgsql
as
$$
BEGIN
    NEW.updated_on = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

alter function set_updated_on() owner to postgres;

grant execute on function set_updated_on() to anon;

grant execute on function set_updated_on() to authenticated;

grant execute on function set_updated_on() to service_role;

create function set_update_audit_fields() returns trigger
    security definer
    language plpgsql
as
$$
DECLARE
    system_user_id UUID := '00000000-0000-0000-0000-000000000000';
BEGIN
    NEW.updated_on = CURRENT_TIMESTAMP;
    NEW.updated_by := COALESCE(auth.uid(), system_user_id);
    RETURN NEW;
END;
$$;

alter function set_update_audit_fields() owner to postgres;

grant execute on function set_update_audit_fields() to anon;

grant execute on function set_update_audit_fields() to authenticated;

grant execute on function set_update_audit_fields() to service_role;

create function set_insert_audit_fields() returns trigger
    security definer
    language plpgsql
as
$$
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

alter function set_insert_audit_fields() owner to postgres;

grant execute on function set_insert_audit_fields() to anon;

grant execute on function set_insert_audit_fields() to authenticated;

grant execute on function set_insert_audit_fields() to service_role;

create function custom_access_token_hook(event jsonb) returns jsonb
    security definer
    language plpgsql
as
$$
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

alter function custom_access_token_hook(jsonb) owner to postgres;

grant execute on function custom_access_token_hook(jsonb) to service_role;

grant execute on function custom_access_token_hook(jsonb) to supabase_auth_admin;

create function get_jwt_user_trucking_hero_client_id() returns uuid
    stable
    language sql
as
$$
  SELECT COALESCE(
    (auth.jwt() -> 'app_metadata' ->> 'trucking_hero_client_id')::uuid,
    '00000000-0000-0000-0000-000000000000'::uuid
  );
$$;

alter function get_jwt_user_trucking_hero_client_id() owner to postgres;

grant execute on function get_jwt_user_trucking_hero_client_id() to anon;

grant execute on function get_jwt_user_trucking_hero_client_id() to authenticated;

grant execute on function get_jwt_user_trucking_hero_client_id() to service_role;

create function has_role(required_role text) returns boolean
    stable
    parallel safe
    language sql
as
$$
  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(coalesce(auth.jwt() -> 'app_metadata' -> 'user_roles', '[]'::jsonb)) AS role
    WHERE role = required_role
  );
$$;

alter function has_role(text) owner to postgres;

grant execute on function has_role(text) to anon;

grant execute on function has_role(text) to authenticated;

grant execute on function has_role(text) to service_role;

create function has_any_role(required_roles text[]) returns boolean
    stable
    parallel safe
    language sql
as
$$
SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(coalesce(auth.jwt() -> 'app_metadata' -> 'user_roles', '[]'::jsonb)) AS role
    WHERE role = ANY(required_roles)
);
$$;

alter function has_any_role(text[]) owner to postgres;

grant execute on function has_any_role(text[]) to anon;

grant execute on function has_any_role(text[]) to authenticated;

grant execute on function has_any_role(text[]) to service_role;

create function is_trucking_hero_client_administrative() returns boolean
    security definer
    SET search_path = public
    language plpgsql
as
$$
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

alter function is_trucking_hero_client_administrative() owner to postgres;

grant execute on function is_trucking_hero_client_administrative() to anon;

grant execute on function is_trucking_hero_client_administrative() to authenticated;

grant execute on function is_trucking_hero_client_administrative() to service_role;

create function generate_trucking_hero_username() returns trigger
    language plpgsql
as
$$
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

alter function generate_trucking_hero_username() owner to postgres;

grant execute on function generate_trucking_hero_username() to anon;

grant execute on function generate_trucking_hero_username() to authenticated;

grant execute on function generate_trucking_hero_username() to service_role;

create function generate_trucking_hero_username_logic(p_first_name text, p_last_name text, p_client_id uuid, p_user_id uuid DEFAULT NULL::uuid) returns text
    language plpgsql
as
$$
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

alter function generate_trucking_hero_username_logic(text, text, uuid, uuid) owner to postgres;

grant execute on function generate_trucking_hero_username_logic(text, text, uuid, uuid) to anon;

grant execute on function generate_trucking_hero_username_logic(text, text, uuid, uuid) to authenticated;

grant execute on function generate_trucking_hero_username_logic(text, text, uuid, uuid) to service_role;

create procedure delete_trucking_hero_user(IN p_user_id uuid)
    language plpgsql
as
$$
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

alter procedure delete_trucking_hero_user(uuid) owner to postgres;

grant execute on procedure delete_trucking_hero_user(uuid) to anon;

grant execute on procedure delete_trucking_hero_user(uuid) to authenticated;

grant execute on procedure delete_trucking_hero_user(uuid) to service_role;

create function cleanup_inactive_trailer() returns trigger
    language plpgsql
as
$$
BEGIN
    IF NEW.status = 'inactive' AND (OLD.status IS DISTINCT FROM 'inactive') THEN
        DELETE FROM public.truck_trailer WHERE trailer_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;

alter function cleanup_inactive_trailer() owner to postgres;

grant execute on function cleanup_inactive_trailer() to anon;

grant execute on function cleanup_inactive_trailer() to authenticated;

grant execute on function cleanup_inactive_trailer() to service_role;

create function cleanup_inactive_fire_extinguisher() returns trigger
    language plpgsql
as
$$
BEGIN
    IF NEW.status = 'inactive' AND (OLD.status IS DISTINCT FROM 'inactive') THEN
        DELETE FROM public.truck_fire_extinguisher WHERE fire_extinguisher_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;

alter function cleanup_inactive_fire_extinguisher() owner to postgres;

grant execute on function cleanup_inactive_fire_extinguisher() to anon;

grant execute on function cleanup_inactive_fire_extinguisher() to authenticated;

grant execute on function cleanup_inactive_fire_extinguisher() to service_role;

create function cleanup_inactive_fire_extinguiher() returns trigger
    language plpgsql
as
$$
BEGIN
    RETURN public.cleanup_inactive_fire_extinguisher();
END;
$$;

alter function cleanup_inactive_fire_extinguiher() owner to postgres;

grant execute on function cleanup_inactive_fire_extinguiher() to anon;

grant execute on function cleanup_inactive_fire_extinguiher() to authenticated;

grant execute on function cleanup_inactive_fire_extinguiher() to service_role;

create function get_trucking_hero_username(p_user_id uuid) returns character varying
    stable
    language sql
as
$$
    SELECT COALESCE(thu.username, 'UNKNOWN')
      FROM public.trucking_hero_user thu
     WHERE thu.id = p_user_id;
$$;

alter function get_trucking_hero_username(uuid) owner to postgres;

grant execute on function get_trucking_hero_username(uuid) to anon;

grant execute on function get_trucking_hero_username(uuid) to authenticated;

grant execute on function get_trucking_hero_username(uuid) to service_role;

create function cleanup_inactive_truck() returns trigger
    language plpgsql
as
$$
BEGIN
    IF NEW.status = 'inactive' AND (OLD.status IS DISTINCT FROM 'inactive') THEN
        DELETE FROM public.expense_type_truck WHERE truck_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;

alter function cleanup_inactive_truck() owner to postgres;

grant execute on function cleanup_inactive_truck() to anon;

grant execute on function cleanup_inactive_truck() to authenticated;

grant execute on function cleanup_inactive_truck() to service_role;

create function set_limit(real) returns real
    strict
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function set_limit(real) owner to supabase_admin;

grant execute on function set_limit(real) to postgres;

grant execute on function set_limit(real) to anon;

grant execute on function set_limit(real) to authenticated;

grant execute on function set_limit(real) to service_role;

create function show_limit() returns real
    stable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function show_limit() owner to supabase_admin;

grant execute on function show_limit() to postgres;

grant execute on function show_limit() to anon;

grant execute on function show_limit() to authenticated;

grant execute on function show_limit() to service_role;

create function show_trgm(text) returns text[]
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function show_trgm(text) owner to supabase_admin;

grant execute on function show_trgm(text) to postgres;

grant execute on function show_trgm(text) to anon;

grant execute on function show_trgm(text) to authenticated;

grant execute on function show_trgm(text) to service_role;

create function similarity(text, text) returns real
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function similarity(text, text) owner to supabase_admin;

grant execute on function similarity(text, text) to postgres;

grant execute on function similarity(text, text) to anon;

grant execute on function similarity(text, text) to authenticated;

grant execute on function similarity(text, text) to service_role;

create function similarity_op(text, text) returns boolean
    stable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function similarity_op(text, text) owner to supabase_admin;

grant execute on function similarity_op(text, text) to postgres;

grant execute on function similarity_op(text, text) to anon;

grant execute on function similarity_op(text, text) to authenticated;

grant execute on function similarity_op(text, text) to service_role;

create function word_similarity(text, text) returns real
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function word_similarity(text, text) owner to supabase_admin;

grant execute on function word_similarity(text, text) to postgres;

grant execute on function word_similarity(text, text) to anon;

grant execute on function word_similarity(text, text) to authenticated;

grant execute on function word_similarity(text, text) to service_role;

create function word_similarity_op(text, text) returns boolean
    stable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function word_similarity_op(text, text) owner to supabase_admin;

grant execute on function word_similarity_op(text, text) to postgres;

grant execute on function word_similarity_op(text, text) to anon;

grant execute on function word_similarity_op(text, text) to authenticated;

grant execute on function word_similarity_op(text, text) to service_role;

create function word_similarity_commutator_op(text, text) returns boolean
    stable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function word_similarity_commutator_op(text, text) owner to supabase_admin;

grant execute on function word_similarity_commutator_op(text, text) to postgres;

grant execute on function word_similarity_commutator_op(text, text) to anon;

grant execute on function word_similarity_commutator_op(text, text) to authenticated;

grant execute on function word_similarity_commutator_op(text, text) to service_role;

create function similarity_dist(text, text) returns real
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function similarity_dist(text, text) owner to supabase_admin;

grant execute on function similarity_dist(text, text) to postgres;

grant execute on function similarity_dist(text, text) to anon;

grant execute on function similarity_dist(text, text) to authenticated;

grant execute on function similarity_dist(text, text) to service_role;

create function word_similarity_dist_op(text, text) returns real
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function word_similarity_dist_op(text, text) owner to supabase_admin;

grant execute on function word_similarity_dist_op(text, text) to postgres;

grant execute on function word_similarity_dist_op(text, text) to anon;

grant execute on function word_similarity_dist_op(text, text) to authenticated;

grant execute on function word_similarity_dist_op(text, text) to service_role;

create function word_similarity_dist_commutator_op(text, text) returns real
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function word_similarity_dist_commutator_op(text, text) owner to supabase_admin;

grant execute on function word_similarity_dist_commutator_op(text, text) to postgres;

grant execute on function word_similarity_dist_commutator_op(text, text) to anon;

grant execute on function word_similarity_dist_commutator_op(text, text) to authenticated;

grant execute on function word_similarity_dist_commutator_op(text, text) to service_role;

create function gtrgm_in(cstring) returns gtrgm
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_in(cstring) owner to supabase_admin;

grant execute on function gtrgm_in(cstring) to postgres;

grant execute on function gtrgm_in(cstring) to anon;

grant execute on function gtrgm_in(cstring) to authenticated;

grant execute on function gtrgm_in(cstring) to service_role;

create function gtrgm_out(gtrgm) returns cstring
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_out(gtrgm) owner to supabase_admin;

grant execute on function gtrgm_out(gtrgm) to postgres;

grant execute on function gtrgm_out(gtrgm) to anon;

grant execute on function gtrgm_out(gtrgm) to authenticated;

grant execute on function gtrgm_out(gtrgm) to service_role;

create function gtrgm_consistent(internal, text, smallint, oid, internal) returns boolean
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_consistent(internal, text, smallint, oid, internal) owner to supabase_admin;

grant execute on function gtrgm_consistent(internal, text, smallint, oid, internal) to postgres;

grant execute on function gtrgm_consistent(internal, text, smallint, oid, internal) to anon;

grant execute on function gtrgm_consistent(internal, text, smallint, oid, internal) to authenticated;

grant execute on function gtrgm_consistent(internal, text, smallint, oid, internal) to service_role;

create function gtrgm_distance(internal, text, smallint, oid, internal) returns double precision
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_distance(internal, text, smallint, oid, internal) owner to supabase_admin;

grant execute on function gtrgm_distance(internal, text, smallint, oid, internal) to postgres;

grant execute on function gtrgm_distance(internal, text, smallint, oid, internal) to anon;

grant execute on function gtrgm_distance(internal, text, smallint, oid, internal) to authenticated;

grant execute on function gtrgm_distance(internal, text, smallint, oid, internal) to service_role;

create function gtrgm_compress(internal) returns internal
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_compress(internal) owner to supabase_admin;

grant execute on function gtrgm_compress(internal) to postgres;

grant execute on function gtrgm_compress(internal) to anon;

grant execute on function gtrgm_compress(internal) to authenticated;

grant execute on function gtrgm_compress(internal) to service_role;

create function gtrgm_decompress(internal) returns internal
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_decompress(internal) owner to supabase_admin;

grant execute on function gtrgm_decompress(internal) to postgres;

grant execute on function gtrgm_decompress(internal) to anon;

grant execute on function gtrgm_decompress(internal) to authenticated;

grant execute on function gtrgm_decompress(internal) to service_role;

create function gtrgm_penalty(internal, internal, internal) returns internal
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_penalty(internal, internal, internal) owner to supabase_admin;

grant execute on function gtrgm_penalty(internal, internal, internal) to postgres;

grant execute on function gtrgm_penalty(internal, internal, internal) to anon;

grant execute on function gtrgm_penalty(internal, internal, internal) to authenticated;

grant execute on function gtrgm_penalty(internal, internal, internal) to service_role;

create function gtrgm_picksplit(internal, internal) returns internal
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_picksplit(internal, internal) owner to supabase_admin;

grant execute on function gtrgm_picksplit(internal, internal) to postgres;

grant execute on function gtrgm_picksplit(internal, internal) to anon;

grant execute on function gtrgm_picksplit(internal, internal) to authenticated;

grant execute on function gtrgm_picksplit(internal, internal) to service_role;

create function gtrgm_union(internal, internal) returns gtrgm
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_union(internal, internal) owner to supabase_admin;

grant execute on function gtrgm_union(internal, internal) to postgres;

grant execute on function gtrgm_union(internal, internal) to anon;

grant execute on function gtrgm_union(internal, internal) to authenticated;

grant execute on function gtrgm_union(internal, internal) to service_role;

create function gtrgm_same(gtrgm, gtrgm, internal) returns internal
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_same(gtrgm, gtrgm, internal) owner to supabase_admin;

grant execute on function gtrgm_same(gtrgm, gtrgm, internal) to postgres;

grant execute on function gtrgm_same(gtrgm, gtrgm, internal) to anon;

grant execute on function gtrgm_same(gtrgm, gtrgm, internal) to authenticated;

grant execute on function gtrgm_same(gtrgm, gtrgm, internal) to service_role;

create function gin_extract_value_trgm(text, internal) returns internal
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gin_extract_value_trgm(text, internal) owner to supabase_admin;

grant execute on function gin_extract_value_trgm(text, internal) to postgres;

grant execute on function gin_extract_value_trgm(text, internal) to anon;

grant execute on function gin_extract_value_trgm(text, internal) to authenticated;

grant execute on function gin_extract_value_trgm(text, internal) to service_role;

create function gin_extract_query_trgm(text, internal, smallint, internal, internal, internal, internal) returns internal
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gin_extract_query_trgm(text, internal, smallint, internal, internal, internal, internal) owner to supabase_admin;

grant execute on function gin_extract_query_trgm(text, internal, smallint, internal, internal, internal, internal) to postgres;

grant execute on function gin_extract_query_trgm(text, internal, smallint, internal, internal, internal, internal) to anon;

grant execute on function gin_extract_query_trgm(text, internal, smallint, internal, internal, internal, internal) to authenticated;

grant execute on function gin_extract_query_trgm(text, internal, smallint, internal, internal, internal, internal) to service_role;

create function gin_trgm_consistent(internal, smallint, text, integer, internal, internal, internal, internal) returns boolean
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gin_trgm_consistent(internal, smallint, text, integer, internal, internal, internal, internal) owner to supabase_admin;

grant execute on function gin_trgm_consistent(internal, smallint, text, integer, internal, internal, internal, internal) to postgres;

grant execute on function gin_trgm_consistent(internal, smallint, text, integer, internal, internal, internal, internal) to anon;

grant execute on function gin_trgm_consistent(internal, smallint, text, integer, internal, internal, internal, internal) to authenticated;

grant execute on function gin_trgm_consistent(internal, smallint, text, integer, internal, internal, internal, internal) to service_role;

create function gin_trgm_triconsistent(internal, smallint, text, integer, internal, internal, internal) returns "char"
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gin_trgm_triconsistent(internal, smallint, text, integer, internal, internal, internal) owner to supabase_admin;

grant execute on function gin_trgm_triconsistent(internal, smallint, text, integer, internal, internal, internal) to postgres;

grant execute on function gin_trgm_triconsistent(internal, smallint, text, integer, internal, internal, internal) to anon;

grant execute on function gin_trgm_triconsistent(internal, smallint, text, integer, internal, internal, internal) to authenticated;

grant execute on function gin_trgm_triconsistent(internal, smallint, text, integer, internal, internal, internal) to service_role;

create function strict_word_similarity(text, text) returns real
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function strict_word_similarity(text, text) owner to supabase_admin;

grant execute on function strict_word_similarity(text, text) to postgres;

grant execute on function strict_word_similarity(text, text) to anon;

grant execute on function strict_word_similarity(text, text) to authenticated;

grant execute on function strict_word_similarity(text, text) to service_role;

create function strict_word_similarity_op(text, text) returns boolean
    stable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function strict_word_similarity_op(text, text) owner to supabase_admin;

grant execute on function strict_word_similarity_op(text, text) to postgres;

grant execute on function strict_word_similarity_op(text, text) to anon;

grant execute on function strict_word_similarity_op(text, text) to authenticated;

grant execute on function strict_word_similarity_op(text, text) to service_role;

create function strict_word_similarity_commutator_op(text, text) returns boolean
    stable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function strict_word_similarity_commutator_op(text, text) owner to supabase_admin;

grant execute on function strict_word_similarity_commutator_op(text, text) to postgres;

grant execute on function strict_word_similarity_commutator_op(text, text) to anon;

grant execute on function strict_word_similarity_commutator_op(text, text) to authenticated;

grant execute on function strict_word_similarity_commutator_op(text, text) to service_role;

create function strict_word_similarity_dist_op(text, text) returns real
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function strict_word_similarity_dist_op(text, text) owner to supabase_admin;

grant execute on function strict_word_similarity_dist_op(text, text) to postgres;

grant execute on function strict_word_similarity_dist_op(text, text) to anon;

grant execute on function strict_word_similarity_dist_op(text, text) to authenticated;

grant execute on function strict_word_similarity_dist_op(text, text) to service_role;

create function strict_word_similarity_dist_commutator_op(text, text) returns real
    immutable
    strict
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function strict_word_similarity_dist_commutator_op(text, text) owner to supabase_admin;

grant execute on function strict_word_similarity_dist_commutator_op(text, text) to postgres;

grant execute on function strict_word_similarity_dist_commutator_op(text, text) to anon;

grant execute on function strict_word_similarity_dist_commutator_op(text, text) to authenticated;

grant execute on function strict_word_similarity_dist_commutator_op(text, text) to service_role;

create function gtrgm_options(internal) returns void
    immutable
    parallel safe
    language c
as
$$
begin
-- missing source code
end;
$$;

alter function gtrgm_options(internal) owner to supabase_admin;

grant execute on function gtrgm_options(internal) to postgres;

grant execute on function gtrgm_options(internal) to anon;

grant execute on function gtrgm_options(internal) to authenticated;

grant execute on function gtrgm_options(internal) to service_role;

create function trg_sync_location_lookup() returns trigger
    language plpgsql
as
$$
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

alter function trg_sync_location_lookup() owner to postgres;

grant execute on function trg_sync_location_lookup() to anon;

grant execute on function trg_sync_location_lookup() to authenticated;

grant execute on function trg_sync_location_lookup() to service_role;

create function bulk_import_location_fuel_prices(p_records jsonb) returns jsonb
    security definer
    language plpgsql
as
$$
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

alter function bulk_import_location_fuel_prices(jsonb) owner to postgres;

grant execute on function bulk_import_location_fuel_prices(jsonb) to anon;

grant execute on function bulk_import_location_fuel_prices(jsonb) to authenticated;

grant execute on function bulk_import_location_fuel_prices(jsonb) to service_role;

create function check_parameter_tenant_editable() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function check_parameter_tenant_editable() owner to postgres;

grant execute on function check_parameter_tenant_editable() to anon;

grant execute on function check_parameter_tenant_editable() to authenticated;

grant execute on function check_parameter_tenant_editable() to service_role;

create function get_parameter_value(p_trucking_hero_client_id uuid, p_parameter_code character varying) returns text
    stable
    security definer
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function get_parameter_value(uuid, varchar) owner to postgres;

grant execute on function get_parameter_value(uuid, varchar) to authenticated;

grant execute on function get_parameter_value(uuid, varchar) to service_role;

create function get_next_load_order_number(p_trucking_hero_client_id uuid) returns bigint
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function get_next_load_order_number(uuid) owner to postgres;

grant execute on function get_next_load_order_number(uuid) to anon;

grant execute on function get_next_load_order_number(uuid) to authenticated;

grant execute on function get_next_load_order_number(uuid) to service_role;

create function set_load_order_number_trigger() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
BEGIN
  IF NEW.load_order_number IS NULL THEN
    NEW.load_order_number := public.get_next_load_order_number(NEW.trucking_hero_client_id);
  END IF;
  RETURN NEW;
END; $$;

alter function set_load_order_number_trigger() owner to postgres;

grant execute on function set_load_order_number_trigger() to anon;

grant execute on function set_load_order_number_trigger() to authenticated;

grant execute on function set_load_order_number_trigger() to service_role;

create function is_validate_load_order_edit() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function is_validate_load_order_edit() owner to postgres;

grant execute on function is_validate_load_order_edit() to anon;

grant execute on function is_validate_load_order_edit() to authenticated;

grant execute on function is_validate_load_order_edit() to service_role;

create function set_load_order_trip_status_updated_on() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
BEGIN
  IF OLD.trip_status_id IS DISTINCT FROM NEW.trip_status_id THEN
    NEW.trip_status_updated_on := CURRENT_TIMESTAMP;
  END IF;
  RETURN NEW;
END; $$;

alter function set_load_order_trip_status_updated_on() owner to postgres;

grant execute on function set_load_order_trip_status_updated_on() to anon;

grant execute on function set_load_order_trip_status_updated_on() to authenticated;

grant execute on function set_load_order_trip_status_updated_on() to service_role;

create function set_load_order_stop_queue_updated_on() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function set_load_order_stop_queue_updated_on() owner to postgres;

grant execute on function set_load_order_stop_queue_updated_on() to anon;

grant execute on function set_load_order_stop_queue_updated_on() to authenticated;

grant execute on function set_load_order_stop_queue_updated_on() to service_role;

create function reject_and_clone_load_order(p_rejected_load_order_id uuid, p_rejection_reason_id uuid, p_end_odometer_km numeric, p_end_odometer_photo_url text, p_user_id uuid) returns uuid
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function reject_and_clone_load_order(uuid, uuid, numeric, text, uuid) owner to postgres;

grant execute on function reject_and_clone_load_order(uuid, uuid, numeric, text, uuid) to anon;

grant execute on function reject_and_clone_load_order(uuid, uuid, numeric, text, uuid) to authenticated;

grant execute on function reject_and_clone_load_order(uuid, uuid, numeric, text, uuid) to service_role;

create function set_load_order_stop_completed_on() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function set_load_order_stop_completed_on() owner to postgres;

grant execute on function set_load_order_stop_completed_on() to anon;

grant execute on function set_load_order_stop_completed_on() to authenticated;

grant execute on function set_load_order_stop_completed_on() to service_role;

create function trg_provision_contractor_fuel_expense_type() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function trg_provision_contractor_fuel_expense_type() owner to postgres;

grant execute on function trg_provision_contractor_fuel_expense_type() to anon;

grant execute on function trg_provision_contractor_fuel_expense_type() to authenticated;

grant execute on function trg_provision_contractor_fuel_expense_type() to service_role;

create function trg_protect_system_fuel_expense_type() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function trg_protect_system_fuel_expense_type() owner to postgres;

grant execute on function trg_protect_system_fuel_expense_type() to anon;

grant execute on function trg_protect_system_fuel_expense_type() to authenticated;

grant execute on function trg_protect_system_fuel_expense_type() to service_role;

create function get_next_expense_number(p_trucking_hero_client_id uuid) returns bigint
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function get_next_expense_number(uuid) owner to postgres;

grant execute on function get_next_expense_number(uuid) to anon;

grant execute on function get_next_expense_number(uuid) to authenticated;

grant execute on function get_next_expense_number(uuid) to service_role;

create function set_expense_number_trigger() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
BEGIN
    IF NEW.expense_number IS NULL THEN
        NEW.expense_number := public.get_next_expense_number(NEW.trucking_hero_client_id);
    END IF;
    RETURN NEW;
END;
$$;

alter function set_expense_number_trigger() owner to postgres;

grant execute on function set_expense_number_trigger() to anon;

grant execute on function set_expense_number_trigger() to authenticated;

grant execute on function set_expense_number_trigger() to service_role;

create function cascade_expense_header_soft_delete() returns trigger
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function cascade_expense_header_soft_delete() owner to postgres;

grant execute on function cascade_expense_header_soft_delete() to anon;

grant execute on function cascade_expense_header_soft_delete() to authenticated;

grant execute on function cascade_expense_header_soft_delete() to service_role;

create function is_jwt_user_client_contractor() returns boolean
    security definer
    SET search_path = public
    language plpgsql
as
$$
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

alter function is_jwt_user_client_contractor() owner to postgres;

grant execute on function is_jwt_user_client_contractor() to anon;

grant execute on function is_jwt_user_client_contractor() to authenticated;

grant execute on function is_jwt_user_client_contractor() to service_role;

create function get_truck_prior_max_odometer(p_truck_id uuid, p_expense_date date, p_exclude_expense_id uuid DEFAULT NULL::uuid) returns numeric
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function get_truck_prior_max_odometer(uuid, date, uuid) owner to postgres;

create function save_fuel_order(p_payload jsonb) returns jsonb
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function save_fuel_order(jsonb) owner to postgres;

create function save_expense_transaction(p_payload jsonb) returns jsonb
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function save_expense_transaction(jsonb) owner to postgres;

create function recalculate_negotiated_fuel_expenses(p_expense_ids uuid[]) returns jsonb
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function recalculate_negotiated_fuel_expenses(uuid[]) owner to postgres;

create function soft_delete_expense(p_expense_id uuid) returns boolean
    SET search_path = public, pg_temp
    language plpgsql
as
$$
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

alter function soft_delete_expense(uuid) owner to postgres;

create operator % (procedure = similarity_op, leftarg = text, rightarg = text, commutator = %, join = matchingjoinsel, restrict = matchingsel);

alter operator %(text, text) owner to supabase_admin;

create operator <-> (procedure = similarity_dist, leftarg = text, rightarg = text, commutator = <->);

alter operator <->(text, text) owner to supabase_admin;

create operator family gist_trgm_ops using gist;

alter operator family gist_trgm_ops using gist add
    operator 1 %(text, text),
    operator 2 <->(text, text) for order by float_ops,
    operator 3 ~~(text,text),
    operator 4 ~~*(text,text),
    operator 5 ~(text,text),
    operator 6 ~*(text,text),
    operator 7 %>(text, text),
    operator 8 <->>(text, text) for order by float_ops,
    operator 9 %>>(text, text),
    operator 10 <->>>(text, text) for order by float_ops,
    operator 11 =(text,text),
    function 6(text, text) gtrgm_picksplit(internal, internal),
    function 7(text, text) gtrgm_same(gtrgm, gtrgm, internal),
    function 8(text, text) gtrgm_distance(internal, text, smallint, oid, internal),
    function 10(text, text) gtrgm_options(internal),
    function 2(text, text) gtrgm_union(internal, internal),
    function 3(text, text) gtrgm_compress(internal),
    function 4(text, text) gtrgm_decompress(internal),
    function 5(text, text) gtrgm_penalty(internal, internal, internal),
    function 1(text, text) gtrgm_consistent(internal, text, smallint, oid, internal);

alter operator family gist_trgm_ops using gist owner to supabase_admin;

create operator class gist_trgm_ops for type text using gist as storage gtrgm function 6(text, text) gtrgm_picksplit(internal, internal),
	function 1(text, text) gtrgm_consistent(internal, text, smallint, oid, internal),
	function 7(text, text) gtrgm_same(gtrgm, gtrgm, internal),
	function 5(text, text) gtrgm_penalty(internal, internal, internal),
	function 2(text, text) gtrgm_union(internal, internal);

alter operator class gist_trgm_ops using gist owner to supabase_admin;

create operator family gin_trgm_ops using gin;

alter operator family gin_trgm_ops using gin add
    operator 6 ~*(text,text),
    operator 7 %>(text, text),
    operator 11 =(text,text),
    operator 9 %>>(text, text),
    operator 1 %(text, text),
    operator 3 ~~(text,text),
    operator 4 ~~*(text,text),
    operator 5 ~(text,text),
    function 1(text, text) btint4cmp(integer,integer),
    function 4(text, text) gin_trgm_consistent(internal, smallint, text, integer, internal, internal, internal, internal),
    function 6(text, text) gin_trgm_triconsistent(internal, smallint, text, integer, internal, internal, internal),
    function 2(text, text) gin_extract_value_trgm(text, internal),
    function 3(text, text) gin_extract_query_trgm(text, internal, smallint, internal, internal, internal, internal);

alter operator family gin_trgm_ops using gin owner to supabase_admin;

create operator class gin_trgm_ops for type text using gin as storage integer function 3(text, text) gin_extract_query_trgm(text, internal, smallint, internal, internal, internal, internal),
	function 2(text, text) gin_extract_value_trgm(text, internal);

alter operator class gin_trgm_ops using gin owner to supabase_admin;

-- Cyclic dependencies found

create operator %> (procedure = word_similarity_commutator_op, leftarg = text, rightarg = text, commutator = <%, join = matchingjoinsel, restrict = matchingsel);

alter operator %>(text, text) owner to supabase_admin;

create operator <% (procedure = word_similarity_op, leftarg = text, rightarg = text, commutator = %>, join = matchingjoinsel, restrict = matchingsel);

alter operator <%(text, text) owner to supabase_admin;

-- Cyclic dependencies found

create operator %>> (procedure = strict_word_similarity_commutator_op, leftarg = text, rightarg = text, commutator = <<%, join = matchingjoinsel, restrict = matchingsel);

alter operator %>>(text, text) owner to supabase_admin;

create operator <<% (procedure = strict_word_similarity_op, leftarg = text, rightarg = text, commutator = %>>, join = matchingjoinsel, restrict = matchingsel);

alter operator <<%(text, text) owner to supabase_admin;

-- Cyclic dependencies found

create operator <->> (procedure = word_similarity_dist_commutator_op, leftarg = text, rightarg = text, commutator = <<->);

alter operator <->>(text, text) owner to supabase_admin;

create operator <<-> (procedure = word_similarity_dist_op, leftarg = text, rightarg = text, commutator = <->>);

alter operator <<->(text, text) owner to supabase_admin;

-- Cyclic dependencies found

create operator <->>> (procedure = strict_word_similarity_dist_commutator_op, leftarg = text, rightarg = text, commutator = <<<->);

alter operator <->>>(text, text) owner to supabase_admin;

create operator <<<-> (procedure = strict_word_similarity_dist_op, leftarg = text, rightarg = text, commutator = <->>>);

alter operator <<<->(text, text) owner to supabase_admin;

