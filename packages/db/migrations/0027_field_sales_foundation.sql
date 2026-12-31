-- Safe, additive-only migration for Field Sales Backend Foundation (Phase 1)
-- Does NOT alter or drop any existing tables.

CREATE TABLE IF NOT EXISTS "employee_tracking_devices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "device_identifier" text NOT NULL,
  "device_name" text,
  "platform" text NOT NULL,
  "os_version" text,
  "app_version" text,
  "is_active" boolean DEFAULT true NOT NULL,
  "registered_at" timestamp DEFAULT now() NOT NULL,
  "last_active_at" timestamp DEFAULT now() NOT NULL,
  "revoked_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "etd_user_device_uidx"
  ON "employee_tracking_devices" ("user_id", "device_identifier");
CREATE INDEX IF NOT EXISTS "etd_user_active_idx"
  ON "employee_tracking_devices" ("user_id", "is_active");

CREATE TABLE IF NOT EXISTS "employee_tracking_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "employee_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "device_id" uuid REFERENCES "employee_tracking_devices"("id") ON DELETE SET NULL,
  "started_at" timestamp DEFAULT now() NOT NULL,
  "ended_at" timestamp,
  "status" text DEFAULT 'ACTIVE' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "ets_employee_status_idx"
  ON "employee_tracking_sessions" ("employee_id", "status");
CREATE INDEX IF NOT EXISTS "ets_started_at_idx"
  ON "employee_tracking_sessions" ("started_at");

CREATE TABLE IF NOT EXISTS "employee_location_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "employee_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "session_id" uuid NOT NULL REFERENCES "employee_tracking_sessions"("id") ON DELETE CASCADE,
  "device_id" uuid REFERENCES "employee_tracking_devices"("id") ON DELETE SET NULL,
  "latitude" double precision NOT NULL,
  "longitude" double precision NOT NULL,
  "accuracy" double precision,
  "altitude" double precision,
  "speed" double precision,
  "heading" double precision,
  "captured_at" timestamp NOT NULL,
  "received_at" timestamp DEFAULT now() NOT NULL,
  "idempotency_key" text UNIQUE,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "elh_session_captured_idx"
  ON "employee_location_history" ("session_id", "captured_at");
CREATE INDEX IF NOT EXISTS "elh_employee_captured_idx"
  ON "employee_location_history" ("employee_id", "captured_at");

CREATE TABLE IF NOT EXISTS "institutions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "contact_person" text,
  "phone" text,
  "email" text,
  "address" text,
  "latitude" double precision,
  "longitude" double precision,
  "created_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "inst_active_name_idx"
  ON "institutions" ("is_active", "name");
CREATE INDEX IF NOT EXISTS "inst_created_by_idx"
  ON "institutions" ("created_by");

CREATE TABLE IF NOT EXISTS "employee_visits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "employee_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "session_id" uuid REFERENCES "employee_tracking_sessions"("id") ON DELETE SET NULL,
  "institution_id" uuid NOT NULL REFERENCES "institutions"("id") ON DELETE RESTRICT,
  "check_in_at" timestamp DEFAULT now() NOT NULL,
  "check_out_at" timestamp,
  "check_in_latitude" double precision,
  "check_in_longitude" double precision,
  "check_out_latitude" double precision,
  "check_out_longitude" double precision,
  "notes" text,
  "status" text DEFAULT 'CHECKED_IN' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "ev_employee_checkin_idx"
  ON "employee_visits" ("employee_id", "check_in_at");
CREATE INDEX IF NOT EXISTS "ev_institution_idx"
  ON "employee_visits" ("institution_id");
CREATE INDEX IF NOT EXISTS "ev_session_idx"
  ON "employee_visits" ("session_id");

CREATE TABLE IF NOT EXISTS "mobile_refresh_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "device_id" uuid REFERENCES "employee_tracking_devices"("id") ON DELETE SET NULL,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamp NOT NULL,
  "revoked_at" timestamp,
  "replaced_by_token_id" uuid,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "last_used_at" timestamp
);

CREATE INDEX IF NOT EXISTS "mrt_user_idx"
  ON "mobile_refresh_tokens" ("user_id");
CREATE INDEX IF NOT EXISTS "mrt_device_idx"
  ON "mobile_refresh_tokens" ("device_id");
