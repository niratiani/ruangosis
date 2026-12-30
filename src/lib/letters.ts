const ROMAN_MONTHS = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
] as const;

export function toRomanMonth(month1To12: number): string {
  return ROMAN_MONTHS[month1To12 - 1] ?? "I";
}

export interface GenerateLetterNoParams {
  format: string;
  sequenceNo: number;
  divisionCode?: string | null;
  date?: Date;
}

/**
 * Menghasilkan nomor surat otomatis mengikuti pola dinamis `school_settings.letter_format`.
 */
export function generateLetterNumber({
  format,
  sequenceNo,
  divisionCode,
  date = new Date(),
}: GenerateLetterNoParams): string {
  const paddedNo = String(Math.max(1, sequenceNo)).padStart(3, "0");
  const romanMonth = toRomanMonth(date.getMonth() + 1);
  const year = String(date.getFullYear());
  const sekbid = (divisionCode?.trim() || "BPH").toUpperCase();

  return format
    .replaceAll("{no}", paddedNo)
    .replaceAll("{no_urut}", paddedNo)
    .replaceAll("{sekbid}", sekbid)
    .replaceAll("{kode_sekbid}", sekbid)
    .replaceAll("{bulan_romawi}", romanMonth)
    .replaceAll("{tahun}", year);
}
