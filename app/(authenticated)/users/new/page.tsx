import { notFound } from "next/navigation";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import { requirePageRole } from "@/lib/auth/authorization";
import { getLoginContact } from "@/lib/auth/admin-service";
import { AdminUserForm } from "../AdminUserForm";
import styles from "../admin.module.css";

export default async function NewAdminUserPage({ searchParams }: {
  searchParams: Promise<{ contactId?: string | string[] }>;
}) {
  const { contactId } = await searchParams;
  const session = await requirePageRole(contactId === undefined ? ["Admin"] : ["User"]);
  let contact: { id: number; name: string; userId: number | null } | undefined;
  if (contactId !== undefined) {
    if (typeof contactId !== "string" || !/^[1-9]\d*$/.test(contactId) || Number(contactId) > 2147483647) notFound();
    contact = await getLoginContact(Number(contactId));
    if (!contact) notFound();
  }

  return (
    <main className={styles.page}>
      <section className={`pixel-border ${styles.panel}`} aria-labelledby="create-user-heading">
        <nav aria-label="Account navigation">
          <PixelButton href={contact ? "/contacts" : "/users"} className={styles.linkButton}>
            {contact ? "Back to contacts" : "Back to users"}
          </PixelButton>
        </nav>
        <h1 id="create-user-heading">{contact ? `Create Reader login for ${contact.name}` : "Create household user"}</h1>
        <AdminUserForm key={contact?.id ?? "household"} contactId={contact?.id}
          contactLinked={contact?.userId != null} currentUserId={session.user.id} />
      </section>
    </main>
  );
}
