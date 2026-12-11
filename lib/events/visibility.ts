import "server-only";

import { and, eq, sql, type SQLWrapper } from "drizzle-orm";
import { events, readerIconPermissions, users } from "@/db/schema";
import type { UserRole } from "@/lib/auth/roles";

export type EventViewer = {
  id: number;
  role: UserRole;
};

export function readerCanSeeIcon(readerId: number, iconId: SQLWrapper) {
  return sql<boolean>`exists (
      select 1
      from ${users}
      where ${users.id} = ${readerId}
        and (
          ${users.readerAllIcons} = true
          or exists (
            select 1
            from ${readerIconPermissions}
            where ${readerIconPermissions.userId} = ${readerId}
              and ${readerIconPermissions.iconId} = ${iconId}
          )
        )
    )`;
}

export function eventVisibility(viewer: EventViewer) {
  if (viewer.role !== "Reader") return undefined;
  return and(eq(events.hidden, false), readerCanSeeIcon(viewer.id, events.iconId));
}
