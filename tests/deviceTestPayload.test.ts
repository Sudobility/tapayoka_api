import { describe, it, expect } from "vitest";
import { buildDeviceTestPayload } from "../src/services/authorizationPayload.ts";

describe("buildDeviceTestPayload", () => {
  it("maps state 'on' to HOLD", () => {
    const p = buildDeviceTestPayload(3, "on", "nonce-1", 1_000_000);
    expect(p.offeringType).toBe("HOLD");
    expect(p.pinNumber).toBe(3);
    expect(p.nonce).toBe("nonce-1");
  });

  it("maps state 'off' to RELEASE", () => {
    const p = buildDeviceTestPayload(3, "off", "nonce-2", 1_000_000);
    expect(p.offeringType).toBe("RELEASE");
  });

  it("sets expiry 60s after the injected time (epoch seconds)", () => {
    const nowMs = 1_700_000_000_000;
    const p = buildDeviceTestPayload(1, "on", "n", nowMs);
    expect(p.exp).toBe(Math.floor((nowMs + 60_000) / 1000));
  });
});
