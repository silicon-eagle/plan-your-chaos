import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { eventAttendants, events, icons, users } from "@/db/schema";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  select: vi.fn(),
  birthdays: vi.fn(),
}));

vi.mock("@/lib/events/birthdays", () => ({ getBirthdays: mocks.birthdays }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/authorization", () => ({
  requireSession: mocks.requireSession,
}));
vi.mock("@/db", () => ({
  db: { select: mocks.select },
}));
import { EventList } from "./EventList";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.birthdays.mockResolvedValue([]);
});

describe("EventList", () => {
  it("shows a derived birthday even when there are no stored events", async () => {
    mocks.requireSession.mockResolvedValue({ user: { id: 2, role: "Reader" } });
    mocks.select.mockReturnValue({ from: () => ({ where: () => ({ orderBy: async () => [] }) }) });
    const from = new Date(2028, 1, 29);
    const to = new Date(2028, 2, 1);
    mocks.birthdays.mockResolvedValue([{
      id: "birthday-7-2028", birthdayDate: "2028-02-29", title: "Alice's birthday",
      startsAt: from, endsAt: to, allDay: true, attendants: [],
      icon: { id: 4, name: "Birthday Cake", fileName: "birthday-cake" },
    }]);
    render(await EventList({ from, to, showFilters: false }));
    expect(mocks.birthdays).toHaveBeenCalledWith({ id: 2, role: "Reader" }, from, to);
    expect(screen.getByRole("link", { name: /Alice's birthday/ })).toHaveAttribute("href", "/events/birthday-7-2028");
  });

  it("loads every registered icon for the enabled filter, even with no matching events", async () => {
    mocks.requireSession.mockResolvedValue({ user: { id: 2, role: "User" } });
    mocks.select.mockReturnValue({
      from: (table: unknown) => table === icons
        ? { orderBy: async () => [{ id: 7, name: "Unused icon", fileName: "unused" }] }
        : { where: () => ({ orderBy: async () => [] }) },
    });

    render(await EventList({
      from: new Date("2026-07-01"), to: new Date("2026-08-01"),
      showIconFilter: true,
    }));
    fireEvent.click(screen.getByRole("button", { name: "Select icon" }));
    const option = screen.getByRole("button", { name: "Select Unused icon icon" });
    expect(option.querySelector("span")).toHaveAttribute(
      "style", expect.stringContaining("/icons/yellow/unused-yellow.png"),
    );
  });

  it("limits Reader icon filter choices with a server-side permission query", async () => {
    mocks.requireSession.mockResolvedValue({ user: { id: 3, role: "Reader" } });
    const where = vi.fn<(condition: SQL) => unknown>().mockReturnValue({
      orderBy: async () => [],
    });
    mocks.select.mockReturnValue({
      from: (table: unknown) => table === icons
        ? { where }
        : { where: () => ({ orderBy: async () => [] }) },
    });

    await EventList({
      from: new Date("2026-07-01"),
      to: new Date("2026-08-01"),
      showIconFilter: true,
    });

    const queries = where.mock.calls.map(([condition]) =>
      new PgDialect().sqlToQuery(condition)
    );
    expect(queries.some(({ sql }) =>
      sql.includes('"reader_icon_permissions"."user_id"')
    )).toBe(true);
  });

  it("limits attendant filter choices to user accounts", async () => {
    mocks.requireSession.mockResolvedValue({ user: { id: 2, role: "User" } });
    const where = vi.fn<(condition: SQL) => unknown>().mockReturnValue({
      orderBy: async () => [],
    });
    mocks.select.mockReturnValue({
      from: () => ({ where, orderBy: async () => [] }),
    });
    await EventList({ from: new Date("2026-07-01"), to: new Date("2026-08-01") });
    const queries = where.mock.calls.map(([condition]) => new PgDialect().sqlToQuery(condition));
    expect(queries).toContainEqual(expect.objectContaining({
      sql: '"users"."role_id" = $1',
      params: [2],
    }));
  });

  it("requests only user attendees for event cards", async () => {
    mocks.requireSession.mockResolvedValue({ user: { id: 2, role: "User" } });
    const attendanceWhere = vi.fn<(condition: SQL) => unknown>().mockReturnValue({
      orderBy: async () => [{ eventId: 12, id: 2, name: "Tim" }],
    });
    mocks.select.mockReturnValue({
      from: (table: unknown) => {
        if (table === events) {
          return {
            where: () => ({ orderBy: async () => [{
              id: 12, title: "Dinner", startsAt: new Date("2026-07-24T18:00Z"),
              endsAt: new Date("2026-07-24T19:00Z"), allDay: false, iconId: null,
            }] }),
          };
        }
        if (table === eventAttendants) {
          return { innerJoin: () => ({ where: attendanceWhere }) };
        }
        if (table === users) {
          return { where: () => ({ orderBy: async () => [{ id: 2, name: "Tim" }] }) };
        }
        throw new Error("Unexpected table");
      },
    });

    render(await EventList({ from: new Date("2026-07-01"), to: new Date("2026-08-01") }));
    expect(within(screen.getByRole("link", { name: /Dinner/ })).getByText("Tim")).toBeVisible();
    const query = new PgDialect().sqlToQuery(attendanceWhere.mock.calls[0][0]);
    expect(query.sql).toContain('"users"."role_id" =');
    expect(query.params).toEqual([12, 2]);
  });

  it.each(["Reader", "User", "Admin"])("gates the create control for %s", async (role) => {
    mocks.select.mockClear();
    mocks.requireSession.mockResolvedValue({ user: { id: 1, role } });
    mocks.select.mockReturnValue({
      from: vi.fn(() => ({
        where: vi.fn(() => ({ orderBy: vi.fn().mockResolvedValue([]) })),
      })),
    });
    render(await EventList({
      from: new Date("2026-08-01"), to: new Date("2026-09-01"),
      showCreateButton: true, showFilters: false,
    }));
    if (role === "User") {
      expect(screen.getByRole("link", { name: "Create event" })).toBeInTheDocument();
    } else {
      expect(screen.queryByRole("link", { name: "Create event" })).not.toBeInTheDocument();
    }
    mocks.select.mockClear();
  });

  it("authenticates before running list and filter queries", async () => {
    mocks.requireSession.mockRejectedValue(new Error("Authentication required"));
    mocks.select.mockReturnValue({
      from: vi.fn(() => ({
        orderBy: vi.fn().mockResolvedValue([]),
      })),
    });

    await expect(
      EventList({
        from: new Date("2026-08-01T00:00:00.000Z"),
        to: new Date("2026-09-01T00:00:00.000Z"),
      }),
    ).rejects.toThrow("Authentication required");

    expect(mocks.select).not.toHaveBeenCalled();
  });
});
