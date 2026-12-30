import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { readPrivateReceiptWebp } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu." },
      { status: 401 },
    );
  }

  const { key } = await context.params;
  try {
    const buffer = await readPrivateReceiptWebp(key);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, max-age=900",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Bukti struk tidak ditemukan." },
      { status: 404 },
    );
  }
}
