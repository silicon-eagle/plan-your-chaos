import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  requirePageRole: vi.fn(),
  listManagedUsers: vi.fn(),
  getManagedUser: vi.fn(),
  getAccountHistory: vi.fn(),
  select: vi.fn(),
  getLoginContact: vi.fn(),
}));
vi.mock("@/lib/auth/authorization", () => ({ requirePageRole: mocks.requirePageRole }));
vi.mock("@/lib/auth/admin-service", () => ({
  listManagedUsers: mocks.listManagedUsers,
  getManagedUser: mocks.getManagedUser,
  getLoginContact: mocks.getLoginContact,
}));
vi.mock("@/lib/auth/history", () => ({ getAccountHistory: mocks.getAccountHistory }));
vi.mock("@/db", () => ({ db: { select: mocks.select } }));
vi.mock("./actions", () => ({ manageUserAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NEXT_NOT_FOUND"); },
  redirect: (url: string) => { throw new Error(`REDIRECT ${url}`); },
  useRouter: () => ({ refresh: vi.fn() }),
}));

import AdminPage from "./page";
import AdminUserPage from "./[id]/page";
import NewAdminUserPage from "./new/page";

const user = {
  id: 2, name: "Tim", role: "Reader", hasPassword: true,
  mustSetPassword: false, hasTotp: true, readerAllIcons: false,
  readerIconIds: [4],
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requirePageRole.mockResolvedValue({ user: { id: 1, role: "Admin" } });
  mocks.listManagedUsers.mockResolvedValue([user]);
  mocks.getManagedUser.mockResolvedValue(user);
  mocks.getAccountHistory.mockResolvedValue({ sessions: [], hasNextPage: false });
  mocks.select.mockReturnValue({
    from: () => ({
      orderBy: async () => [
        { id: 4, name: "Music", fileName: "music" },
      ],
    }),
  });
});

describe("admin page", () => {
  it("requires Admin before listing authentication status", async () => {
    await AdminPage();
    expect(mocks.requirePageRole).toHaveBeenCalledWith(["Admin"]);
    expect(mocks.requirePageRole.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.listManagedUsers.mock.invocationCallOrder[0]);
  });

  it("does not fetch account data for a rejected visitor", async () => {
    mocks.requirePageRole.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(AdminPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.listManagedUsers).not.toHaveBeenCalled();
  });

  it("lists account links without placing management forms on the index", async () => {
    render(await AdminPage());
    expect(screen.getByRole("link", { name: /Tim/ })).toHaveAttribute("href", "/users/2");
    expect(screen.getByRole("link", { name: "Create household user" })).toHaveAttribute("href", "/users/new");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });

  it("loads only the requested account on its own protected page", async () => {
    render(await AdminUserPage({
      params: Promise.resolve({ id: "2" }),
      searchParams: Promise.resolve({}),
    }));
    expect(mocks.requirePageRole).toHaveBeenCalledWith(["Admin"]);
    expect(mocks.requirePageRole.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.getManagedUser.mock.invocationCallOrder[0]);
    expect(mocks.getManagedUser).toHaveBeenCalledWith(2);
    expect(mocks.listManagedUsers).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Tim" })).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Edit Tim" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Music icon" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to users" })).toHaveAttribute("href", "/users");
  });

  it("mirrors the selected account's expandable history and paginates within its detail page", async () => {
    mocks.getAccountHistory.mockResolvedValue({
      sessions: [{
        sessionId: 17,
        signedInAt: new Date("2026-08-28T09:00:00Z"),
        idleExpiresAt: new Date("2026-08-28T12:00:00Z"),
        absoluteExpiresAt: new Date("2026-08-28T18:00:00Z"),
        expiresAt: new Date("2026-08-28T12:00:00Z"),
        endedAt: new Date("2026-08-28T10:00:00Z"),
        status: "revoked",
      }],
      hasNextPage: true,
    });
    const props = {
      params: Promise.resolve({ id: "2" }),
      searchParams: Promise.resolve({ page: "2" }),
    };
    render(await AdminUserPage(props));

    expect(mocks.getAccountHistory).toHaveBeenCalledWith(2, 2);
    expect(mocks.getManagedUser.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.getAccountHistory.mock.invocationCallOrder[0]);
    const history = within(screen.getByRole("region", { name: "Session history" }));
    expect(history.getAllByRole("listitem")).toHaveLength(1);
    const summary = history.getByText("Revoked", { selector: "summary span" }).closest("summary")!;
    expect(within(summary).getByText("28 Aug 2026, 09:00")).toBeVisible();
    fireEvent.click(summary);

    const details = within(summary.closest("details")!);
    expect(details.getByText("Idle deadline")).toBeVisible();
    expect(details.getByText("Maximum deadline")).toBeVisible();
    expect(details.getByText("Ended")).toBeVisible();
    expect(details.getByText("28 Aug 2026, 10:00")).toHaveAttribute("datetime", "2026-08-28T10:00:00.000Z");
    expect(details.getByText("28 Aug 2026, 18:00")).toHaveAttribute("datetime", "2026-08-28T18:00:00.000Z");
    expect(history.getByRole("link", { name: "Previous page" })).toHaveAttribute("href", "/users/2?page=1");
    expect(history.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/users/2?page=3");
  });

  it.each(["0", "-1", "abc", "1.5"])("rejects invalid account URL %s without a query", async (id) => {
    await expect(AdminUserPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({}),
    })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.getManagedUser).not.toHaveBeenCalled();
    expect(mocks.getAccountHistory).not.toHaveBeenCalled();
  });

  it("returns not-found for an account that no longer exists", async () => {
    mocks.getManagedUser.mockResolvedValue(undefined);
    await expect(AdminUserPage({
      params: Promise.resolve({ id: "2" }),
      searchParams: Promise.resolve({}),
    })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.getAccountHistory).not.toHaveBeenCalled();
  });

  it("offers login creation for the selected contact only", async () => {
    mocks.requirePageRole.mockResolvedValue({ user: { id: 2, role: "User" } });
    mocks.getLoginContact.mockResolvedValue({ id: 8, name: "Grandma", userId: null });
    render(await NewAdminUserPage({ searchParams: Promise.resolve({ contactId: "8" }) }));
    expect(mocks.requirePageRole).toHaveBeenCalledWith(["User"]);
    expect(mocks.getLoginContact).toHaveBeenCalledWith(8);
    expect(screen.getByRole("heading", { name: /Reader login for Grandma/ })).toBeVisible();
    expect(screen.getByRole("form", { name: "Create account" })).toBeInTheDocument();
    expect(mocks.listManagedUsers).not.toHaveBeenCalled();
  });

  it("offers Admins standalone creation of a household User only", async () => {
    render(await NewAdminUserPage({ searchParams: Promise.resolve({}) }));
    expect(mocks.requirePageRole).toHaveBeenCalledWith(["Admin"]);
    const form = screen.getByRole("form", { name: "Create account" }) as HTMLFormElement;
    expect(new FormData(form).get("operation")).toBe("create-user");
    expect(within(form).queryByRole("combobox")).not.toBeInTheDocument();
    expect(mocks.getLoginContact).not.toHaveBeenCalled();
  });

  it("returns not-found for a missing contact", async () => {
    mocks.getLoginContact.mockResolvedValue(undefined);
    await expect(NewAdminUserPage({ searchParams: Promise.resolve({ contactId: "8" }) })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("does not offer another login when revisiting a linked contact", async () => {
    mocks.getLoginContact.mockResolvedValue({ id: 8, name: "Grandma", userId: 7 });
    render(await NewAdminUserPage({ searchParams: Promise.resolve({ contactId: "8" }) }));
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(screen.getByText(/already has a login/i)).toBeInTheDocument();
  });

  it.each(["detail", "new"])("rejects unauthorized visitors on the %s page", async (page) => {
    mocks.requirePageRole.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(page === "detail"
      ? AdminUserPage({
        params: Promise.resolve({ id: "2" }),
        searchParams: Promise.resolve({}),
      })
      : NewAdminUserPage({ searchParams: Promise.resolve({ contactId: "8" }) })).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.getLoginContact).not.toHaveBeenCalled();
    expect(mocks.getManagedUser).not.toHaveBeenCalled();
    expect(mocks.getAccountHistory).not.toHaveBeenCalled();
  });
});
