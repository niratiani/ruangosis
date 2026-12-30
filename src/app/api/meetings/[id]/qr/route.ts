import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { db } from "@/db";
import { meetings } from "@/db/schema";
import { getSession } from "@/lib/auth";
import {
  computeMeetingQrToken,
  generateMeetingQrSecret,
} from "@/lib/qr";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu." },
      { status: 401 },
    );
  }

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "ID rapat tidak valid." }, { status: 400 });
  }

  const [meeting] = await db
    .select({
      id: meetings.id,
      qrSecret: meetings.qrSecret,
      attendanceClosedAt: meetings.attendanceClosedAt,
    })
    .from(meetings)
    .where(eq(meetings.id, id))
    .limit(1);

  if (!meeting) {
    return NextResponse.json(
      { error: "Rapat tidak ditemukan." },
      { status: 404 },
    );
  }

  if (meeting.attendanceClosedAt) {
    return NextResponse.json({
      closed: true,
      message: "Sesi absensi rapat sudah ditutup.",
    });
  }

  // Pastikan setiap rapat memiliki qr_secret sebelum membuat token QR
  let secret = meeting.qrSecret;
  if (!secret) {
    secret = generateMeetingQrSecret();
    await db
      .update(meetings)
      .set({ qrSecret: secret })
      .where(eq(meetings.id, meeting.id));
  }

  const { shortCode, token, secondsRemaining } = computeMeetingQrToken(
    meeting.id,
    secret,
  );

  const origin = new URL(request.url).origin;
  const checkinUrl = `${origin}/meetings/${meeting.id}?checkin=${encodeURIComponent(token)}`;

  const qrDataUrl = await QRCode.toDataURL(checkinUrl, {
    width: 240,
    margin: 2,
    color: {
      dark: "#0F172A",
      light: "#FFFFFF",
    },
  });

  return NextResponse.json(
    {
      closed: false,
      shortCode,
      secondsRemaining,
      qrDataUrl,
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}
