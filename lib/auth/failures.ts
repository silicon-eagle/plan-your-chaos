import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";
import type { db } from "@/db";
import { users } from "@/db/schema";
import { MS_PER_MINUTE } from "./constants";
import type { AuthSettings } from "./settings";

export async function recordFailedAttempt(
  database: Pick<typeof db, "update">,
  userId: number,
  now: Date,
  { lockoutMinutes, maxFailedAttempts }: Pick<AuthSettings, "lockoutMinutes" | "maxFailedAttempts">,
): Promise<void> {
  const lockReached = sql`${users.failedLoginCount} >= ${maxFailedAttempts - 1}`;
  const deadline = new Date(now.getTime() + lockoutMinutes * MS_PER_MINUTE);

  await database.update(users)
    .set({
      failedLoginCount: sql`CASE WHEN ${lockReached} THEN 0 ELSE ${users.failedLoginCount} + 1 END`,
      lockedUntil: sql`CASE WHEN ${lockReached} THEN ${deadline.toISOString()}::timestamptz ELSE NULL END`,
    })
    .where(and(eq(users.id, userId), isNull(users.lockedUntil)));
}
