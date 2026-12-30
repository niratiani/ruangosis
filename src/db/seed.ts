import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "../lib/password";
import { db, sqlClient } from "./index";
import {
  announcements,
  auditLogs,
  divisions,
  formTemplates,
  memberships,
  periods,
  schoolSettings,
  users,
  type DynamicFormField,
  type OrgRole,
} from "./schema";

/**
 * Templat bawaan 10 Seksi Bidang standar Permendiknas No. 39 Tahun 2008.
 * Bersifat dinamis di tabel `divisions` agar sekolah bebas menambah, mengubah, atau menonaktifkan.
 */
const PERMENDIKNAS_39_2008_DIVISIONS = [
  {
    code: "SEKBID-1",
    name: "Keimanan dan Ketakwaan terhadap Tuhan Yang Maha Esa",
    description:
      "Pembinaan kegiatan keagamaan, hari besar keagamaan, dan penguatan nilai spiritual siswa.",
    sortOrder: 1,
  },
  {
    code: "SEKBID-2",
    name: "Budi Pekerti Luhur atau Akhlak Mulia",
    description:
      "Penguatan tata krama, disiplin, kepedulian sosial, dan ketertiban lingkungan sekolah.",
    sortOrder: 2,
  },
  {
    code: "SEKBID-3",
    name: "Kepribadian Unggul, Wawasan Kebangsaan, dan Bela Negara",
    description:
      "Upacara bendera, kepramukaan, bela negara, dan peringatan hari besar nasional.",
    sortOrder: 3,
  },
  {
    code: "SEKBID-4",
    name: "Prestasi Akademik, Seni, dan/atau Olahraga sesuai Bakat dan Minat",
    description:
      "Koordinasi lomba akademik, festival seni, classmeeting, dan dukungan ekstrakurikuler.",
    sortOrder: 4,
  },
  {
    code: "SEKBID-5",
    name: "Demokrasi, HAM, Pendidikan Politik, Lingkungan Hidup, Kepekaan dan Toleransi Sosial",
    description:
      "Pemilihan ketua OSIS, dialog siswa, program peduli lingkungan, dan bakti sosial.",
    sortOrder: 5,
  },
  {
    code: "SEKBID-6",
    name: "Kreativitas, Keterampilan, dan Kewirausahaan",
    description:
      "Pengembangan dana usaha, bazar siswa, merchandise OSIS, dan pelatihan kewirausahaan.",
    sortOrder: 6,
  },
  {
    code: "SEKBID-7",
    name: "Kualitas Jasmani, Kesehatan, dan Gizi",
    description:
      "Kampanye pola hidup sehat, UKS, donor darah, dan pencegahan penyalahgunaan zat adiktif.",
    sortOrder: 7,
  },
  {
    code: "SEKBID-8",
    name: "Sastra dan Budaya",
    description:
      "Pengembangan literasi, mading, apresiasi sastra, dan pelestarian budaya daerah.",
    sortOrder: 8,
  },
  {
    code: "SEKBID-9",
    name: "Teknologi Informasi dan Komunikasi (TIK)",
    description:
      "Publikasi digital, dokumentasi kegiatan, media sosial resmi OSIS, dan dukungan teknis.",
    sortOrder: 9,
  },
  {
    code: "SEKBID-10",
    name: "Komunikasi dalam Bahasa Inggris",
    description:
      "Penguatan kemampuan berbahasa asing melalui English Club, debat, dan lomba bahasa.",
    sortOrder: 10,
  },
] as const;

const FORM_TEMPLATE_SEEDS: ReadonlyArray<{
  formKey: string;
  title: string;
  fieldsJson: DynamicFormField[];
}> = [
  {
    formKey: "PROGRAM_PROPOSAL",
    title: "Formulir Pengajuan Proposal Program Kerja",
    fieldsJson: [
      {
        key: "background",
        label: "Latar Belakang",
        type: "textarea",
        required: true,
        placeholder: "Jelaskan alasan dan urgensi pelaksanaan program kerja.",
      },
      {
        key: "objectives",
        label: "Tujuan Kegiatan",
        type: "textarea",
        required: true,
        placeholder: "Uraikan target hasil yang ingin dicapai.",
      },
      {
        key: "target_participants",
        label: "Sasaran & Estimasi Peserta",
        type: "text",
        required: true,
        placeholder: "Contoh: Seluruh siswa kelas X–XII (±350 orang)",
      },
      {
        key: "equipment_needs",
        label: "Kebutuhan Sarana / Inventaris",
        type: "textarea",
        required: false,
        placeholder: "Contoh: Sound system, proyektor, meja registrasi.",
      },
      {
        key: "collaboration_notes",
        label: "Catatan Kolaborasi Lintas Sekbid / Ekskul",
        type: "textarea",
        required: false,
        placeholder: "Sebutkan Sekbid atau ekstrakurikuler yang terlibat.",
      },
    ],
  },
  {
    formKey: "ASPIRASI",
    title: "Formulir Aspirasi Siswa",
    fieldsJson: [
      {
        key: "category",
        label: "Kategori Aspirasi",
        type: "select",
        required: true,
        options: [
          "Kegiatan & Program OSIS",
          "Fasilitas Sekolah",
          "Ekstrakurikuler",
          "Lingkungan & Kenyamanan",
          "Lainnya",
        ],
      },
      {
        key: "message",
        label: "Isi Aspirasi / Saran",
        type: "textarea",
        required: true,
        placeholder: "Tuliskan aspirasi, kritik membangun, atau saran Anda.",
      },
      {
        key: "class_label",
        label: "Kelas (Opsional)",
        type: "text",
        required: false,
        placeholder: "Contoh: XI-IPA 2 (kosongkan jika ingin anonim)",
      },
      {
        key: "is_anonymous",
        label: "Kirim secara anonim",
        type: "checkbox",
        required: false,
      },
    ],
  },
];

interface DemoAccountSeed {
  fullName: string;
  email: string;
  phoneWa: string;
  role: OrgRole;
  positionTitle: string;
  divisionCode: string | null;
}

const DEMO_ACCOUNTS: readonly DemoAccountSeed[] = [
  {
    fullName: "Budi Santoso, S.Pd.",
    email: "pembina@sman1sagaranten.sch.id",
    phoneWa: "081200000001",
    role: "PEMBINA",
    positionTitle: "Pembina OSIS",
    divisionCode: null,
  },
  {
    fullName: "Nadia Putri Rahmadhani",
    email: "ketua.osis@sman1sagaranten.sch.id",
    phoneWa: "081200000002",
    role: "BPH",
    positionTitle: "Ketua Umum OSIS",
    divisionCode: null,
  },
  {
    fullName: "Rizky Pratama",
    email: "sekbid9@sman1sagaranten.sch.id",
    phoneWa: "081200000003",
    role: "SEKBID_LEAD",
    positionTitle: "Ketua Sekbid 9",
    divisionCode: "SEKBID-9",
  },
  {
    fullName: "Siti Aisyah",
    email: "anggota@sman1sagaranten.sch.id",
    phoneWa: "081200000004",
    role: "MEMBER",
    positionTitle: "Anggota Sekbid 9",
    divisionCode: "SEKBID-9",
  },
  {
    fullName: "Dimas Saputra",
    email: "mpk@sman1sagaranten.sch.id",
    phoneWa: "081200000005",
    role: "MPK",
    positionTitle: "Koordinator Pengawas MPK",
    divisionCode: null,
  },
];

async function seed() {
  console.log("Memulai seeding RuangOSIS (Single-School Dynamic Edition)...");

  // 1. Pengaturan Dinamis Sekolah (1 baris utama per deployment)
  const existingSettings = await db.select().from(schoolSettings).limit(1);
  let settings = existingSettings[0];

  if (!settings) {
    const [created] = await db
      .insert(schoolSettings)
      .values({
        schoolName: "SMAN 1 Sagaranten",
        schoolType: "SMA",
        letterFormat: "{no}/OSIS/{sekbid}/{bulan_romawi}/{tahun}",
        approvalStepsJson: ["BPH", "MPK", "PEMBINA"],
      })
      .returning();
    settings = created;
  }

  // 2. Templat Formulir Dinamis (idempoten berdasarkan form_key)
  for (const template of FORM_TEMPLATE_SEEDS) {
    await db
      .insert(formTemplates)
      .values({
        formKey: template.formKey,
        title: template.title,
        fieldsJson: template.fieldsJson,
      })
      .onConflictDoNothing({ target: formTemplates.formKey });
  }

  // 3. Periode aktif 2026/2027
  await db
    .insert(periods)
    .values({
      label: "2026/2027",
      vision:
        "Mewujudkan OSIS SMAN 1 Sagaranten yang kolaboratif, transparan, berintegritas, dan berdampak nyata bagi seluruh warga sekolah.",
      missionsJson: [
        "Menjalankan tata kelola program kerja terukur yang selaras dengan visi dan misi organisasi.",
        "Meningkatkan kolaborasi lintas Seksi Bidang dan komunikasi satu pintu yang tertib.",
        "Mewujudkan pelaporan keuangan, notulensi rapat, dan LPJ yang transparan serta siap diwariskan.",
      ],
      status: "ACTIVE",
      startDate: "2026-07-01",
      endDate: "2027-06-30",
    })
    .onConflictDoNothing({ target: periods.label });

  const [period] = await db
    .select()
    .from(periods)
    .where(eq(periods.label, "2026/2027"))
    .limit(1);

  if (!period) {
    throw new Error("Gagal membuat atau menemukan periode aktif 2026/2027.");
  }

  // 4. 10 Seksi Bidang standar Permendiknas No. 39 Tahun 2008 (idempoten per period_id + code)
  const existingDivisions = await db
    .select()
    .from(divisions)
    .where(eq(divisions.periodId, period.id));

  const divisionIdByCode = new Map<string, string>(
    existingDivisions.map((div) => [div.code, div.id]),
  );

  for (const def of PERMENDIKNAS_39_2008_DIVISIONS) {
    if (divisionIdByCode.has(def.code)) {
      continue;
    }

    const [created] = await db
      .insert(divisions)
      .values({
        periodId: period.id,
        code: def.code,
        name: def.name,
        description: def.description,
        sortOrder: def.sortOrder,
        isActive: true,
      })
      .returning({ id: divisions.id, code: divisions.code });

    divisionIdByCode.set(created.code, created.id);
  }

  // 5. Akun demo & membership untuk seluruh role (PEMBINA, BPH, SEKBID_LEAD, MEMBER, MPK)
  const demoPasswordHash = hashPassword("RuangOSIS2026!");
  let pembinaUserId: string | null = null;

  for (const account of DEMO_ACCOUNTS) {
    await db
      .insert(users)
      .values({
        fullName: account.fullName,
        email: account.email,
        passwordHash: demoPasswordHash,
        phoneWa: account.phoneWa,
      })
      .onConflictDoNothing({ target: users.email });

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, account.email))
      .limit(1);

    if (!user) {
      throw new Error(`Gagal membuat user demo: ${account.email}`);
    }

    // Pastikan akun demo lama yang belum punya password_hash tetap bisa login
    if (!user.passwordHash) {
      await db
        .update(users)
        .set({ passwordHash: demoPasswordHash })
        .where(eq(users.id, user.id));
    }

    if (account.role === "PEMBINA") {
      pembinaUserId = user.id;
    }

    const divisionId = account.divisionCode
      ? (divisionIdByCode.get(account.divisionCode) ?? null)
      : null;

    await db
      .insert(memberships)
      .values({
        periodId: period.id,
        userId: user.id,
        divisionId,
        role: account.role,
        positionTitle: account.positionTitle,
        isActive: true,
      })
      .onConflictDoNothing({
        target: [memberships.periodId, memberships.userId],
      });
  }

  // 6. Contoh 1 pengumuman penting agar kartu read-receipt langsung terlihat di /dashboard
  const existingAnnouncements = await db
    .select({ id: announcements.id })
    .from(announcements)
    .where(eq(announcements.periodId, period.id))
    .limit(1);

  if (existingAnnouncements.length === 0 && pembinaUserId) {
    await db.insert(announcements).values({
      periodId: period.id,
      title: "Rapat Pleno Awal Periode 2026/2027",
      body: "Seluruh pengurus OSIS dan perwakilan MPK dimohon hadir tepat waktu untuk menyelaraskan visi-misi serta target program kerja tiap Seksi Bidang.",
      targetDivisionId: null,
      createdBy: pembinaUserId,
    });
  }

  // 7. Catat log seed awal (sekali per periode)
  const existingSeedLog = await db
    .select({ id: auditLogs.id })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.entityType, "period"),
        eq(auditLogs.entityId, period.id),
        eq(auditLogs.action, "SEED_INITIALIZED"),
      ),
    )
    .limit(1);

  if (existingSeedLog.length === 0) {
    await db.insert(auditLogs).values({
      actorId: pembinaUserId,
      entityType: "period",
      entityId: period.id,
      action: "SEED_INITIALIZED",
      payloadDiff: {
        schoolName: settings.schoolName,
        periodLabel: period.label,
        divisionCount: PERMENDIKNAS_39_2008_DIVISIONS.length,
        formTemplateCount: FORM_TEMPLATE_SEEDS.length,
        demoAccountCount: DEMO_ACCOUNTS.length,
      },
    });
  }

  console.log(
    `Seeding selesai: ${settings.schoolName} (${settings.schoolType}), periode ${period.label}, ${divisionIdByCode.size} Sekbid, ${FORM_TEMPLATE_SEEDS.length} templat formulir, ${DEMO_ACCOUNTS.length} akun demo.`,
  );
}

seed()
  .catch((error: unknown) => {
    console.error("Seeding gagal:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sqlClient.end();
  });
