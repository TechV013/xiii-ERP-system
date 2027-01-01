import { NextRequest, NextResponse } from "next/server";
import { qrPayloadForProduct, qrSvg } from "@/lib/qr";

export const dynamic = "force-dynamic";

/** GET /api/qr-label?product=<product-id>  or  ?code=<text> -> SVG QR label */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const product = params.get("product")?.trim();
  const code = params.get("code")?.trim();
  const payload = product ? qrPayloadForProduct({ name: product }) : code;

  if (!payload) {
    return NextResponse.json({ error: "Provide 'product' or 'code'." }, { status: 400 });
  }
  if (payload.length > 512) {
    return NextResponse.json({ error: "Payload too long." }, { status: 400 });
  }

  try {
    const svg = await qrSvg(payload);
    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not generate QR label." }, { status: 500 });
  }
}
