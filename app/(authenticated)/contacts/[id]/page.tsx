import { notFound } from "next/navigation";
import { getContact, listContactIcons, validContactId } from "@/lib/contacts/data";
import { requireHouseholdPageSession } from "../../household-session";
import { ContactForm } from "../ContactForm";

export default async function EditContactPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireHouseholdPageSession();
  const id = Number((await params).id);
  if (!validContactId(id)) notFound();
  const contact = await getContact(user, id);
  if (!contact) notFound();
  return <ContactForm contact={contact} icons={await listContactIcons()} initialIconId={contact.iconId}
    canManage={user.role === "User"} />;
}
