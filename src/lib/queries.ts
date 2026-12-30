import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  divisions,
  formTemplates,
  memberships,
  periods,
  schoolSettings,
  users,
  type Division,
  type DynamicFormField,
  type Period,
  type SchoolSettings,
} from "@/db/schema";

export interface PublicSchoolContext {
  settings: Pick<
    SchoolSettings,
    | "id"
    | "schoolName"
    | "npsn"
    | "schoolType"
    | "logoUrl"
    | "letterFormat"
    | "approvalStepsJson"
  >;
  activePeriod: Pick<
    Period,
    "id" | "label" | "status" | "vision" | "missionsJson"
  > | null;
  activeDivisionCount: number;
  dbConnected: boolean;
}

export const FALLBACK_SCHOOL_SETTINGS = {
  id: "fallback-school-settings",
  schoolName: "SMAN 1 Sagaranten",
  npsn: null,
  schoolType: "SMA",
  logoUrl: null,
  letterFormat: "{no}/OSIS/{sekbid}/{bulan_romawi}/{tahun}",
  approvalStepsJson: ["BPH", "MPK", "PEMBINA"],
};

/**
 * Mengambil profil sekolah dinamis, periode aktif, dan jumlah Sekbid aktif.
 * Aman dipakai di halaman publik `/login` tanpa mengekspos data internal pengurus.
 */
export async function getSchoolContext(): Promise<PublicSchoolContext> {
  try {
    const [settingsRow] = await db.select().from(schoolSettings).limit(1);
    const [activePeriodRow] = await db
      .select({
        id: periods.id,
        label: periods.label,
        status: periods.status,
        vision: periods.vision,
        missionsJson: periods.missionsJson,
      })
      .from(periods)
      .where(eq(periods.status, "ACTIVE"))
      .limit(1);

    let activeDivisionCount = 0;
    if (activePeriodRow) {
      const periodDivisions = await db
        .select({ id: divisions.id, isActive: divisions.isActive })
        .from(divisions)
        .where(eq(divisions.periodId, activePeriodRow.id));
      activeDivisionCount = periodDivisions.filter((d) => d.isActive).length;
    }

    return {
      settings: settingsRow ?? FALLBACK_SCHOOL_SETTINGS,
      activePeriod: activePeriodRow ?? null,
      activeDivisionCount,
      dbConnected: true,
    };
  } catch {
    return {
      settings: FALLBACK_SCHOOL_SETTINGS,
      activePeriod: {
        id: "",
        label: "2026/2027",
        status: "ACTIVE",
        vision: null,
        missionsJson: [],
      },
      activeDivisionCount: 10,
      dbConnected: false,
    };
  }
}

export async function getDivisionsForPeriod(
  periodId: string,
): Promise<Division[]> {
  return db
    .select()
    .from(divisions)
    .where(eq(divisions.periodId, periodId))
    .orderBy(asc(divisions.sortOrder), asc(divisions.code));
}

export async function getFormTemplateFields(
  formKey: string,
): Promise<{ title: string; fields: DynamicFormField[] }> {
  const [template] = await db
    .select()
    .from(formTemplates)
    .where(eq(formTemplates.formKey, formKey))
    .limit(1);

  if (!template) {
    return { title: formKey, fields: [] };
  }

  return {
    title: template.title,
    fields: Array.isArray(template.fieldsJson) ? template.fieldsJson : [],
  };
}

export interface ActiveMemberOption {
  userId: string;
  fullName: string;
  email: string;
  role: string;
  divisionId: string | null;
  positionTitle: string | null;
}

export async function getActiveMembersForPeriod(
  periodId: string,
): Promise<ActiveMemberOption[]> {
  return db
    .select({
      userId: users.id,
      fullName: users.fullName,
      email: users.email,
      role: memberships.role,
      divisionId: memberships.divisionId,
      positionTitle: memberships.positionTitle,
    })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(
      and(eq(memberships.periodId, periodId), eq(memberships.isActive, true)),
    )
    .orderBy(asc(users.fullName));
}

export { formatLetterPreview } from "./utils";
