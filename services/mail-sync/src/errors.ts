/** An error whose message was written by us for people to read; it never contains credentials. */
export class UserFacingError extends Error {
  override name = 'UserFacingError';
}

/** The mail server refused the saved username or password: only a new sign-in fixes it, not a retry. */
export class MailSignInError extends UserFacingError {
  override name = 'MailSignInError';
}
