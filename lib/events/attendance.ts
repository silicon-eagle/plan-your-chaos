import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { contacts, eventAttendants, eventContacts, users } from "@/db/schema";
import { USER_ROLE_IDS } from "@/lib/auth/roles";

export function getContactOptions() {
  return db.select({ id: contacts.id, name: contacts.name })
    .from(contacts).orderBy(asc(contacts.name), asc(contacts.id));
}

export function getEventGuestNames(eventId: number) {
  return db.select({ name: contacts.name }).from(eventContacts)
    .innerJoin(contacts, eq(contacts.id, eventContacts.contactId))
    .where(eq(eventContacts.eventId, eventId))
    .orderBy(asc(contacts.name), asc(contacts.id));
}

export async function validAttendance(attendantIds: number[], contactIds: number[]) {
  const [selectedUsers, selectedContacts] = await Promise.all([
    attendantIds.length
      ? db.select({ id: users.id }).from(users).where(and(
          inArray(users.id, attendantIds), eq(users.roleId, USER_ROLE_IDS.User),
        ))
      : [],
    contactIds.length
      ? db.select({ id: contacts.id }).from(contacts).where(inArray(contacts.id, contactIds))
      : [],
  ]);
  return selectedUsers.length === attendantIds.length && selectedContacts.length === contactIds.length;
}

export async function insertAttendance(
  transaction: Pick<typeof db, "insert">,
  eventId: number,
  attendantIds: number[],
  contactIds: number[],
) {
  if (attendantIds.length) {
    await transaction.insert(eventAttendants).values(attendantIds.map((userId) => ({ eventId, userId })));
  }
  if (contactIds.length) {
    await transaction.insert(eventContacts).values(contactIds.map((contactId) => ({ eventId, contactId })));
  }
}
