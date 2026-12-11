import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireSession } from "@/lib/auth/authorization";
import { canEditEvents, USER_ROLE_IDS } from "@/lib/auth/roles";
import { getVisibleIconOptions } from "@/lib/events/icon-options";
import { getEventsInRange } from "@/lib/events/queries";
import { getBirthdays } from "@/lib/events/birthdays";
import {
  EventListClient,
  type EventListItem,
} from "./EventListClient";

type EventListProps = {
  from: Date;
  to: Date;
  showCreateButton?: boolean;
  showUpcomingFilter?: boolean;
  showIconFilter?: boolean;
  showFilters?: boolean;
  compact?: boolean;
  showHeader?: boolean;
  fillHeight?: boolean;
  nextBirthdayOnly?: boolean;
};

export async function EventList({
  from,
  to,
  showCreateButton = false,
  showUpcomingFilter = false,
  showIconFilter = false,
  showFilters = true,
  compact = false,
  showHeader = false,
  fillHeight = false,
  nextBirthdayOnly = false,
}: EventListProps) {
  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    from >= to
  ) {
    throw new RangeError("EventList requires a valid date range");
  }

  const session = await requireSession();
  const now = new Date();

  const [storedEvents, birthdays, householdUsers, eventIcons] = await Promise.all([
    getEventsInRange(from, to, { usersOnly: true }),
    getBirthdays(session.user, nextBirthdayOnly ? now : from, nextBirthdayOnly ? undefined : to),
    showFilters
      ? db
          .select({
            id: users.id,
            name: users.name,
          })
          .from(users)
          .where(eq(users.roleId, USER_ROLE_IDS.User))
          .orderBy(asc(users.name))
      : Promise.resolve([]),
    showFilters && showIconFilter
      ? getVisibleIconOptions(session.user)
      : Promise.resolve([]),
  ]);
  const events = [...storedEvents, ...birthdays].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const items: EventListItem[] = events.map((event) => ({
    id: event.id,
    title: event.title,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt.toISOString(),
    allDay: event.allDay,
    icon: event.icon,
    ...("birthdayDate" in event && { birthdayDate: event.birthdayDate, note: event.note }),
    attendants: event.attendants.map(({ id, name }) => ({
      id,
      name,
    })),
  }));

  return (
    <EventListClient
      events={items}
      users={householdUsers}
      icons={eventIcons}
      showCreateButton={showCreateButton && canEditEvents(session.user.role)}
      showUpcomingFilter={showUpcomingFilter}
      showIconFilter={showIconFilter}
      showFilters={showFilters}
      compact={compact}
      showHeader={showHeader}
      fillHeight={fillHeight}
      currentTime={now.toISOString()}
    />
  );
}
