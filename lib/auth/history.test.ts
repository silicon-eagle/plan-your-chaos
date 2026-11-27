import { describe, expect, it, vi } from "vitest";

const execute = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: { execute } }));

import { getAccountHistory } from "./history";

describe("session history details", () => {
  it.each([
    { revokedAtMs: null, signedOut: false, status: "active", endedAt: null },
    { revokedAtMs: Date.parse("2026-02-01T10:30:00Z"), signedOut: true, status: "signed_out", endedAt: new Date("2026-02-01T10:30:00Z") },
    { revokedAtMs: Date.parse("2026-02-01T10:30:00Z"), signedOut: false, status: "revoked", endedAt: new Date("2026-02-01T10:30:00Z") },
  ])("returns one $status session with its start and end", async ({ revokedAtMs, signedOut, status, endedAt }) => {
    const signedInAt = new Date("2026-02-01T10:00:00Z");
    const expiresAt = new Date("2026-02-01T11:00:00Z");
    execute.mockResolvedValue({
      rows: [{
        sessionId: 7,
        startedAtMs: signedInAt.getTime(),
        idleExpiresAtMs: expiresAt.getTime(),
        absoluteExpiresAtMs: Date.parse("2026-02-01T18:00:00Z"),
        expiresAtMs: expiresAt.getTime(),
        revokedAtMs,
        signedOut,
      }],
    });

    expect(await getAccountHistory(5, 1, new Date("2026-02-01T10:45:00Z")))
      .toMatchObject({
        sessions: [{ sessionId: 7, signedInAt, expiresAt, endedAt, status }],
        hasNextPage: false,
      });
  });

  it("reports the effective expiry after cleanup without fabricating a missing idle deadline", async () => {
    const signedInAt = new Date("2026-02-01T10:00:00Z");
    const expiresAt = new Date("2026-02-01T11:00:00Z");
    execute.mockResolvedValue({
      rows: [{
        sessionId: 7,
        startedAtMs: signedInAt.getTime(),
        idleExpiresAtMs: null,
        absoluteExpiresAtMs: null,
        expiresAtMs: expiresAt.getTime(),
        revokedAtMs: null,
        signedOut: false,
      }],
    });

    const { sessions } = await getAccountHistory(5, 1, expiresAt);

    expect(sessions).toEqual([{
      sessionId: 7,
      signedInAt,
      idleExpiresAt: null,
      absoluteExpiresAt: null,
      expiresAt,
      endedAt: expiresAt,
      status: "expired",
    }]);
  });
});
