import { describe, expect, it } from "vitest";
import { extractQrToken } from "@/lib/qr";

const TOKEN = "gwGepJhk9wE_dJu_yOKSxeH2j5vN9Vtl";

describe("extractQrToken", () => {
  it("reads the token from the URL the backend prints on table stickers", () => {
    expect(extractQrToken(`https://order.example.com/t/${TOKEN}`)).toBe(TOKEN);
    expect(extractQrToken(`http://localhost:3000/t/${TOKEN}/`)).toBe(TOKEN);
    expect(extractQrToken(`https://order.example.com/t/${TOKEN}?utm=x#y`)).toBe(TOKEN);
  });
  it("still supports query-string and bare tokens", () => {
    expect(extractQrToken(`https://x.test/scan?token=${TOKEN}`)).toBe(TOKEN);
    expect(extractQrToken(`https://x.test/scan?qr_token=${TOKEN}`)).toBe(TOKEN);
    expect(extractQrToken(`  ${TOKEN}  `)).toBe(TOKEN);
  });
  it("finds a /t/ path inside text that is not a full URL", () => {
    expect(extractQrToken(`order.example.com/t/${TOKEN}`)).toBe(TOKEN);
  });
});
