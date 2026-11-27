import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import type { db } from "@/db";
import { users } from "@/db/schema";
import { CredentialsChangedError } from "./errors";

export type LoginCredentials = Pick<typeof users.$inferSelect, "passwordHash" | "totpSecretEncrypted">;

export async function assertCurrentCredentials(
  transaction: Pick<typeof db, "select">,
  userId: number,
  expected: Pick<LoginCredentials, "passwordHash"> & Partial<Pick<LoginCredentials, "totpSecretEncrypted">>,
): Promise<void> {
  const [user] = await transaction.select({ id: users.id })
    .from(users).where(and(
      eq(users.id, userId),
      expected.passwordHash === null ? isNull(users.passwordHash) : eq(users.passwordHash, expected.passwordHash),
      expected.totpSecretEncrypted === undefined ? undefined
        : expected.totpSecretEncrypted === null ? isNull(users.totpSecretEncrypted)
        : eq(users.totpSecretEncrypted, expected.totpSecretEncrypted),
    )).for("update").limit(1);
  if (!user) throw new CredentialsChangedError();
}
