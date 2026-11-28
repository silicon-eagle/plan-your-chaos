import { redirect } from "next/navigation";
import { requireHouseholdPageSession } from "../../household-session";
import { ContactForm } from "../ContactForm";
import { listContactIcons } from "@/lib/contacts/data";
import { chooseRandomIcon } from "@/lib/events/icons";

export default async function NewContactPage() {
  const { user } = await requireHouseholdPageSession();
  if (user.role !== "User") redirect("/contacts");
  const icons = await listContactIcons();
  return <ContactForm icons={icons} initialIconId={chooseRandomIcon(icons).id} />;
}
