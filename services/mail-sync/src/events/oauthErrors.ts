/** The fields of the OAuth provider's AuthorizationError that go back to the client. */
export interface RedirectableAuthorizationError { code: string; description: string; redirectUri?: string; state?: string; issuer?: string }

/**
 * Where an authorization error sends the browser: the client's redirect URI with error,
 * error_description, state and iss. RFC 9207 needs iss on error responses too, and ChatGPT
 * rejects a response without it when the server advertises authorization_response_iss_parameter_supported.
 */
export function authorizationErrorLocation(error: RedirectableAuthorizationError & { redirectUri: string }): string {
  const redirect = new URL(error.redirectUri);
  redirect.searchParams.set('error', error.code);
  redirect.searchParams.set('error_description', error.description);
  if (error.state) redirect.searchParams.set('state', error.state);
  if (error.issuer) redirect.searchParams.set('iss', error.issuer);
  return redirect.toString();
}
