import { describe, expect, it } from "vitest";
import { QR_PRODUCT_PREFIX, parseScannedCode, qrPayloadForProduct, qrSvg } from "./qr";

describe("QR label payloads", () => {
  it("encodes the product ID so labels work without a manufacturer barcode", () => {
    expect(qrPayloadForProduct({ name: "PROD-0001" })).toBe(`${QR_PRODUCT_PREFIX}PROD-0001`);
  });

  it("decodes XIII QR labels", () => {
    expect(parseScannedCode(`${QR_PRODUCT_PREFIX}PROD-0001`)).toBe("PROD-0001");
  });

  it("leaves plain barcodes unchanged", () => {
    expect(parseScannedCode("  8901234567890  ")).toBe("8901234567890");
  });

  it("extracts codes from JSON and URL payloads", () => {
    expect(parseScannedCode('{"product":"PROD-0002"}')).toBe("PROD-0002");
    expect(parseScannedCode("https://example.com/label?code=PROD-0003")).toBe("PROD-0003");
  });

  it("generates SVG for a label", async () => {
    const svg = await qrSvg(qrPayloadForProduct({ name: "PROD-0001" }));
    expect(svg).toContain("<svg");
  });
});
