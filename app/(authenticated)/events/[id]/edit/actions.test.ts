import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { eventContacts } from "@/db/schema";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  select: vi.fn(),
  transaction: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth/authorization", () => ({
  requireRole: mocks.requireSession,
}));
vi.mock("@/db", () => ({
  db: {
    select: mocks.select,
    transaction: mocks.transaction,
  },
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { updateEvent } from "./actions";

beforeEach(() => {
  vi.resetAllMocks();
});

describe("updateEvent", () => {
  it("rejects without any DB operation when unauthenticated", async () => {
    mocks.requireSession.mockRejectedValue(new Error("Authentication required"));

    const formData = new FormData();
    formData.set("title", "Dinner");
    formData.set("startsAt", "2026-07-23T18:00");
    formData.set("endsAt", "2026-07-23T19:00");
    formData.set("iconId", "5");

    await expect(
      updateEvent(12, { error: null }, formData),
    ).rejects.toThrow("Authentication required");

    expect(mocks.select).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("updates event fields and replaces attendants", async () => {
    mocks.requireSession.mockResolvedValue({ user: { id: 1 } });
    mocks.select
      .mockReturnValueOnce({
        from: vi.fn(() => ({
          where: vi.fn(() => ({ limit: vi.fn().mockResolvedValue([{ id: 2 }]) })),
        })),
      })
      .mockReturnValueOnce({
        from: vi.fn(() => ({
          where: vi.fn().mockResolvedValue([{ id: 2 }]),
        })),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockResolvedValue([{ id: 5 }]),
      });

    const returning = vi.fn().mockResolvedValue([{ id: 12 }]);
    const updateWhere = vi.fn(() => ({ returning }));
    const set = vi.fn(() => ({ where: updateWhere }));
    const deleteWhere = vi.fn().mockResolvedValue(undefined);
    const attendantValues = vi.fn().mockResolvedValue(undefined);
    const transaction = {
      update: vi.fn(() => ({ set })),
      delete: vi.fn(() => ({ where: deleteWhere })),
      insert: vi.fn(() => ({ values: attendantValues })),
    };
    mocks.transaction.mockImplementation(async (callback) =>
      callback(transaction),
    );

    const formData = new FormData();
    formData.set("title", "Updated dinner");
    formData.set("userId", "2");
    formData.set("hidden", "on");
    formData.set("startsAt", "2026-07-24T18:00");
    formData.set("endsAt", "2026-07-24T19:00");
    formData.set("iconId", "5");
    formData.append("attendantIds", "2");

    await updateEvent(12, { error: null }, formData);

    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Updated dinner",
        userId: 2,
        hidden: true,
        iconId: 5,
      }),
    );
    expect(attendantValues).toHaveBeenCalledWith([
      { eventId: 12, userId: 2 },
    ]);
    expect(transaction.delete).toHaveBeenCalledWith(eventContacts);
    expect(revalidatePath).toHaveBeenCalledWith("/events/12");
    expect(mocks.redirect).toHaveBeenCalledWith("/events/12");
  });

  it("preserves existing attendance when a submitted contact no longer exists", async () => {
    mocks.select
      .mockReturnValueOnce({ from: () => ({ where: () => ({ limit: () => [{ id: 2 }] }) }) })
      .mockReturnValueOnce({ from: () => ({ where: () => [] }) });
    const form = new FormData();
    Object.entries({
      title: "Dinner", startsAt: "2026-07-24T18:00", endsAt: "2026-07-24T19:00",
      userId: "2", contactIds: "2",
    }).forEach(([key, value]) => form.set(key, value));
    const result = await updateEvent(12, { error: null }, form);
    expect(result.error).toBeTruthy();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
