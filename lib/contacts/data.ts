import "server-only";

import { and, asc, desc, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { contacts, icons } from "@/db/schema";
import { ForbiddenError } from "@/lib/auth/authorization";
import type { UserRole } from "@/lib/auth/roles";
import { nextBirthday } from "@/lib/calendar/birthday";

export type Contact = typeof contacts.$inferSelect;
export type ContactDetails = Pick<Contact, "name" | "address" | "phone" | "email" | "iconId" | "birthday">;
type Actor = { id: number; role: UserRole };

export function validContactId(id: number) {
  return Number.isInteger(id) && id > 0 && id <= 2147483647;
}

function contactScope(actor: Actor) {
  if (actor.role === "User") return undefined;
  if (actor.role === "Reader") return eq(contacts.userId, actor.id);
  throw new ForbiddenError();
}

export const contactSortLabels = {
  alphabet: "Alphabetical",
  address: "Address",
  recent: "Recently edited or added",
  birthday: "Next birthday",
  phone: "Phone number",
} as const;
export type ContactSort = keyof typeof contactSortLabels;

export async function listContacts(actor: Actor, sort: ContactSort = "alphabet") {
  const byName = [sql`lower(${contacts.name})`, contacts.id];
  const order = sort === "recent" ? [desc(contacts.updatedAt), desc(contacts.id)]
    : sort === "address" ? [sql`lower(${contacts.address}) asc nulls last`, ...byName]
    : sort === "phone" ? [sql`nullif(regexp_replace(${contacts.phone}, '[^0-9]', '', 'g'), '') asc nulls last`, ...byName]
    : byName;
  const rows = await db.select({ ...getTableColumns(contacts), iconFile: icons.fileName })
    .from(contacts).innerJoin(icons, eq(contacts.iconId, icons.id)).where(contactScope(actor))
    .orderBy(...order);
  if (sort !== "birthday") return rows;

  const today = new Date();
  return rows.map((contact) => ({
    contact,
    next: contact.birthday ? nextBirthday(contact.birthday, today)?.getTime() ?? Infinity : Infinity,
  })).sort((a, b) => a.next === b.next ? 0 : a.next - b.next).map(({ contact }) => contact);
}

export function listContactIcons() {
  return db.select().from(icons).orderBy(asc(icons.name));
}

export async function deleteUnlinkedContact(actor: Actor, id: number) {
  if (actor.role !== "User") throw new ForbiddenError();
  const [deleted] = await db.delete(contacts)
    .where(and(eq(contacts.id, id), isNull(contacts.userId))).returning({ id: contacts.id });
  return Boolean(deleted);
}

export async function getContact(actor: Actor, id: number) {
  const [contact] = await db.select().from(contacts)
    .where(and(eq(contacts.id, id), contactScope(actor)));
  return contact;
}

export async function createContact(actor: Actor, details: ContactDetails) {
  if (actor.role !== "User") throw new ForbiddenError();
  await db.insert(contacts).values(details);
}

export async function updateContact(actor: Actor, id: number, details: ContactDetails) {
  const [updated] = await db.update(contacts).set({ ...details, updatedAt: sql`now()` })
    .where(and(eq(contacts.id, id), contactScope(actor))).returning({ id: contacts.id });
  return Boolean(updated);
}
