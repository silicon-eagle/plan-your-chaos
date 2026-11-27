CREATE TABLE "account_totp_changes" (
	"session_id" integer PRIMARY KEY NOT NULL,
	"challenge_id" uuid NOT NULL,
	"secret_encrypted" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session_history" ADD COLUMN "idle_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "session_history" ADD COLUMN "absolute_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "session_history" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "account_totp_changes" ADD CONSTRAINT "account_totp_changes_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "sync_session_history"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  deadline timestamptz;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.revoked_at IS NULL AND LEAST(OLD.idle_expires_at, OLD.absolute_expires_at) > CURRENT_TIMESTAMP THEN
      DELETE FROM public.session_history WHERE session_id = OLD.id;
    END IF;
    RETURN OLD;
  END IF;

  deadline := LEAST(NEW.idle_expires_at, NEW.absolute_expires_at);
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.session_history (
      session_id, user_id, signed_in_at, started_at, expires_at, idle_expires_at, absolute_expires_at
    ) VALUES (
      NEW.id, NEW.user_id, NEW.created_at, NEW.created_at, deadline, NEW.idle_expires_at, NEW.absolute_expires_at
    );
  ELSIF OLD.revoked_at IS NULL THEN
    UPDATE public.session_history
    SET expires_at = deadline,
        idle_expires_at = NEW.idle_expires_at,
        absolute_expires_at = NEW.absolute_expires_at,
        revoked_at = CASE WHEN NEW.revoked_at < deadline THEN NEW.revoked_at END,
        signed_out = COALESCE(NEW.revoked_at < deadline AND NEW.revocation_reason = 'user_logout', false)
    WHERE session_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
UPDATE "session_history" AS history
SET "started_at" = live."created_at",
    "idle_expires_at" = live."idle_expires_at",
    "absolute_expires_at" = live."absolute_expires_at"
FROM "sessions" AS live
WHERE history."session_id" = live."id";