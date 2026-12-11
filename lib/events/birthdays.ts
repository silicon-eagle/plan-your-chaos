import "server-only";

import { and, eq, isNotNull, or } from "drizzle-orm";
import { db } from "@/db";
import { contacts, icons } from "@/db/schema";
import { addDays, formatDateKey, parseDateKey } from "@/lib/calendar/utils";
import { validContactId } from "@/lib/contacts/data";
import type { EventIcon } from "./icons";
import { readerCanSeeIcon, type EventViewer } from "./visibility";

type BirthdayContact = { id: number; name: string; birthday: string | null; icon: EventIcon };

function visibleBirthdayContacts(viewer: EventViewer, contactId?: number) {
  return db.select({
    id: contacts.id, name: contacts.name, birthday: contacts.birthday,
    icon: { id: icons.id, name: icons.name, fileName: icons.fileName },
  }).from(contacts)
    .innerJoin(icons, eq(icons.fileName, "birthday-cake"))
    .where(and(
      isNotNull(contacts.birthday),
      contactId === undefined ? undefined : eq(contacts.id, contactId),
      viewer.role === "Reader"
        ? or(eq(contacts.userId, viewer.id), readerCanSeeIcon(viewer.id, icons.id))
        : undefined,
    ));
}

function birthdayInYear(contact: BirthdayContact, year: number) {
  if (!contact.birthday || year < Number(contact.birthday.slice(0, 4)) || year > 9999) return null;

  const monthDay = contact.birthday.slice(5);
  const yearKey = String(year).padStart(4, "0");
  const actualDay = parseDateKey(`${yearKey}-${monthDay}`);
  const startsAt = actualDay ?? parseDateKey(`${yearKey}-02-28`)!;
  const quarter = year % 4 || 4;
  return {
    id: `birthday-${contact.id}-${yearKey}` as const,
    birthdayDate: formatDateKey(startsAt),
    title: `${contact.name}'s birthday`,
    note: actualDay ? null : `${quarter}/4 birthday: February skipped the 29th, but nobody skips cake.`,
    startsAt,
    endsAt: addDays(startsAt, 1),
    allDay: true,
    icon: contact.icon,
    attendants: [],
  };
}

// Without an end date, the upcoming lists need just one occurrence per contact.
export async function getBirthdays(viewer: EventViewer, from: Date, to?: Date) {
  const result = [];
  for (const contact of await visibleBirthdayContacts(viewer)) {
    if (!contact.birthday) continue;
    const firstYear = Math.max(from.getFullYear(), Number(contact.birthday.slice(0, 4)));
    const lastYear = to?.getFullYear() ?? firstYear + 1;
    for (let year = firstYear; year <= lastYear; year++) {
      const event = birthdayInYear(contact, year);
      if (event && event.endsAt > from && (!to || event.startsAt < to)) {
        result.push(event);
        if (!to) break;
      }
    }
  }
  return result;
}

export async function getBirthdayDetail(viewer: EventViewer, id: string) {
  const match = /^birthday-([1-9]\d*)-(\d{4})$/.exec(id);
  if (!match || !validContactId(Number(match[1]))) return null;
  const [contact] = await visibleBirthdayContacts(viewer, Number(match[1]));
  return contact ? birthdayInYear(contact, Number(match[2])) : null;
}
