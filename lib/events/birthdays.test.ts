import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: drizzle(query) };
});

import { getBirthdayDetail, getBirthdays } from "./birthdays";

const reader = { id: 8, role: "Reader" } as const;
const alice = [7, "Alice", "2000-02-29", 24, "Birthday Cake", "birthday-cake"];
beforeEach(() => query.mockReset().mockResolvedValue({ rows: [alice] }));

describe("birthday occurrences", () => {
  it("uses Feb 28 for each quarter until Feb 29 returns, without double counting", async () => {
    const events = await getBirthdays(reader, new Date(2025, 1, 28), new Date(2028, 2, 1));
    expect(events.map(({ birthdayDate }) => birthdayDate)).toEqual([
      "2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29",
    ]);
    expect(events.map(({ note }) => note?.slice(0, 3) ?? null)).toEqual(["1/4", "2/4", "3/4", null]);
    expect(await getBirthdays(reader, new Date(2027, 2, 1), new Date(2028, 1, 29))).toEqual([]);
  });

  it("keeps today's occurrence until midnight and then returns only next year's", async () => {
    const [today] = await getBirthdays(reader, new Date(2026, 1, 28, 23, 59));
    expect(today.birthdayDate).toBe("2026-02-28");
    expect(await getBirthdays(reader, today.endsAt)).toMatchObject([{ birthdayDate: "2027-02-28" }]);
    expect(await getBirthdays(reader, new Date(1999, 0), new Date(2000, 0))).toEqual([]);
  });

  it("uses the same own-contact OR cake-icon permission for listing and direct detail reads", async () => {
    await getBirthdays(reader, new Date(2026, 0, 1));
    expect(await getBirthdayDetail(reader, "birthday-7-2026")).toMatchObject({ id: "birthday-7-2026" });
    for (const [sql, params] of query.mock.calls) {
      expect(sql).toMatch(/"contacts"\."user_id" = \$\d+ or exists/i);
      expect(sql).toContain('"users"."reader_all_icons" = true');
      expect(sql).toContain('"reader_icon_permissions"."icon_id" = "icons"."id"');
      expect(params).toContain("birthday-cake");
      expect(params).toContain(reader.id);
    }
    expect(query.mock.calls[1][1]).toContain(7);
    query.mockResolvedValue({ rows: [] });
    expect(await getBirthdayDetail(reader, "birthday-7-2026")).toBeNull();
  });
});
