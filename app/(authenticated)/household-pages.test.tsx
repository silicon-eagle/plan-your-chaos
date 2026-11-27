import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findSessionByToken: vi.fn(),
  select: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/cookies", () => ({
  getSessionToken: async () => "session-token",
}));
vi.mock("@/lib/auth/sessions", () => ({
  findSessionByToken: mocks.findSessionByToken,
}));
vi.mock("@/db", () => ({ db: { select: mocks.select } }));
vi.mock("@/components/EventList/EventList", () => ({ EventList: () => null }));
vi.mock("@/components/UpdateList/UpdateList", () => ({ UpdateList: () => null }));
vi.mock("./events/new/actions", () => ({ createEvent: vi.fn() }));
vi.mock("./events/[id]/edit/actions", () => ({ updateEvent: vi.fn() }));
vi.mock("./events/[id]/actions", () => ({ attendEvent: vi.fn(), leaveEvent: vi.fn() }));

import CalendarPage from "./calendar/page";
import DayPage from "./day/[date]/page";
import EventPage from "./events/[id]/page";
import EditEventPage from "./events/[id]/edit/page";
import NewEventPage from "./events/new/page";
import EventsPage from "./events/page";
import UpdatesPage from "./updates/page";

const eventParams = (id: string) => ({ params: Promise.resolve({ id }) });
const dayParams = (date: string) => ({ params: Promise.resolve({ date }) });

describe("Household routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["/calendar", CalendarPage],
    ["/day/2026-01-15", () => DayPage(dayParams("2026-01-15"))],
    ["/day/invalid", () => DayPage(dayParams("invalid"))],
    ["/events", EventsPage],
    ["/events/2", () => EventPage(eventParams("2"))],
    ["/events/invalid", () => EventPage(eventParams("invalid"))],
    ["/events/2/edit", () => EditEventPage(eventParams("2"))],
    ["/events/new", () => NewEventPage({ searchParams: Promise.resolve({}) })],
    ["/updates", UpdatesPage],
  ] as const)("redirects an Admin requesting %s to Users before any household queries", async (_path, page) => {
    mocks.findSessionByToken.mockResolvedValue({ user: { id: 1, name: "Admin", role: "Admin" } });

    await expect(page()).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/users;"),
    });
    expect(mocks.select).not.toHaveBeenCalled();
  });

  it("redirects Admin from the bare day route", async () => {
    const { default: DayIndexPage } = await import("./day/page");
    mocks.findSessionByToken.mockResolvedValue({ user: { id: 1, name: "Admin", role: "Admin" } });

    await expect(DayIndexPage()).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/users;"),
    });
  });

  it("keeps the bare day route not-found for a Reader", async () => {
    const { default: DayIndexPage } = await import("./day/page");
    mocks.findSessionByToken.mockResolvedValue({ user: { id: 2, name: "Reader", role: "Reader" } });

    await expect(DayIndexPage()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  });

  it("still lets a Reader open the calendar but redirects them away from event creation", async () => {
    mocks.findSessionByToken.mockResolvedValue({ user: { id: 2, name: "Reader", role: "Reader" } });

    await expect(CalendarPage()).resolves.toMatchObject({ type: "main" });
    await expect(NewEventPage({ searchParams: Promise.resolve({}) })).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/;"),
    });
    expect(mocks.select).not.toHaveBeenCalled();
  });
});
