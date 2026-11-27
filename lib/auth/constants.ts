export const SESSION_COOKIE_NAME = "plan-your-chaos-session";
export const CHALLENGE_COOKIE_NAME = "plan-your-chaos-login-challenge";

export const MS_PER_MINUTE = 60_000;
export const MINUTES_PER_HOUR = 60;

export const DEFAULT_AUTH_SETTINGS = {
  idleSessionMinutes: 24 * 60,
  absoluteSessionMinutes: 7 * 24 * 60,
  challengeLifetimeMinutes: 10,
  lockoutMinutes: 15,
  maxFailedAttempts: 5,
} as const;

export const AUTH_LIMITS = {
  passwordMinLength: 12,
  passwordMaxLength: 128,
  maxFailedAttempts: DEFAULT_AUTH_SETTINGS.maxFailedAttempts,
  lockoutMs: DEFAULT_AUTH_SETTINGS.lockoutMinutes * MS_PER_MINUTE,
  challengeLifetimeMs: DEFAULT_AUTH_SETTINGS.challengeLifetimeMinutes * MS_PER_MINUTE,
  idleSessionMs: DEFAULT_AUTH_SETTINGS.idleSessionMinutes * MS_PER_MINUTE,
  absoluteSessionMs: DEFAULT_AUTH_SETTINGS.absoluteSessionMinutes * MS_PER_MINUTE,
  activityWriteIntervalMs: 5 * MS_PER_MINUTE,
  totpPeriodSeconds: 30,
  totpDigits: 6,
  totpWindow: 1,
} as const;
