import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * ENUM Types — sinkron 100% dengan PRD v2.0 Bagian 6
 * (Single-School Dynamic Edition, tanpa RLS multi-tenant).
 */
export const periodStatusEnum = pgEnum("period_status", [
  "DRAFT",
  "ACTIVE",
  "ARCHIVED",
]);

export const orgRoleEnum = pgEnum("org_role", [
  "PEMBINA",
  "BPH",
  "SEKBID_LEAD",
  "MEMBER",
  "MPK",
]);

export const programStatusEnum = pgEnum("program_status", [
  "DRAFT",
  "SUBMITTED",
  "REVISION",
  "APPROVED",
  "ACTIVE",
  "DONE",
  "CANCELLED",
]);

export const taskStatusEnum = pgEnum("task_status", [
  "TODO",
  "IN_PROGRESS",
  "REVIEW",
  "DONE",
]);

export const taskPriorityEnum = pgEnum("task_priority", [
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
]);

export const ledgerTypeEnum = pgEnum("ledger_type", ["IN", "OUT"]);

export const docTypeEnum = pgEnum("doc_type", [
  "PROPOSAL",
  "LPJ",
  "SURAT_MASUK",
  "SURAT_KELUAR",
  "LAINNYA",
]);

/**
 * Definisi field dinamis untuk form_templates.fields_json
 */
export interface DynamicFormField {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "select" | "checkbox" | "date";
  required?: boolean;
  placeholder?: string;
  options?: string[];
}

/**
 * 1. Pengaturan Dinamis Sekolah (1 baris utama per deployment)
 */
export const schoolSettings = pgTable("school_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  schoolName: varchar("school_name", { length: 160 })
    .notNull()
    .default("SMAN 1 Sagaranten"),
  npsn: varchar("npsn", { length: 8 }),
  schoolType: varchar("school_type", { length: 10 }).notNull().default("SMA"),
  logoUrl: text("logo_url"),
  letterFormat: varchar("letter_format", { length: 120 })
    .notNull()
    .default("{no}/OSIS/{sekbid}/{bulan_romawi}/{tahun}"),
  approvalStepsJson: jsonb("approval_steps_json")
    .$type<string[]>()
    .notNull()
    .default(sql`'["BPH","MPK","PEMBINA"]'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * 2. Templat Formulir Dinamis (Proposal, LPJ, Aspirasi)
 */
export const formTemplates = pgTable("form_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  formKey: varchar("form_key", { length: 40 }).notNull().unique(),
  title: varchar("title", { length: 120 }).notNull(),
  fieldsJson: jsonb("fields_json")
    .$type<DynamicFormField[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * 3. Periode Kepengurusan
 */
export const periods = pgTable("periods", {
  id: uuid("id").defaultRandom().primaryKey(),
  label: varchar("label", { length: 20 }).notNull().unique(),
  vision: text("vision"),
  missionsJson: jsonb("missions_json")
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  status: periodStatusEnum("status").notNull().default("ACTIVE"),
  startDate: date("start_date"),
  endDate: date("end_date"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * 4. Divisi / Seksi Bidang (Konfigurabel)
 */
export const divisions = pgTable(
  "divisions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => periods.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 20 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    sortOrder: smallint("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [index("divisions_period_id_idx").on(table.periodId)],
);

/**
 * 5. Users
 */
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  email: varchar("email", { length: 160 }).notNull().unique(),
  passwordHash: text("password_hash"),
  phoneWa: varchar("phone_wa", { length: 24 }),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * 6. Memberships (Peran user per periode)
 */
export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => periods.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    divisionId: uuid("division_id").references(() => divisions.id, {
      onDelete: "set null",
    }),
    role: orgRoleEnum("role").notNull().default("MEMBER"),
    positionTitle: varchar("position_title", { length: 80 }),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    unique("memberships_period_id_user_id_unique").on(
      table.periodId,
      table.userId,
    ),
  ],
);

/**
 * 7. Programs (Program Kerja)
 */
export const programs = pgTable(
  "programs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => periods.id, { onDelete: "cascade" }),
    divisionId: uuid("division_id")
      .notNull()
      .references(() => divisions.id, { onDelete: "restrict" }),
    leadUserId: uuid("lead_user_id")
      .notNull()
      .references(() => users.id),
    missionIdx: smallint("mission_idx").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    summary: text("summary"),
    locationRoom: varchar("location_room", { length: 100 }),
    rabAmount: bigint("rab_amount", { mode: "number" }).notNull().default(0),
    customFieldsJson: jsonb("custom_fields_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    status: programStatusEnum("status").notNull().default("DRAFT"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    clonedFromId: uuid("cloned_from_id").references(
      (): AnyPgColumn => programs.id,
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("programs_period_id_idx").on(table.periodId),
    index("programs_division_id_idx").on(table.divisionId),
  ],
);

/**
 * 8. Tasks (Kanban & Dependensi)
 */
export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programId: uuid("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    assigneeId: uuid("assignee_id").references(() => users.id, {
      onDelete: "set null",
    }),
    dependsOnTaskId: uuid("depends_on_task_id").references(
      (): AnyPgColumn => tasks.id,
      { onDelete: "set null" },
    ),
    sourceMeetingId: uuid("source_meeting_id"),
    title: varchar("title", { length: 180 }).notNull(),
    description: text("description"),
    status: taskStatusEnum("status").notNull().default("TODO"),
    priority: taskPriorityEnum("priority").notNull().default("MEDIUM"),
    dueDate: date("due_date"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("tasks_program_id_idx").on(table.programId),
    index("tasks_assignee_id_idx").on(table.assigneeId),
  ],
);

/**
 * 9. Meetings & Attendance
 */
export const meetings = pgTable(
  "meetings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => periods.id, { onDelete: "cascade" }),
    divisionId: uuid("division_id").references(() => divisions.id),
    title: varchar("title", { length: 160 }).notNull(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    location: varchar("location", { length: 100 }),
    minutesMd: text("minutes_md"),
    qrSecret: varchar("qr_secret", { length: 64 }),
    attendanceClosedAt: timestamp("attendance_closed_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("meetings_period_id_idx").on(table.periodId)],
);

export const meetingAttendances = pgTable(
  "meeting_attendances",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("meeting_attendances_meeting_id_user_id_unique").on(
      table.meetingId,
      table.userId,
    ),
  ],
);

/**
 * 10. Announcements & Read Receipts
 */
export const announcements = pgTable(
  "announcements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => periods.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body").notNull(),
    targetDivisionId: uuid("target_division_id").references(() => divisions.id),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("announcements_period_id_idx").on(table.periodId)],
);

export const announcementReads = pgTable(
  "announcement_reads",
  {
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "announcement_reads_pk",
      columns: [table.announcementId, table.userId],
    }),
  ],
);

/**
 * 11. Finance Ledger
 */
export const financeLedger = pgTable(
  "finance_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programId: uuid("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    type: ledgerTypeEnum("type").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    note: varchar("note", { length: 255 }).notNull(),
    receiptKey: text("receipt_key"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    verifiedBy: uuid("verified_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("finance_ledger_amount_positive_check", sql`${table.amount} > 0`),
    index("finance_ledger_program_id_idx").on(table.programId),
  ],
);

/**
 * 12. Documents & Audit Logs
 */
export const documents = pgTable(
  "documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => periods.id, { onDelete: "cascade" }),
    programId: uuid("program_id").references(() => programs.id, {
      onDelete: "set null",
    }),
    docType: docTypeEnum("doc_type").notNull(),
    letterNo: varchar("letter_no", { length: 80 }),
    title: varchar("title", { length: 180 }).notNull(),
    fileKey: text("file_key").notNull(),
    version: smallint("version").notNull().default(1),
    approvalState: programStatusEnum("approval_state")
      .notNull()
      .default("DRAFT"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("documents_period_id_idx").on(table.periodId)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id").references(() => users.id),
    entityType: varchar("entity_type", { length: 50 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    action: varchar("action", { length: 40 }).notNull(),
    payloadDiff: jsonb("payload_diff").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
  ],
);

/**
 * TypeScript inferred types untuk dipakai lintas aplikasi
 */
export type SchoolSettings = typeof schoolSettings.$inferSelect;
export type FormTemplate = typeof formTemplates.$inferSelect;
export type Period = typeof periods.$inferSelect;
export type Division = typeof divisions.$inferSelect;
export type User = typeof users.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Meeting = typeof meetings.$inferSelect;
export type MeetingAttendance = typeof meetingAttendances.$inferSelect;
export type Announcement = typeof announcements.$inferSelect;
export type AnnouncementRead = typeof announcementReads.$inferSelect;
export type FinanceLedgerEntry = typeof financeLedger.$inferSelect;
export type DocumentRecord = typeof documents.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
export type OrgRole = (typeof orgRoleEnum.enumValues)[number];
