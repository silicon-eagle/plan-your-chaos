import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: {} }));

import { parseAuthSettings } from "./settings";

const valid = {
  idleSessionHours: "1.5",
  absoluteSessionHours: "48",
  challengeLifetimeMinutes: "8",
  lockoutMinutes: "12",
  maxFailedAttempts: "4",
};

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("authentication settings form", () => {
  it("converts session hours to minutes while keeping the other settings unchanged", () => {
    expect(parseAuthSettings(form(valid))).toEqual({
      ok: true,
      settings: {
        idleSessionMinutes: 90,
        absoluteSessionMinutes: 2880,
        challengeLifetimeMinutes: 8,
        lockoutMinutes: 12,
        maxFailedAttempts: 4,
      },
    });
  });

  it.each(["", "0", "0.01", "-1", "1e2", "35791395"])(
    "rejects a session duration of %j hours",
    (value) => {
      expect(parseAuthSettings(form({ ...valid, idleSessionHours: value }))).toEqual({
        ok: false,
        message: expect.stringContaining("hours"),
      });
    },
  );

  it.each(["", "0", "-1", "1.5", "1e2", "2147483648"])(
    "rejects a duration of %j",
    (value) => {
      expect(parseAuthSettings(form({ ...valid, lockoutMinutes: value })).ok)
        .toBe(false);
    },
  );
});
