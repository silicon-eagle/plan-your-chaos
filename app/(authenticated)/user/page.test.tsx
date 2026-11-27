import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePageSession: vi.fn(),
  getAccountHistory: vi.fn(),
}));

vi.mock("@/lib/auth/authorization", () => ({
  requirePageSession: mocks.requirePageSession,
}));
vi.mock("@/lib/auth/history", () => ({
  getAccountHistory: mocks.getAccountHistory,
}));
vi.mock("./credential-actions", () => ({
  beginTotpChangeAction: vi.fn(),
  changePasswordAction: vi.fn(),
  completeTotpChangeAction: vi.fn(),
}));

import UserPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePageSession.mockResolvedValue({
    user: { id: 7, name: "Alice", role: "Reader" },
  });
  mocks.getAccountHistory.mockResolvedValue({
    sessions: [{
      sessionId: 11,
      signedInAt: null,
      idleExpiresAt: null,
      absoluteExpiresAt: null,
      expiresAt: new Date("2026-08-28T12:00:00Z"),
      endedAt: new Date("2026-08-28T12:00:00Z"),
      status: "expired",
    }],
    hasNextPage: true,
  });
});

describe("account history", () => {
  it("offers both credential changes on the signed-in user's own page", async () => {
    render(await UserPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByText("Change password", { selector: "summary" })).toBeVisible();
    expect(screen.getByText("Replace authenticator (TOTP)", { selector: "summary" })).toBeVisible();
  });

  it("shows only the signed-in account's history with navigation to older and newer pages", async () => {
    const searchParams = Promise.resolve({ page: "2", userId: "99" });
    render(await UserPage({ searchParams }));

    expect(mocks.getAccountHistory).toHaveBeenCalledWith(7, 2);
    expect(screen.getByText("Expired", { selector: "summary span" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Previous page" })).toHaveAttribute("href", "/user?page=1");
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/user?page=3");
  });

  it("uses the first page when the page parameter is invalid", async () => {
    render(await UserPage({ searchParams: Promise.resolve({ page: "-1" }) }));

    expect(mocks.getAccountHistory).toHaveBeenCalledWith(7, 1);
    expect(screen.queryByRole("link", { name: "Previous page" })).not.toBeInTheDocument();
  });

  it("expands a legacy history entry without inventing timestamps", async () => {
    render(await UserPage({ searchParams: Promise.resolve({}) }));

    const summary = screen.getByText("Expired", { selector: "summary span" }).closest("summary")!;
    const details = summary.closest("details")!;
    expect(details).not.toHaveAttribute("open");
    fireEvent.click(summary);

    expect(details).toHaveAttribute("open");
    expect(within(summary).getByText("Signed in: Unavailable")).toBeVisible();
    expect(within(details).getAllByText("Unavailable")).toHaveLength(2);
    expect(within(details).getByText("Effective expiry")).toBeVisible();
    expect(within(details).getByText("Ended")).toBeVisible();
    expect(details.querySelectorAll('dd time[datetime="2026-08-28T12:00:00.000Z"]')).toHaveLength(2);
  });
});
