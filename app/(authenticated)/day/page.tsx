import { notFound } from "next/navigation";
import { requireHouseholdPageSession } from "../household-session";

export default async function DayIndexPage() {
  await requireHouseholdPageSession();
  notFound();
}
