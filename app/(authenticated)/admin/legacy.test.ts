import { describe, expect, it } from "vitest";

describe("Legacy Admin links", () => {
  it.each([
    [undefined, "/users"],
    [["new"], "/users/new"],
    [["2"], "/users/2"],
  ] as const)("redirects the old %j path to %s", async (path, destination) => {
    const { default: LegacyAdminPage } = await import("./[[...path]]/page");
    await expect(LegacyAdminPage({ params: Promise.resolve({ path }) })).rejects.toMatchObject({
      digest: expect.stringContaining(`NEXT_REDIRECT;replace;${destination};`),
    });
  });
});
