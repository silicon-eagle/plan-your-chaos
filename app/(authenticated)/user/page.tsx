import { requirePageSession } from "@/lib/auth/authorization";
import { getAccountHistory } from "@/lib/auth/history";
import { AccountHistory, getHistoryPageNumber } from "@/components/AccountHistory";
import { UserAvatar } from "@/components/UserAvatar/UserAvatar";
import styles from "./page.module.css";
import { SecurityForms } from "./SecurityForms";

type Props = {
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function UserPage({ searchParams }: Props) {
  const session = await requirePageSession();
  const { user } = session;
  const page = getHistoryPageNumber((await searchParams).page);
  const history = await getAccountHistory(user.id, page);

  return (
    <main className="user-page">
      <section className={`pixel-border user-panel ${styles.panel}`} aria-labelledby="user-heading">
        <h1 id="user-heading">Account</h1>

        <div className="user-list">
          <div className="user-identity">
            <UserAvatar name={user.name} decorative />
            <span>{user.name}</span>
          </div>
        </div>

        <section aria-labelledby="security-heading">
          <h2 id="security-heading">Security</h2>
          <SecurityForms />
        </section>

        <AccountHistory history={history} page={page} basePath="/user" />
      </section>
    </main>
  );
}
