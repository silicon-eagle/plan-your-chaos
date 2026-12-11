import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  query: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/cookies", () => ({ getSessionToken: async () => "token" }));
vi.mock("@/lib/auth/sessions", () => ({ findSessionByToken: mocks.session }));
vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: drizzle(mocks.query) };
});
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));

import ContactsPage from "./page";
import EditContactPage from "./[id]/page";
import NewContactPage from "./new/page";
import { removeContact, saveContact } from "./actions";

const editPage = (id: string) => EditContactPage({ params: Promise.resolve({ id }) });

function form(name = " Alice ") {
  const data = new FormData();
  data.set("name", name);
  data.set("userId", "777");
  data.set("address", " ");
  data.set("phone", " +1 234 ");
  data.set("iconId", "7");
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ user: { id: 8, role: "User" } });
  mocks.query.mockResolvedValue({ rows: [] });
});

describe("contacts directory", () => {
  it("only deletes unlinked contacts and never allows Reader deletion", async () => {
    expect(await removeContact(10, {})).toMatchObject({ error: expect.stringMatching(/account/i) });
    expect(mocks.query.mock.calls[0][0]).toMatch(/delete from "contacts".*"user_id" is null/i);
    mocks.query.mockResolvedValue({ rows: [[10]] });
    await expect(removeContact(10, {})).rejects.toMatchObject({ digest: expect.stringContaining("/contacts;") });
    mocks.session.mockResolvedValue({ user: { id: 8, role: "Reader" } });
    await expect(removeContact(10, {})).rejects.toThrow("Forbidden");
    expect(mocks.query).toHaveBeenCalledTimes(2);
  });

  it("suggests an available icon when creating a contact", async () => {
    mocks.query.mockResolvedValue({ rows: [[7, "Cat", "cat"]] });
    render(await NewContactPage());
    expect(screen.getByRole("img", { name: "Cat icon" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Select icon" })).toBeVisible();
  });
  it("orders the household directory alphabetically and offers a login only for unlinked cards", async () => {
    // pg-proxy returns row arrays in the schema's column order.
    mocks.query.mockResolvedValue({ rows: [
      [10, "Alice", "10 Elm", null, "alice@example.org", null, 7, "2000-02-29", "cat"],
      [11, "Beth", null, null, null, 8, 7, null, "cat"],
    ] });
    render(await ContactsPage());
    expect(mocks.query.mock.calls[0][0]).toMatch(/order by lower\("contacts"\."name"\)/i);
    expect(screen.getByText("10 Elm")).toBeInTheDocument();
    expect(screen.getByText("2000-02-29")).toBeVisible();
    expect(screen.getByRole("link", { name: "Create Reader login" }))
      .toHaveAttribute("href", "/users/new?contactId=10");
    expect(screen.getByRole("link", { name: "Create contact" })).toHaveAttribute("href", "/contacts/new");
  });

  it("limits a Reader's directory to their linked card, with no create affordance", async () => {
    mocks.session.mockResolvedValue({ user: { id: 8, role: "Reader" } });
    render(await ContactsPage());
    expect(mocks.query.mock.calls[0]).toEqual([
      expect.stringMatching(/where "contacts"\."user_id" = \$1/), [8], expect.anything(), expect.anything(),
    ]);
    expect(screen.queryByRole("link", { name: /create/i })).not.toBeInTheDocument();
  });

  it("guards both guessed card reads and writes with the Reader's account id", async () => {
    mocks.session.mockResolvedValue({ user: { id: 8, role: "Reader" } });
    await expect(editPage("44")).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    await expect(saveContact(44, {}, form())).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    for (const [sql, params] of mocks.query.mock.calls) {
      expect(sql).toMatch(/where \("contacts"\."id" = \$\d+ and "contacts"\."user_id" = \$\d+\)/);
      expect(params.slice(-2)).toEqual([44, 8]);
    }
    expect(mocks.query).toHaveBeenCalledTimes(2);
  });

  it("keeps a Reader's login and linkage unchanged when saving their card", async () => {
    mocks.session.mockResolvedValue({ user: { id: 8, role: "Reader" } });
    mocks.query.mockResolvedValue({ rows: [[44]] });
    await expect(saveContact(44, {}, form())).rejects.toMatchObject({ digest: expect.stringContaining("/contacts;") });
    const [sql, params] = mocks.query.mock.calls[0];
    expect(sql).toMatch(/^update "contacts" set .*"birthday" = \$6 where /);
    expect(params).toEqual(["Alice", null, "+1 234", null, 7, null, 44, 8]);
    expect(mocks.query).toHaveBeenCalledOnce();
  });

  it("loads the linked Reader's saved values into labeled fields, without an editable login field", async () => {
    mocks.session.mockResolvedValue({ user: { id: 8, role: "Reader" } });
    mocks.query.mockResolvedValueOnce({ rows: [[44, "Beth", "10 Elm", "123", null, 8, 7, "2000-02-29"]] })
      .mockResolvedValueOnce({ rows: [[7, "Cat", "cat"]] });
    render(await editPage("44"));
    expect(screen.getByRole("img", { name: "Cat icon" })).toBeVisible();
    expect(screen.getByLabelText(/name/i)).toHaveValue("Beth");
    expect(screen.getByLabelText("Phone")).toHaveValue("123");
    expect(screen.getByLabelText("Address")).toHaveValue("10 Elm");
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByLabelText("Birthday")).toHaveValue("2000-02-29");
    expect(screen.queryByRole("textbox", { name: /login/i })).not.toBeInTheDocument();
  });

  it("reports an unsuccessful save without leaking database errors or redirecting", async () => {
    mocks.query.mockRejectedValue(new Error("storage details"));
    await expect(saveContact(44, {}, form())).resolves.toEqual({
      error: "Could not save the contact. Try again.",
    });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("rejects a Reader requesting creation, including a direct create action", async () => {
    mocks.session.mockResolvedValue({ user: { id: 8, role: "Reader" } });
    await expect(NewContactPage()).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    await expect(saveContact(null, {}, form())).rejects.toThrow("Forbidden");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("rejects Admin page reads and writes", async () => {
    mocks.session.mockResolvedValue({ user: { id: 1, role: "Admin" } });
    await expect(ContactsPage()).rejects.toMatchObject({ digest: expect.stringContaining("/users;") });
    await expect(saveContact(44, {}, form())).rejects.toThrow("Forbidden");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("validates a contact before creation and ignores posted account links", async () => {
    await expect(saveContact(null, {}, form(" "))).resolves.toMatchObject({ error: expect.stringMatching(/name/i) });
    const invalidEmail = form();
    invalidEmail.set("email", "not-an-email");
    await expect(saveContact(null, {}, invalidEmail)).resolves.toMatchObject({ error: expect.stringMatching(/email/i) });
    expect(mocks.query).not.toHaveBeenCalled();
    const data = form();
    data.set("birthday", "2001-02-29");
    await expect(saveContact(null, {}, data)).resolves.toEqual({ error: "Enter a valid birthday." });
    expect(mocks.query).not.toHaveBeenCalled();
    data.set("birthday", "2000-02-29");
    await expect(saveContact(null, {}, data)).rejects.toMatchObject({ digest: expect.stringContaining("/contacts;") });
    expect(mocks.query.mock.calls[0][0]).toMatch(/^insert into "contacts"/);
    expect(mocks.query.mock.calls[0][1]).toContain("2000-02-29");
    expect(mocks.query.mock.calls[0][1]).not.toContain("777");
    expect(mocks.revalidate).toHaveBeenCalledWith("/contacts");
  });
});
