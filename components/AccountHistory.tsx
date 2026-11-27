import { PixelButton } from "@/components/PixelButton/PixelButton";
import type { AccountHistoryPage, AccountHistorySession } from "@/lib/auth/history";
import styles from "./AccountHistory.module.css";

const statusLabels = {
  active: "Active",
  expired: "Expired",
  revoked: "Revoked",
  signed_out: "Signed out",
} as const;

const historyDateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export function getHistoryPageNumber(raw: string | string[] | undefined): number {
  const page = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : 0;
  return Number.isSafeInteger((page - 1) * 25) && page >= 1 ? page : 1;
}

function HistoryTime({ value }: { value: Date | null }) {
  return value === null
    ? "Unavailable"
    : <time dateTime={value.toISOString()}>{historyDateFormat.format(value)}</time>;
}

function HistoryEntry({ session }: { session: AccountHistorySession }) {
  const { signedInAt, idleExpiresAt, absoluteExpiresAt, expiresAt, endedAt, status } = session;
  return (
    <details>
      <summary>
        <span>{statusLabels[status]}</span>
        <span className={styles.signInTime}>Signed in: <HistoryTime value={signedInAt} /></span>
      </summary>
      <dl className={styles.details}>
        <div>
          <dt>Idle deadline</dt>
          <dd><HistoryTime value={idleExpiresAt} /></dd>
        </div>
        <div>
          <dt>Maximum deadline</dt>
          <dd><HistoryTime value={absoluteExpiresAt} /></dd>
        </div>
        <div>
          <dt>Effective expiry</dt>
          <dd><HistoryTime value={expiresAt} /></dd>
        </div>
        {endedAt !== null && (
          <div>
            <dt>Ended</dt>
            <dd><HistoryTime value={endedAt} /></dd>
          </div>
        )}
      </dl>
    </details>
  );
}

type Props = {
  history: AccountHistoryPage;
  page: number;
  basePath: string;
};

export function AccountHistory({ history: { sessions, hasNextPage }, page, basePath }: Props) {
  return (
    <section aria-labelledby="history-heading">
      <h2 id="history-heading">Session history</h2>
      {sessions.length > 0 ? (
        <>
          <p>Times shown in UTC.</p>
          <ol className={styles.history} role="list">
            {sessions.map((session) => (
              <li key={session.sessionId}>
                <HistoryEntry session={session} />
              </li>
            ))}
          </ol>
        </>
      ) : <p>No sessions on this page.</p>}

      {(page > 1 || hasNextPage) && (
        <nav className={styles.pagination} aria-label="Session history pages">
          {page > 1 && <PixelButton href={`${basePath}?page=${page - 1}`}>Previous page</PixelButton>}
          <span>Page {page}</span>
          {hasNextPage && <PixelButton href={`${basePath}?page=${page + 1}`}>Next page</PixelButton>}
        </nav>
      )}
    </section>
  );
}
