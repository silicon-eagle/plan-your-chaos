import Image from "next/image";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import { EventIcon } from "@/components/EventIcon/EventIcon";
import listStyles from "@/components/EventList/EventList.module.css";
import pageStyles from "../events/page.module.css";
import { contactSortLabels, listContacts, type ContactSort } from "@/lib/contacts/data";
import { requireHouseholdPageSession } from "../household-session";
import { ContactSortSelect } from "./ContactSortSelect";
import styles from "./contacts.module.css";

type ContactsPageProps = { searchParams?: Promise<{ sort?: string | string[] }> };

function isContactSort(value: unknown): value is ContactSort {
  return typeof value === "string" && Object.hasOwn(contactSortLabels, value);
}

export default async function ContactsPage({ searchParams }: ContactsPageProps = {}) {
  const { user } = await requireHouseholdPageSession();
  const requestedSort = (await searchParams)?.sort;
  const sort = isContactSort(requestedSort) ? requestedSort : "alphabet";
  const contacts = await listContacts(user, sort);
  const canCreate = user.role === "User";

  return (
    <main className={pageStyles.page}>
      <section className={`pixel-border ${pageStyles.panel} ${listStyles.eventList} ${listStyles.fillHeight}`} aria-labelledby="contacts-heading">
        <h1 id="contacts-heading" className={styles.heading}>
          <Image src="/images/contacts_header.png" alt="Contacts" width={106} height={17} unoptimized />
        </h1>
        <div className={styles.toolbar}>
          <ContactSortSelect sort={sort} labels={contactSortLabels} />
          {canCreate && <PixelButton href="/contacts/new">Create contact</PixelButton>}
        </div>
        {contacts.length === 0 ? (
          <p>{canCreate ? "No contacts yet." : "No contact card is linked to your login."}</p>
        ) : (
          <div className={listStyles.scrollArea}>
          <ul className={listStyles.items}>
            {contacts.map((contact) => (
              <li key={contact.id} className={styles.card}>
                <span className={listStyles.stripe} aria-hidden="true" />
                <span className={listStyles.iconFrame}><EventIcon fileName={contact.iconFile} /></span>
                <div className={styles.cardBody}>
                <h2>{contact.name}</h2>
                <dl>
                  {contact.address && <div><dt>Address</dt><dd>{contact.address}</dd></div>}
                  {contact.phone && <div><dt>Phone</dt><dd>{contact.phone}</dd></div>}
                  {contact.email && <div><dt>Email</dt><dd>{contact.email}</dd></div>}
                  {contact.birthday && <div><dt>Birthday</dt><dd><time dateTime={contact.birthday}>{contact.birthday}</time></dd></div>}
                </dl>
                <div className={styles.actions}>
                  <PixelButton href={`/contacts/${contact.id}`} aria-label={`Edit contact: ${contact.name}`}>
                    Edit contact
                  </PixelButton>
                  {canCreate && contact.userId === null && (
                    <PixelButton href={`/users/new?contactId=${contact.id}`}>Create Reader login</PixelButton>
                  )}
                </div>
                </div>
              </li>
            ))}
          </ul>
          </div>
        )}
      </section>
    </main>
  );
}
