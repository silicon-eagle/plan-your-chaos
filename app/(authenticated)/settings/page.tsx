import { requirePageRole } from "@/lib/auth/authorization";
import { getAuthSettings } from "@/lib/auth/settings";
import styles from "../users/admin.module.css";
import { SettingsForm } from "./SettingsForm";

export default async function SettingsPage() {
  await requirePageRole(["Admin"]);
  const settings = await getAuthSettings();

  return (
    <main className={styles.page}>
      <section className={`pixel-border ${styles.panel}`} aria-labelledby="settings-heading">
        <h1 id="settings-heading">Settings</h1>
        <SettingsForm settings={settings} />
      </section>
    </main>
  );
}
