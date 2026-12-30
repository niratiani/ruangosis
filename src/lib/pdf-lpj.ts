import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  divisions,
  financeLedger,
  meetings,
  periods,
  programs,
  schoolSettings,
  tasks,
  users,
} from "@/db/schema";
import {
  formatDateId,
  formatDateTimeId,
  formatRupiah,
  PROGRAM_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from "./utils";

export interface LpjExportInput {
  programId: string;
}

export interface GeneratedLpjResult {
  bytes: Uint8Array;
  fileName: string;
  programTitle: string;
}

/**
 * Normalisasi karakter di luar WinAnsi agar font standar PDF-lib tidak gagal render.
 */
function sanitizePdfText(raw: string): string {
  return raw
    .replaceAll("–", "-")
    .replaceAll("—", "-")
    .replaceAll("“", '"')
    .replaceAll("”", '"')
    .replaceAll("‘", "'")
    .replaceAll("’", "'")
    .replaceAll("…", "...")
    .replaceAll("→", "->")
    .replaceAll("•", "-")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const safe = sanitizePdfText(text).replace(/\r/g, "");
  const paragraphs = safe.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [""];
}

/**
 * Generator Draf LPJ PDF otomatis (PRD v2.0 FR-07).
 * Merangkum identitas sekolah dari `school_settings`, metadata proker, daftar PIC & tugas,
 * notulensi rapat terkait (`tasks.source_meeting_id`), dan tabel realisasi kas.
 */
export async function generateLpjPdfDraft(
  input: LpjExportInput,
): Promise<GeneratedLpjResult> {
  const [settingsRow] = await db.select().from(schoolSettings).limit(1);
  const schoolName = settingsRow?.schoolName ?? "SMAN 1 Sagaranten";
  const schoolType = settingsRow?.schoolType ?? "SMA";
  const npsn = settingsRow?.npsn ?? null;

  const [programRow] = await db
    .select({
      id: programs.id,
      periodId: programs.periodId,
      divisionId: programs.divisionId,
      leadUserId: programs.leadUserId,
      leadName: users.fullName,
      missionIdx: programs.missionIdx,
      title: programs.title,
      summary: programs.summary,
      locationRoom: programs.locationRoom,
      rabAmount: programs.rabAmount,
      status: programs.status,
      startDate: programs.startDate,
      endDate: programs.endDate,
    })
    .from(programs)
    .innerJoin(users, eq(programs.leadUserId, users.id))
    .where(eq(programs.id, input.programId))
    .limit(1);

  if (!programRow) {
    throw new Error("Program kerja tidak ditemukan.");
  }

  const [periodRow, divisionRow, programTasks, ledgerRows] = await Promise.all([
    db
      .select()
      .from(periods)
      .where(eq(periods.id, programRow.periodId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select()
      .from(divisions)
      .where(eq(divisions.id, programRow.divisionId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        assigneeId: tasks.assigneeId,
        assigneeName: users.fullName,
        dueDate: tasks.dueDate,
        sourceMeetingId: tasks.sourceMeetingId,
      })
      .from(tasks)
      .leftJoin(users, eq(tasks.assigneeId, users.id))
      .where(eq(tasks.programId, programRow.id))
      .orderBy(asc(tasks.createdAt)),
    db
      .select({
        id: financeLedger.id,
        type: financeLedger.type,
        amount: financeLedger.amount,
        note: financeLedger.note,
        receiptKey: financeLedger.receiptKey,
        createdAt: financeLedger.createdAt,
        creatorName: users.fullName,
      })
      .from(financeLedger)
      .innerJoin(users, eq(financeLedger.createdBy, users.id))
      .where(eq(financeLedger.programId, programRow.id))
      .orderBy(asc(financeLedger.createdAt)),
  ]);

  // Kumpulkan rapat terkait: dari source_meeting_id tugas atau rapat internal divisi pada periode yang sama
  const sourceMeetingIds = Array.from(
    new Set(
      programTasks
        .map((t) => t.sourceMeetingId)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const periodMeetings = await db
    .select()
    .from(meetings)
    .where(and(eq(meetings.periodId, programRow.periodId)))
    .orderBy(desc(meetings.scheduledAt));

  const relatedMeetings = periodMeetings.filter(
    (m) =>
      sourceMeetingIds.includes(m.id) ||
      m.divisionId === programRow.divisionId ||
      m.divisionId === null,
  ).slice(0, 5);

  const totalIn = ledgerRows
    .filter((r) => r.type === "IN")
    .reduce((sum, r) => sum + r.amount, 0);
  const totalOut = ledgerRows
    .filter((r) => r.type === "OUT")
    .reduce((sum, r) => sum + r.amount, 0);
  const remaining = programRow.rabAmount - totalOut;

  const uniquePics = Array.from(
    new Set(
      [
        `${programRow.leadName} (PIC Utama)`,
        ...programTasks
          .map((t) => t.assigneeName)
          .filter((name): name is string => Boolean(name)),
      ],
    ),
  );

  // Bangun PDF multi-halaman A4 (595.28 x 841.89 pt)
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Draf LPJ - ${programRow.title}`);
  pdfDoc.setAuthor(`RuangOSIS ${schoolName}`);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const PAGE_WIDTH = 595.28;
  const PAGE_HEIGHT = 841.89;
  const MARGIN = 48;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

  const colorInk = rgb(15 / 255, 23 / 255, 42 / 255); // #0F172A
  const colorMuted = rgb(71 / 255, 85 / 255, 105 / 255); // #475569
  const colorCobalt = rgb(29 / 255, 78 / 255, 216 / 255); // #1D4ED8
  const colorTeal = rgb(15 / 255, 118 / 255, 110 / 255); // #0F766E
  const colorLine = rgb(203 / 255, 213 / 255, 225 / 255); // #CBD5E1
  const colorSoft = rgb(248 / 255, 250 / 255, 252 / 255); // #F8FAFC

  let page: PDFPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN + 28) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(34);
    y -= 10;
    page.drawText(sanitizePdfText(title), {
      x: MARGIN,
      y,
      size: 12,
      font: fontBold,
      color: colorCobalt,
    });
    y -= 6;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 1.2,
      color: colorInk,
    });
    y -= 14;
  };

  const drawParagraph = (text: string, size = 9.5, color = colorInk) => {
    const lines = wrapText(text, fontRegular, size, CONTENT_WIDTH);
    for (const line of lines) {
      ensureSpace(size + 5);
      if (line) {
        page.drawText(line, { x: MARGIN, y, size, font: fontRegular, color });
      }
      y -= size + 4.5;
    }
  };

  // Kop Surat / Header Identitas Sekolah
  page.drawText(
    sanitizePdfText(`ORGANISASI SISWA INTRA SEKOLAH (OSIS)`),
    { x: MARGIN, y, size: 10, font: fontBold, color: colorCobalt },
  );
  y -= 18;
  page.drawText(sanitizePdfText(schoolName.toUpperCase()), {
    x: MARGIN,
    y,
    size: 17,
    font: fontBold,
    color: colorInk,
  });
  y -= 14;
  const schoolMeta = [
    `Jenjang: ${schoolType}`,
    npsn ? `NPSN: ${npsn}` : null,
    `Periode: ${periodRow?.label ?? "-"}`,
  ]
    .filter(Boolean)
    .join("  |  ");
  page.drawText(sanitizePdfText(schoolMeta), {
    x: MARGIN,
    y,
    size: 9,
    font: fontRegular,
    color: colorMuted,
  });
  y -= 10;
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 2,
    color: colorInk,
  });
  y -= 24;

  // Judul Draf LPJ
  page.drawText("DRAF LAPORAN PERTANGGUNGJAWABAN (LPJ)", {
    x: MARGIN,
    y,
    size: 13,
    font: fontBold,
    color: colorInk,
  });
  y -= 18;
  page.drawText(sanitizePdfText(programRow.title), {
    x: MARGIN,
    y,
    size: 15,
    font: fontBold,
    color: colorCobalt,
  });
  y -= 22;

  // 1. Metadata Program Kerja
  drawSectionHeading("1. Identitas & Metadata Program Kerja");
  const metaRows: Array<[string, string]> = [
    [
      "Seksi Bidang",
      divisionRow ? `${divisionRow.code} - ${divisionRow.name}` : "-",
    ],
    ["PIC Utama", programRow.leadName],
    ["Terkait Misi", `Misi #${programRow.missionIdx}`],
    [
      "Jadwal Pelaksanaan",
      `${formatDateId(programRow.startDate)} s.d. ${formatDateId(programRow.endDate)}`,
    ],
    ["Lokasi / Ruangan", programRow.locationRoom || "-"],
    [
      "Status Proker",
      PROGRAM_STATUS_LABELS[programRow.status] ?? programRow.status,
    ],
    ["RAB Disetujui", formatRupiah(programRow.rabAmount)],
  ];

  for (const [label, value] of metaRows) {
    ensureSpace(16);
    page.drawText(sanitizePdfText(label), {
      x: MARGIN,
      y,
      size: 9.5,
      font: fontBold,
      color: colorMuted,
    });
    page.drawText(sanitizePdfText(`: ${value}`), {
      x: MARGIN + 130,
      y,
      size: 9.5,
      font: fontRegular,
      color: colorInk,
    });
    y -= 15;
  }

  if (programRow.summary) {
    y -= 4;
    drawParagraph(`Ringkasan: ${programRow.summary}`, 9.5, colorInk);
  }

  // 2. Daftar PIC & Realisasi Tugas
  drawSectionHeading("2. Daftar PIC & Progres Tugas Panitia");
  drawParagraph(`Tim / PIC terlibat: ${uniquePics.join(", ")}`, 9, colorMuted);
  y -= 4;

  if (programTasks.length === 0) {
    drawParagraph("Belum ada kartu tugas yang tercatat pada program kerja ini.", 9.5, colorMuted);
  } else {
    for (const [idx, task] of programTasks.entries()) {
      ensureSpace(16);
      const statusLabel = TASK_STATUS_LABELS[task.status] ?? task.status;
      const line = `${idx + 1}. ${task.title} | PIC: ${task.assigneeName ?? "-"} | Status: ${statusLabel}`;
      drawParagraph(line, 9, colorInk);
    }
  }

  // 3. Ringkasan Rapat & Notulensi Terkait
  drawSectionHeading("3. Ringkasan Rapat & Notulensi Terkait");
  if (relatedMeetings.length === 0) {
    drawParagraph("Belum ada rapat yang tertaut dengan program kerja ini.", 9.5, colorMuted);
  } else {
    for (const meeting of relatedMeetings) {
      ensureSpace(34);
      page.drawText(
        sanitizePdfText(
          `${meeting.title} (${formatDateTimeId(meeting.scheduledAt)} | ${meeting.location || "-"})`,
        ),
        { x: MARGIN, y, size: 9.5, font: fontBold, color: colorInk },
      );
      y -= 13;
      const excerpt = (meeting.minutesMd || "Belum ada notulensi.").slice(0, 420);
      drawParagraph(excerpt, 8.5, colorMuted);
      y -= 4;
    }
  }

  // 4. Tabel Realisasi Kas Digital
  drawSectionHeading("4. Realisasi Keuangan (RAB vs Realisasi)");

  ensureSpace(44);
  const boxWidth = (CONTENT_WIDTH - 16) / 3;
  const summaryBoxes = [
    { label: "RAB Disetujui", val: formatRupiah(programRow.rabAmount), col: colorInk },
    { label: "Total Pengeluaran", val: formatRupiah(totalOut), col: colorTeal },
    { label: "Sisa Saldo RAB", val: formatRupiah(remaining), col: colorCobalt },
  ];

  summaryBoxes.forEach((box, idx) => {
    const bx = MARGIN + idx * (boxWidth + 8);
    page.drawRectangle({
      x: bx,
      y: y - 34,
      width: boxWidth,
      height: 36,
      color: colorSoft,
      borderColor: colorLine,
      borderWidth: 1,
    });
    page.drawText(box.label, {
      x: bx + 8,
      y: y - 12,
      size: 7.5,
      font: fontRegular,
      color: colorMuted,
    });
    page.drawText(sanitizePdfText(box.val), {
      x: bx + 8,
      y: y - 27,
      size: 11,
      font: fontBold,
      color: box.col,
    });
  });
  y -= 48;

  if (totalIn > 0) {
    drawParagraph(
      `Total Pemasukan Tercatat (IN): ${formatRupiah(totalIn)}`,
      8.5,
      colorMuted,
    );
  }

  if (ledgerRows.length === 0) {
    drawParagraph("Belum ada transaksi buku kas pada program kerja ini.", 9.5, colorMuted);
  } else {
    // Header tabel
    ensureSpace(22);
    page.drawRectangle({
      x: MARGIN,
      y: y - 16,
      width: CONTENT_WIDTH,
      height: 18,
      color: colorSoft,
      borderColor: colorInk,
      borderWidth: 0.8,
    });
    page.drawText("Tanggal", { x: MARGIN + 6, y: y - 11, size: 8, font: fontBold, color: colorInk });
    page.drawText("Jenis", { x: MARGIN + 82, y: y - 11, size: 8, font: fontBold, color: colorInk });
    page.drawText("Uraian Transaksi", { x: MARGIN + 120, y: y - 11, size: 8, font: fontBold, color: colorInk });
    page.drawText("Nominal", { x: PAGE_WIDTH - MARGIN - 90, y: y - 11, size: 8, font: fontBold, color: colorInk });
    y -= 20;

    for (const row of ledgerRows) {
      ensureSpace(18);
      const dateLabel = formatDateId(row.createdAt);
      const typeLabel = row.type === "IN" ? "MASUK" : "KELUAR";
      const noteText = sanitizePdfText(
        `${row.note}${row.receiptKey ? " [Struk]" : ""}`.slice(0, 52),
      );
      const amountText = sanitizePdfText(
        `${row.type === "IN" ? "+" : "-"} ${formatRupiah(row.amount)}`,
      );

      page.drawText(sanitizePdfText(dateLabel), { x: MARGIN + 6, y: y - 10, size: 8, font: fontRegular, color: colorMuted });
      page.drawText(typeLabel, {
        x: MARGIN + 82,
        y: y - 10,
        size: 8,
        font: fontBold,
        color: row.type === "IN" ? colorTeal : colorInk,
      });
      page.drawText(noteText, { x: MARGIN + 120, y: y - 10, size: 8, font: fontRegular, color: colorInk });
      page.drawText(amountText, {
        x: PAGE_WIDTH - MARGIN - 90,
        y: y - 10,
        size: 8,
        font: fontBold,
        color: row.type === "IN" ? colorTeal : colorInk,
      });
      y -= 15;
      page.drawLine({
        start: { x: MARGIN, y: y + 2 },
        end: { x: PAGE_WIDTH - MARGIN, y: y + 2 },
        thickness: 0.4,
        color: colorLine,
      });
    }
  }

  // Blok tanda tangan
  ensureSpace(88);
  y -= 24;
  page.drawText(
    sanitizePdfText(`Tanggal Cetak: ${formatDateId(new Date())}`),
    { x: PAGE_WIDTH - MARGIN - 160, y, size: 9, font: fontRegular, color: colorInk },
  );
  y -= 16;
  page.drawText("Mengetahui,", { x: MARGIN, y, size: 9, font: fontRegular, color: colorMuted });
  page.drawText("Penanggung Jawab,", { x: PAGE_WIDTH - MARGIN - 160, y, size: 9, font: fontRegular, color: colorMuted });
  y -= 13;
  page.drawText("Pembina OSIS", { x: MARGIN, y, size: 9.5, font: fontBold, color: colorInk });
  page.drawText("Ketua / PIC Proker", { x: PAGE_WIDTH - MARGIN - 160, y, size: 9.5, font: fontBold, color: colorInk });
  y -= 42;
  page.drawText("( ________________________ )", { x: MARGIN, y, size: 9, font: fontRegular, color: colorMuted });
  page.drawText(sanitizePdfText(`( ${programRow.leadName} )`), {
    x: PAGE_WIDTH - MARGIN - 160,
    y,
    size: 9,
    font: fontBold,
    color: colorInk,
  });

  // Footer nomor halaman
  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    p.drawText(
      sanitizePdfText(
        `Dibuat otomatis oleh RuangOSIS - ${schoolName}   |   Halaman ${idx + 1} dari ${pages.length}`,
      ),
      {
        x: MARGIN,
        y: 22,
        size: 7.5,
        font: fontRegular,
        color: colorMuted,
      },
    );
  });

  const bytes = await pdfDoc.save();
  const safeSlug = programRow.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);

  return {
    bytes,
    fileName: `LPJ-${safeSlug || "proker"}.pdf`,
    programTitle: programRow.title,
  };
}
