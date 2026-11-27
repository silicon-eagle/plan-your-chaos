CREATE TABLE "application_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"idle_session_minutes" integer DEFAULT 1440 NOT NULL,
	"absolute_session_minutes" integer DEFAULT 10080 NOT NULL,
	"challenge_lifetime_minutes" integer DEFAULT 10 NOT NULL,
	"lockout_minutes" integer DEFAULT 15 NOT NULL,
	"max_failed_attempts" integer DEFAULT 5 NOT NULL,
	CONSTRAINT "application_settings_singleton" CHECK ("application_settings"."id" = 1),
	CONSTRAINT "application_settings_positive" CHECK (
    "application_settings"."idle_session_minutes" > 0 AND "application_settings"."absolute_session_minutes" > 0
    AND "application_settings"."challenge_lifetime_minutes" > 0 AND "application_settings"."lockout_minutes" > 0
    AND "application_settings"."max_failed_attempts" > 0
  )
);
--> statement-breakpoint
CREATE TABLE "session_history" (
	"session_id" integer PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"signed_in_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"signed_out" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session_history" ADD CONSTRAINT "session_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_history_user_id_idx" ON "session_history" USING btree ("user_id");
--> statement-breakpoint
INSERT INTO "application_settings" DEFAULT VALUES;
--> statement-breakpoint
CREATE FUNCTION "sync_session_history"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  deadline timestamptz;
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- Older app versions delete the row if setting the browser cookie fails.
    IF OLD.revoked_at IS NULL AND LEAST(OLD.idle_expires_at, OLD.absolute_expires_at) > CURRENT_TIMESTAMP THEN
      DELETE FROM public.session_history WHERE session_id = OLD.id;
    END IF;
    RETURN OLD;
  END IF;

  deadline := LEAST(NEW.idle_expires_at, NEW.absolute_expires_at);
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.session_history (session_id, user_id, signed_in_at, expires_at)
    VALUES (NEW.id, NEW.user_id, NEW.created_at, deadline);
  ELSIF OLD.revoked_at IS NULL THEN
    UPDATE public.session_history
    SET expires_at = deadline,
        revoked_at = CASE WHEN NEW.revoked_at < deadline THEN NEW.revoked_at END,
        signed_out = COALESCE(NEW.revoked_at < deadline AND NEW.revocation_reason = 'user_logout', false)
    WHERE session_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "sessions_sync_history"
AFTER INSERT OR UPDATE OF idle_expires_at, absolute_expires_at, revoked_at OR DELETE ON "sessions"
FOR EACH ROW
EXECUTE FUNCTION "sync_session_history"();
--> statement-breakpoint
-- Track future expiration or revocation of active sessions without backfilling past sign-ins.
INSERT INTO "session_history" ("session_id", "user_id", "expires_at")
SELECT "id", "user_id", LEAST("idle_expires_at", "absolute_expires_at")
FROM "sessions"
WHERE "revoked_at" IS NULL
  AND LEAST("idle_expires_at", "absolute_expires_at") > CURRENT_TIMESTAMP;