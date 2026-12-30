export function cn(
  ...inputs: Array<string | false | null | undefined>
): string {
  return inputs.filter(Boolean).join(" ");
}

export const ROLE_LABELS: Record<string, string> = {
  PEMBINA: "Pembina OSIS",
  BPH: "BPH",
  SEKBID_LEAD: "Ketua Sekbid",
  MEMBER: "Anggota",
  MPK: "MPK",
};

export function formatRoleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

export const PROGRAM_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draf",
  SUBMITTED: "Diajukan",
  REVISION: "Perlu Revisi",
  APPROVED: "Disetujui Pembina",
  ACTIVE: "Berjalan",
  DONE: "Selesai",
  CANCELLED: "Dibatalkan",
};

export const PROGRAM_STATUS_VARIANTS: Record<
  string,
  "default" | "cobalt" | "teal" | "ink" | "danger" | "amber" | "coral" | "mint" | "indigo" | "sky" | "violet"
> = {
  DRAFT: "default",
  SUBMITTED: "amber",
  REVISION: "coral",
  APPROVED: "mint",
  ACTIVE: "indigo",
  DONE: "mint",
  CANCELLED: "coral",
};

export const TASK_STATUS_LABELS: Record<string, string> = {
  TODO: "Rencana",
  IN_PROGRESS: "Dikerjakan",
  REVIEW: "Review",
  DONE: "Selesai",
};

export const TASK_PRIORITY_LABELS: Record<string, string> = {
  LOW: "Rendah",
  MEDIUM: "Sedang",
  HIGH: "Tinggi",
  URGENT: "Mendesak",
};

export const TASK_PRIORITY_VARIANTS: Record<
  string,
  "default" | "cobalt" | "teal" | "ink" | "danger" | "amber" | "coral" | "mint" | "indigo" | "sky" | "violet"
> = {
  LOW: "default",
  MEDIUM: "sky",
  HIGH: "amber",
  URGENT: "coral",
};

export type SekbidBadgeTone =
  | "mint"
  | "sky"
  | "coral"
  | "amber"
  | "violet"
  | "indigo"
  | "orange"
  | "cyan"
  | "pink"
  | "lime";

const SEKBID_TONE_BY_CODE: Record<string, SekbidBadgeTone> = {
  "SEKBID-1": "mint",
  "SEKBID-2": "cyan",
  "SEKBID-3": "orange",
  "SEKBID-4": "sky",
  "SEKBID-5": "amber",
  "SEKBID-6": "lime",
  "SEKBID-7": "coral",
  "SEKBID-8": "pink",
  "SEKBID-9": "violet",
  "SEKBID-10": "indigo",
  PLENO: "indigo",
  BPH: "indigo",
  MPK: "amber",
};

const SEKBID_TONE_POOL: readonly SekbidBadgeTone[] = [
  "indigo",
  "sky",
  "violet",
  "mint",
  "amber",
  "coral",
  "cyan",
  "pink",
  "orange",
  "lime",
];

/**
 * Mengembalikan warna pastel badge unik per kode Sekbid secara deterministik.
 * Mendukung Sekbid dinamis tambahan di luar SEKBID-1..10.
 */
export function getSekbidBadgeVariant(
  code: string | null | undefined,
): SekbidBadgeTone {
  const normalized = (code ?? "").trim().toUpperCase();
  if (!normalized) return "indigo";
  if (SEKBID_TONE_BY_CODE[normalized]) {
    return SEKBID_TONE_BY_CODE[normalized];
  }
  const numMatch = normalized.match(/(\d+)$/);
  if (numMatch?.[1]) {
    const idx = (Number(numMatch[1]) - 1) % SEKBID_TONE_POOL.length;
    return SEKBID_TONE_POOL[Math.max(0, idx)];
  }
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return SEKBID_TONE_POOL[hash % SEKBID_TONE_POOL.length];
}

const AVATAR_GRADIENTS = [
  "linear-gradient(135deg, #4F46E5, #7C3AED)",
  "linear-gradient(135deg, #0284C7, #2563EB)",
  "linear-gradient(135deg, #059669, #0D9488)",
  "linear-gradient(135deg, #D97706, #EA580C)",
  "linear-gradient(135deg, #E11D48, #DB2777)",
  "linear-gradient(135deg, #6D28D9, #4F46E5)",
] as const;

export function getUserInitials(name: string | null | undefined): string {
  const parts = (name ?? "")
    .replace(/,\s*S\.?Pd\.?/gi, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "RO";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function getAvatarGradient(name: string | null | undefined): string {
  const str = (name ?? "RuangOSIS").trim();
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export function formatLetterPreview(template: string): string {
  return template
    .replaceAll("{no}", "012")
    .replaceAll("{no_urut}", "012")
    .replaceAll("{sekbid}", "SEKBID-9")
    .replaceAll("{kode_sekbid}", "SEKBID-9")
    .replaceAll("{bulan_romawi}", "XII")
    .replaceAll("{tahun}", "2026");
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateId(dateInput: string | Date | null): string {
  if (!dateInput) return "—";
  const date =
    typeof dateInput === "string" ? new Date(`${dateInput}T00:00:00`) : dateInput;
  if (Number.isNaN(date.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTimeId(dateInput: string | Date | null): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDueCountdown(dueDate: string | null): {
  label: string;
  variant: "default" | "cobalt" | "danger" | "amber" | "coral";
} {
  if (!dueDate) {
    return { label: "Tanpa tenggat", variant: "default" };
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) {
    return { label: dueDate, variant: "default" };
  }

  const diffDays = Math.round(
    (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffDays < 0) {
    return { label: `Lewat ${Math.abs(diffDays)} hari`, variant: "coral" };
  }
  if (diffDays === 0) {
    return { label: "Hari ini", variant: "coral" };
  }
  if (diffDays <= 3) {
    return { label: `H-${diffDays}`, variant: "coral" };
  }
  if (diffDays <= 7) {
    return { label: `H-${diffDays}`, variant: "amber" };
  }
  return { label: `H-${diffDays}`, variant: "default" };
}

export function normalizeRoomName(room: string | null | undefined): string {
  return (room ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Mengecek apakah dua rentang tanggal (format YYYY-MM-DD) saling tumpang tindih (inklusif).
 */
export function hasDateOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  if (!startA || !endA || !startB || !endB) return false;
  return startA <= endB && startB <= endA;
}

/**
 * Mengekstrak baris-baris action item dari notulensi Markdown.
 * Mendukung checklist (`- [ ] ...`), daftar bernomor (`1. ...`), dan bullet (`- ...`).
 */
export function extractActionLinesFromMarkdown(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const items: string[] = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const checkboxMatch = trimmed.match(/^[-*]\s+\[[ xX]\]\s+(.+)$/);
    if (checkboxMatch?.[1]) {
      items.push(checkboxMatch[1].trim());
      continue;
    }

    const numberedMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (numberedMatch?.[1]) {
      items.push(numberedMatch[1].trim());
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (bulletMatch?.[1]) {
      items.push(bulletMatch[1].trim());
    }
  }

  return items;
}
