"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/authorization";
import { createContact, deleteUnlinkedContact, updateContact, validContactId } from "@/lib/contacts/data";
import { logger } from "@/lib/logging/logger";

export type ContactState = { error?: string };

function readText(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() || null : null;
}

export async function saveContact(
  id: number | null,
  _previous: ContactState,
  form: FormData,
): Promise<ContactState> {
  const { user } = await requireRole(id === null ? ["User"] : ["User", "Reader"]);
  if (id !== null && !validContactId(id)) notFound();

  const name = readText(form, "name");
  if (!name) return { error: "Enter a contact name." };
  const email = readText(form, "email");
  if (email && !/^[^\s@]+@[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  const iconId = Number(form.get("iconId"));
  if (!validContactId(iconId)) return { error: "Select a contact icon." };
  const details = { name, email, iconId, address: readText(form, "address"), phone: readText(form, "phone") };

  let saved = true;
  try {
    if (id === null) await createContact(user, details);
    else saved = await updateContact(user, id, details);
  } catch {
    // Database errors can include the submitted address and phone in query parameters.
    logger.error("contact.save.failed", { contactId: id });
    return { error: "Could not save the contact. Try again." };
  }

  if (!saved) notFound();
  if (id !== null) revalidatePath(`/contacts/${id}`);
  revalidatePath("/contacts");
  redirect("/contacts");
}

export async function removeContact(id: number, _previous: ContactState): Promise<ContactState> {
  void _previous;
  const { user } = await requireRole(["User"]);
  if (!validContactId(id)) notFound();
  if (!(await deleteUnlinkedContact(user, id))) {
    return { error: "Contact not deleted. It no longer exists or still has a linked account. An Admin must delete the linked account first." };
  }
  revalidatePath("/contacts");
  revalidatePath("/events/[id]", "page");
  revalidatePath("/events/[id]/edit", "page");
  redirect("/contacts");
}
