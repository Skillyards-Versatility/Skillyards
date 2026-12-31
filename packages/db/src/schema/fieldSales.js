import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  doublePrecision,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const employeeTrackingDevices = pgTable(
  "employee_tracking_devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceIdentifier: text("device_identifier").notNull(),
    deviceName: text("device_name"),
    platform: text("platform").notNull(),
    osVersion: text("os_version"),
    appVersion: text("app_version"),
    isActive: boolean("is_active").default(true).notNull(),
    registeredAt: timestamp("registered_at").defaultNow().notNull(),
    lastActiveAt: timestamp("last_active_at").defaultNow().notNull(),
    revokedAt: timestamp("revoked_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    userDeviceUniqueIdx: uniqueIndex("etd_user_device_uidx").on(
      table.userId,
      table.deviceIdentifier,
    ),
    userActiveIdx: index("etd_user_active_idx").on(
      table.userId,
      table.isActive,
    ),
  }),
);

export const employeeTrackingSessions = pgTable(
  "employee_tracking_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id").references(() => employeeTrackingDevices.id, {
      onDelete: "set null",
    }),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    endedAt: timestamp("ended_at"),
    status: text("status").default("ACTIVE").notNull(), // ACTIVE | COMPLETED | AUTO_CLOSED
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    employeeStatusIdx: index("ets_employee_status_idx").on(
      table.employeeId,
      table.status,
    ),
    startedAtIdx: index("ets_started_at_idx").on(table.startedAt),
  }),
);

export const employeeLocationHistory = pgTable(
  "employee_location_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => employeeTrackingSessions.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id").references(() => employeeTrackingDevices.id, {
      onDelete: "set null",
    }),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    accuracy: doublePrecision("accuracy"),
    altitude: doublePrecision("altitude"),
    speed: doublePrecision("speed"),
    heading: doublePrecision("heading"),
    capturedAt: timestamp("captured_at").notNull(),
    receivedAt: timestamp("received_at").defaultNow().notNull(),
    idempotencyKey: text("idempotency_key").unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    sessionCapturedIdx: index("elh_session_captured_idx").on(
      table.sessionId,
      table.capturedAt,
    ),
    employeeCapturedIdx: index("elh_employee_captured_idx").on(
      table.employeeId,
      table.capturedAt,
    ),
  }),
);

export const institutions = pgTable(
  "institutions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    contactPerson: text("contact_person"),
    phone: text("phone"),
    email: text("email"),
    address: text("address"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    activeNameIdx: index("inst_active_name_idx").on(
      table.isActive,
      table.name,
    ),
    createdByIdx: index("inst_created_by_idx").on(table.createdBy),
  }),
);

export const employeeVisits = pgTable(
  "employee_visits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => employeeTrackingSessions.id, {
      onDelete: "set null",
    }),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "restrict" }),
    checkInAt: timestamp("check_in_at").defaultNow().notNull(),
    checkOutAt: timestamp("check_out_at"),
    checkInLatitude: doublePrecision("check_in_latitude"),
    checkInLongitude: doublePrecision("check_in_longitude"),
    checkOutLatitude: doublePrecision("check_out_latitude"),
    checkOutLongitude: doublePrecision("check_out_longitude"),
    notes: text("notes"),
    status: text("status").default("CHECKED_IN").notNull(), // CHECKED_IN | CHECKED_OUT
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    employeeCheckinIdx: index("ev_employee_checkin_idx").on(
      table.employeeId,
      table.checkInAt,
    ),
    institutionIdx: index("ev_institution_idx").on(table.institutionId),
    sessionIdx: index("ev_session_idx").on(table.sessionId),
  }),
);

export const mobileRefreshTokens = pgTable(
  "mobile_refresh_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id").references(() => employeeTrackingDevices.id, {
      onDelete: "set null",
    }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    revokedAt: timestamp("revoked_at"),
    replacedByTokenId: uuid("replaced_by_token_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastUsedAt: timestamp("last_used_at"),
  },
  (table) => ({
    userIdx: index("mrt_user_idx").on(table.userId),
    deviceIdx: index("mrt_device_idx").on(table.deviceId),
  }),
);
