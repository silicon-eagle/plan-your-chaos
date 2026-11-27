import { notFound, redirect } from "next/navigation";
import { parsePositiveInteger } from "@/app/api/events/validation";

export default async function LegacyAdminPage({
  params,
}: {
  params: Promise<{ path?: readonly string[] }>;
}) {
  const { path = [] } = await params;
  if (path.length === 0) redirect("/users");
  if (path.length === 1) {
    const [segment] = path;
    if (segment === "new") redirect("/users/new");
    const userId = parsePositiveInteger(segment);
    if (userId) redirect(`/users/${userId}`);
  }
  notFound();
}
