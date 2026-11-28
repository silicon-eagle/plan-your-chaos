import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { eventAttendants, eventContacts, contacts, events, icons, users } from "@/db/schema";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  requirePageSession: vi.fn(),
  select: vi.fn(),
}));

vi.mock("@/lib/auth/authorization", () => ({
  requirePageSession: mocks.requirePageSession,
}));
vi.mock("@/db", () => ({
  db: { select: mocks.select },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/events/icons", () => ({
  chooseRandomIcon: () => ({ id: 1 }),
}));
vi.mock("./actions", () => ({
  updateEvent: vi.fn(),
}));

import EditEventPage from "./page";

describe("EditEventPage", () => {
  it("reloads household and contact selections from their own links", async () => {
    mocks.requirePageSession.mockResolvedValue({ user: { id: 2, role: "User" } });
    const rows = new Map<unknown, unknown[]>([
      [users, [{ id: 2, name: "Tim", roleId: 2 }]],
      [icons, [{ id: 1, name: "Cat", fileName: "cat" }]],
      [eventAttendants, []],
      [contacts, [{ id: 2, name: "Guest" }]],
      [eventContacts, [{ contactId: 2 }]],
    ]);
    mocks.select.mockImplementation(() => ({
      from: (table: unknown) => {
        const orderBy = () => rows.get(table);
        if (table === events) {
          return { where: () => ({ limit: () => [{
            id: 12, title: "Dinner", startsAt: new Date("2026-07-24T18:00"),
            endsAt: new Date("2026-07-24T19:00"), userId: 2, iconId: 1,
          }] }) };
        }
        return { orderBy, where: () => table === users ? { orderBy } : rows.get(table) };
      },
    }));

    render(await EditEventPage({ params: Promise.resolve({ id: "12" }) }));
    fireEvent.click(screen.getByRole("button", { name: "Show other attendees" }));
    expect(screen.getByRole("checkbox", { name: "Guest" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Tim" })).not.toBeChecked();
    mocks.select.mockClear();
  });
  it("authenticates before loading editable event data", async () => {
    mocks.requirePageSession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    mocks.select.mockReturnValue({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn().mockResolvedValue([]),
        })),
      })),
    });

    await expect(
      EditEventPage({ params: Promise.resolve({ id: "12" }) }),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.select).not.toHaveBeenCalled();
  });
});
