import QRCode from "qrcode";

/** Encoded in every printed label so scanning works even for products with no EAN/UPC barcode. */
export const QR_PRODUCT_PREFIX = "XIII:PRODUCT:";

export type QrLabelProduct = {
  name: string;
  product_name: string;
  sku?: string | null;
  barcode?: string | null;
  standard_rate?: number;
};

export function qrPayloadForProduct(product: Pick<QrLabelProduct, "name">): string {
  return `${QR_PRODUCT_PREFIX}${product.name}`;
}

/**
 * Normalizes a camera/typed scan into a code that lookup_barcode understands.
 * Accepts: XIII:PRODUCT:<id>, plain barcode / SKU / product ID, JSON payloads,
 * and URLs with ?code= / ?product= / ?barcode= (or a trailing code segment).
 */
export function parseScannedCode(raw: string): string {
  const text = raw.trim();
  if (!text) return "";

  if (text.startsWith("{")) {
    try {
      const obj = JSON.parse(text) as Record<string, unknown>;
      const value = obj.code ?? obj.product ?? obj.barcode ?? obj.sku ?? obj.id;
      if (typeof value === "string" && value.trim()) return value.trim();
    } catch {
      // Not JSON; fall through to other formats.
    }
  }

  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const param = url.searchParams.get("code") ?? url.searchParams.get("product") ?? url.searchParams.get("barcode");
      if (param?.trim()) return param.trim();
      const last = url.pathname.split("/").filter(Boolean).pop();
      if (last?.trim()) return decodeURIComponent(last).trim();
    } catch {
      // Malformed URL; fall through.
    }
  }

  if (text.startsWith(QR_PRODUCT_PREFIX)) {
    return text.slice(QR_PRODUCT_PREFIX.length).trim();
  }

  return text;
}

export async function qrDataUrl(text: string, width = 220): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#1c1917", light: "#ffffff" },
  });
}

export async function qrSvg(text: string, width = 220): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    width,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#1c1917", light: "#ffffff" },
  });
}
