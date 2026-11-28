import "server-only";

import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import { contacts, eventAttendants, eventContacts, events, icons, users } from "@/db/schema";
import { requireSession } from "@/lib/auth/authorization";
import { USER_ROLE_IDS } from "@/lib/auth/roles";
import { withDatabaseLogging } from "@/lib/logging/logger";
import { eventVisibility } from "./visibility";

export async function getEventsInRange(
  from: Date,
  to: Date,
  options: { usersOnly?: boolean } = {},
) {
  const session = await requireSession();

  return withDatabaseLogging(
    "events.list",
    { from: from.toISOString(), to: to.toISOString() },
    async () => {
      const matchingEvents = await db
        .select()
        .from(events)
        .where(
          and(
            lt(events.startsAt, to),
            gt(events.endsAt, from),
            eventVisibility(session.user),
          ),
        )
        .orderBy(asc(events.startsAt));

      if (matchingEvents.length === 0) {
        return [];
      }

      const iconIds = [
        ...new Set(
          matchingEvents
            .map(({ iconId }) => iconId)
            .filter((iconId): iconId is number => typeof iconId === "number"),
        ),
      ];
      const eventIds = matchingEvents.map(({ id }) => id);
      const [attendanceRows, iconRows, guestRows] = await Promise.all([
        db
          .select({
            eventId: eventAttendants.eventId,
            id: users.id,
            name: users.name,
            createdAt: users.createdAt,
          })
          .from(eventAttendants)
          .innerJoin(users, eq(eventAttendants.userId, users.id))
          .where(
            and(
              inArray(eventAttendants.eventId, eventIds),
              eq(users.roleId, USER_ROLE_IDS.User),
            ),
          )
          .orderBy(asc(users.name)),
        iconIds.length > 0
          ? db
              .select({
                id: icons.id,
                name: icons.name,
                fileName: icons.fileName,
              })
              .from(icons)
              .where(inArray(icons.id, iconIds))
          : Promise.resolve([]),
        options.usersOnly ? [] : db
          .select({ eventId: eventContacts.eventId, name: contacts.name })
          .from(eventContacts)
          .innerJoin(contacts, eq(eventContacts.contactId, contacts.id))
          .where(inArray(eventContacts.eventId, eventIds))
          .orderBy(asc(contacts.name)),
      ]);

      return matchingEvents.map((event) => ({
        ...event,
        icon: iconRows.find(({ id }) => id === event.iconId) ?? null,
        guests: guestRows.filter(({ eventId }) => eventId === event.id).map(({ name }) => ({ name })),
        attendants: attendanceRows
          .filter(({ eventId }) => eventId === event.id)
          .map(({ id, name, createdAt }) => ({
            id,
            name,
            createdAt,
          })),
      }));
    },
  );
}
