import { redirect } from "next/navigation";
import { requirePageSession } from "@/lib/auth/authorization";

export async function requireHouseholdPageSession() {
  const session = await requirePageSession();
  if (session.user.role === "Admin") redirect("/users");
  return session;
}
