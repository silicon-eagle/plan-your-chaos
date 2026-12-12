"use client";

import { useActionState, useState } from "react";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import type { Contact } from "@/lib/contacts/data";
import { EventIconPicker } from "@/components/EventIconPicker/EventIconPicker";
import type { EventIcon } from "@/lib/events/icons";
import { removeContact, saveContact } from "./actions";
import styles from "./contacts.module.css";

export function ContactForm({ contact, icons, initialIconId, canManage }: {
  contact?: Contact; icons: EventIcon[]; initialIconId: number; canManage?: boolean;
}) {
  const [state, action, pending] = useActionState(saveContact.bind(null, contact?.id ?? null), {});
  const [name, setName] = useState(contact?.name ?? "");
  const [address, setAddress] = useState(contact?.address ?? "");
  const [phone, setPhone] = useState(contact?.phone ?? "");
  const [email, setEmail] = useState(contact?.email ?? "");
  const [birthday, setBirthday] = useState(contact?.birthday ?? "");
  const [iconId, setIconId] = useState(initialIconId);

  return (
    <main className={styles.page}>
      <section className={`pixel-border ${styles.panel}`} aria-labelledby="contact-heading">
        <h1 id="contact-heading">{contact ? "Edit contact" : "Create contact"}</h1>
        <form action={action} className={styles.form} aria-labelledby="contact-heading">
          {state.error && <p role="alert">{state.error}</p>}
          <input type="hidden" name="iconId" value={iconId} />
          <EventIconPicker id="contact-icon" label="Contact icon" icons={icons} selectedIconId={iconId} onSelect={setIconId} />
          <label>Name (required)
            <input name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          {contact?.userId != null && <p>Changing this name does not change the name used to sign in.</p>}
          <label>Birthday
            <input name="birthday" type="date" autoComplete="bday" value={birthday} onChange={(e) => setBirthday(e.target.value)} />
          </label>
          <label>Address
            <textarea name="address" autoComplete="street-address" rows={3}
              value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <label>Phone
            <input name="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>Email
            <input name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <div className={styles.actions}>
            <PixelButton type="submit" disabled={pending}>Save contact</PixelButton>
            <PixelButton href="/contacts">Cancel</PixelButton>
          </div>
        </form>
        {canManage && contact && (contact.userId === null
          ? <DeleteContact id={contact.id} name={contact.name} />
          : <p>An Admin must delete the linked account before you can delete this contact.</p>)}
      </section>
    </main>
  );
}

function DeleteContact({ id, name }: { id: number; name: string }) {
  const [state, action, pending] = useActionState(removeContact.bind(null, id), {});
  return (
    <details>
      <summary>Delete contact</summary>
      <form action={action} className={styles.form}>
        <p>Delete {name} and remove them from all past and future events? The events themselves will stay.</p>
        {state.error && <p role="alert">{state.error}</p>}
        <PixelButton type="submit" disabled={pending}>Confirm deletion</PixelButton>
      </form>
    </details>
  );
}
