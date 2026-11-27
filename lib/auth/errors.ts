export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export class UserNotFoundError extends AuthError {
  constructor(userId: number) {
    super(`User not found: ${userId}`);
    this.name = "UserNotFoundError";
  }
}

export class CredentialsChangedError extends AuthError {
  constructor() {
    super("Credentials changed during sign-in");
    this.name = "CredentialsChangedError";
  }
}
