"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { EventIcon } from "@/components/EventIcon/EventIcon";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import type { ManagedUser } from "@/lib/auth/admin-service";
import type { EventIcon as EventIconRecord } from "@/lib/events/icons";
import { manageUserAction } from "./actions";
import styles from "./admin.module.css";

export function AdminUserForm({
  user,
  contactId,
  contactLinked,
  currentUserId,
  icons = [],
}: {
  currentUserId: number;
  icons?: EventIconRecord[];
} & ({ user: ManagedUser; contactId?: never; contactLinked?: never } | { user?: never; contactId?: number; contactLinked?: boolean })) {
  const router = useRouter();
  const [state, action, pending] = useActionState(manageUserAction, {});
  const userId = user?.id;
  const [promoting, setPromoting] = useState(false);
  const editingReader = user?.role === "Reader" && !promoting;
  const [allIcons, setAllIcons] = useState(user?.readerAllIcons ?? true);
  const [selectedIconIds, setSelectedIconIds] = useState(
    user?.readerIconIds ?? [],
  );
  useEffect(() => {
    if (userId && state.updatedUserId === userId) {
      router.refresh();
    }
  }, [router, state, userId]);

  function toggleIcon(iconId: number) {
    setSelectedIconIds((current) =>
      current.includes(iconId)
        ? current.filter((id) => id !== iconId)
        : [...current, iconId],
    );
  }

  return (
    <div className={styles.management}>
      <div aria-live="polite" aria-atomic="true">
        {state.error && <p className={styles.feedback} role="alert">{state.error}</p>}
        {state.message && <p className={styles.feedback}>{state.message}</p>}
        {state.temporaryPassword && (
          <div className={styles.feedback}>
            <p>Copy this temporary password now. It cannot be retrieved later.</p>
            <output className={styles.password} aria-label="Temporary password">
              {state.temporaryPassword}
            </output>
            <p>Share it privately, then discard your copy.</p>
            {state.createdUserId && !contactId && (
              <PixelButton href={`/users/${state.createdUserId}`} className={styles.linkButton}>Manage account</PixelButton>
            )}
          </div>
        )}
      </div>

      {state.signedOut ? (
        <div className={styles.feedback}>
          <p>Your sessions have been invalidated. Save any temporary password above before signing in again.</p>
          <PixelButton href="/login" className={styles.linkButton}>Sign in again</PixelButton>
        </div>
      ) : state.createdUserId ? null : contactLinked ? (
        <p>This contact already has a login.</p>
      ) : !user ? (
        <form action={action} aria-label="Create account">
          <input type="hidden" name="operation" value={contactId ? "create-reader" : "create-user"} />
          {contactId && <input type="hidden" name="contactId" value={contactId} />}
          <fieldset className={styles.fields} disabled={pending}>
            <label className={styles.field}>
              Sign-in name
              <input className={styles.input} name="name" required maxLength={80} autoComplete="off" />
            </label>
            <PixelButton type="submit">{contactId ? "Create Reader login" : "Create household user"}</PixelButton>
          </fieldset>
        </form>
      ) : (
        <article className={styles.account} aria-label={user.name} aria-busy={pending}>
          <ul className={styles.status}>
            <li>Role: {user.role}</li>
            <li>{!user.hasPassword ? "No password issued" : user.mustSetPassword ? "Password change required" : "Password ready"}</li>
            <li>{user.hasTotp ? "Authenticator enrolled" : "Authenticator not enrolled"}</li>
          </ul>

          {user.role === "Admin" ? (
            <p>This Admin account cannot be renamed, demoted, or deleted here.</p>
          ) : (
            <form action={action} aria-label={`Edit ${user.name}`}>
              <input type="hidden" name="operation" value="update" />
              <input type="hidden" name="userId" value={user.id} />
              {user.role !== "Reader" && <input type="hidden" name="role" value={user.role} />}
              <input type="hidden" name="readerAllIcons" value={!editingReader || allIcons ? "true" : "false"} />
              <fieldset className={styles.fields} disabled={pending}>
                <label className={styles.field}>
                  Name
                  <input className={styles.input} name="name" defaultValue={user.name} required maxLength={80} autoComplete="off" />
                </label>
                {user.role === "Reader" ? (
                  <label className={styles.field}>
                    Role
                    <select className={styles.input} name="role" value={promoting ? "User" : "Reader"}
                      onChange={(event) => setPromoting(event.target.value === "User")}>
                      <option value="Reader">Reader</option>
                      <option value="User">User</option>
                    </select>
                  </label>
                ) : <p>Household Users can create new Reader logins from Contacts.</p>}
                {user.role === "Reader" && promoting && (
                  <p>Guest attendance moves to this household account. The contact stays in the address book without a login.</p>
                )}
                {editingReader && (
                  <div
                    className={styles.readerVisibility}
                    role="group"
                    aria-label="Reader event visibility"
                  >
                    <p className={styles.readerVisibilityHeading}>
                      Reader event visibility
                    </p>
                    <label className={styles.allIcons}>
                      <input
                        type="checkbox"
                        checked={allIcons}
                        onChange={(event) => setAllIcons(event.target.checked)}
                      />
                      <span>All icons</span>
                    </label>
                    <div className={styles.iconGrid}>
                      {icons.map((icon) => (
                        <label className={styles.iconPermission} key={icon.id}>
                          <input
                            className={styles.iconPermissionInput}
                            type="checkbox"
                            name="readerIconIds"
                            value={icon.id}
                            aria-label={`${icon.name} icon permission`}
                            checked={selectedIconIds.includes(icon.id)}
                            disabled={allIcons}
                            onChange={() => toggleIcon(icon.id)}
                          />
                          <EventIcon
                            fileName={icon.fileName}
                            label={`${icon.name} icon`}
                          />
                          <span className={styles.visuallyHidden}>
                            {icon.name} icon permission
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <PixelButton type="submit">Save account</PixelButton>
              </fieldset>
            </form>
          )}

          <form action={action} aria-label={`Reset authentication for ${user.name}`}>
            <input type="hidden" name="userId" value={user.id} />
            <p>Both resets invalidate all sessions and unfinished login setup.</p>
            {user.id === currentUserId && (
              <p className={styles.warning}>Resetting your own credentials signs you out.</p>
            )}
            <fieldset className={styles.buttons} disabled={pending}>
              <PixelButton type="submit" name="operation" value="issue-password">
                Issue temporary password
              </PixelButton>
              <PixelButton type="submit" name="operation" value="reset-totp">
                Reset authenticator
              </PixelButton>
            </fieldset>
          </form>

          {user.role !== "Admin" && (
            <details className={styles.deletion}>
              <summary>Delete account</summary>
              <p id={`delete-warning-${user.id}`} className={styles.warning}>
                This permanently deletes {user.name} and all events organised by {user.name},
                as well as their account-based attendance records. This cannot be undone.
                {user.role === "Reader" && " Their contact card and guest attendance are kept."}
              </p>
              <form action={action} aria-label={`Delete ${user.name}`}>
                <input type="hidden" name="operation" value="delete" />
                <input type="hidden" name="userId" value={user.id} />
                <fieldset className={styles.fields} disabled={pending}>
                  <label className={styles.field}>
                    Type &quot;{user.name}&quot; to confirm
                    <input
                      className={styles.input}
                      name="confirmation"
                      required
                      autoComplete="off"
                      aria-describedby={`delete-warning-${user.id}`}
                    />
                  </label>
                  <PixelButton type="submit">Permanently delete account</PixelButton>
                </fieldset>
              </form>
            </details>
          )}
        </article>
      )}
    </div>
  );
}
