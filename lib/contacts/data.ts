import "server-only";

import { and, asc, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { contacts, icons } from "@/db/schema";
import { ForbiddenError } from "@/lib/auth/authorization";
import type { UserRole } from "@/lib/auth/roles";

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

export function listContacts(actor: Actor) {
  return db.select({ ...getTableColumns(contacts), iconFile: icons.fileName })
    .from(contacts).innerJoin(icons, eq(contacts.iconId, icons.id)).where(contactScope(actor))
    .orderBy(sql`lower(${contacts.name})`, contacts.id);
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
  const [updated] = await db.update(contacts).set(details)
    .where(and(eq(contacts.id, id), contactScope(actor))).returning({ id: contacts.id });
  return Boolean(updated);
}
