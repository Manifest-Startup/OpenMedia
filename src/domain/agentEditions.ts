/**
 * Editions of the account MCP server (ADR 0048).
 *
 * `full` is every account tool. `directory` is the same server, minus the tools that the Claude
 * directory's policy does not list. `chatgpt` is the directory edition minus everything that
 * starts a payment, sets up payouts or sells digital content, which OpenAI's plugin guidelines
 * don't allow ("plugins may conduct commerce only for physical goods"; no money or crypto
 * transfers). People still do those things in Open Media: an edition's agents hand them over with
 * `open_in_app` (the `setting` named here).
 * One rule, read by the Worker (which tools to register and where) and the plugin builds (what the skills say).
 */
export type AccountEdition = 'full' | 'directory' | 'chatgpt';
export type ReducedEdition = Exclude<AccountEdition, 'full'>;

export interface DirectoryHandOff {
  /** Why the edition leaves the tool out. */
  reason: 'third_party_password' | 'personal_session' | 'crypto_transaction' | 'signed_in_by_oauth' | 'payment' | 'digital_goods';
  /** The `open_in_app` setting where the person does it themselves; none when OAuth already did it. */
  setting?: 'email' | 'chat-networks' | 'payments' | 'tips';
}

/** Tools the directory edition does not register, and where the person does each one instead. */
export const directoryHandOffs: Readonly<Record<string, DirectoryHandOff>> = {
  connect_mailbox: { reason: 'third_party_password', setting: 'email' },
  start_chat_network_sign_in: { reason: 'third_party_password', setting: 'chat-networks' },
  continue_chat_network_sign_in: { reason: 'third_party_password', setting: 'chat-networks' },
  cancel_chat_network_sign_in: { reason: 'third_party_password', setting: 'chat-networks' },
  send_bridged_message: { reason: 'personal_session', setting: 'chat-networks' },
  submit_payment_transaction: { reason: 'crypto_transaction', setting: 'payments' },
  // The directory edition is reached only over OAuth, so the email-code sign-in for token clients isn't needed.
  request_sign_in_code: { reason: 'signed_in_by_oauth' },
  sign_in_with_code: { reason: 'signed_in_by_oauth' },
  refresh_sign_in: { reason: 'signed_in_by_oauth' },
};

/**
 * Tools the ChatGPT edition leaves out on top of the directory's: no payment is started, offered
 * or set up from ChatGPT, and nothing digital is sold. Reading past payments stays.
 */
export const chatgptHandOffs: Readonly<Record<string, DirectoryHandOff>> = {
  ...directoryHandOffs,
  get_payment_options: { reason: 'payment', setting: 'payments' },
  start_payment: { reason: 'payment', setting: 'payments' },
  start_payout_setup: { reason: 'payment', setting: 'payments' },
  refresh_payout_setup: { reason: 'payment', setting: 'payments' },
  set_tips: { reason: 'digital_goods', setting: 'tips' },
  publish_paid_post: { reason: 'digital_goods', setting: 'payments' },
};

export const editionHandOffs: Readonly<Record<ReducedEdition, Readonly<Record<string, DirectoryHandOff>>>> = {
  directory: directoryHandOffs,
  chatgpt: chatgptHandOffs,
};

/**
 * Where each edition is served: `oauth` is the address hosts connect (OAuth-protected), `token` the
 * Worker route it forwards to as the person (also reachable with a bearer token).
 */
export const editionPaths: Readonly<Record<AccountEdition, { oauth: string; token: string }>> = {
  full: { oauth: '/account/mcp', token: '/me/mcp' },
  directory: { oauth: '/account/directory/mcp', token: '/me/directory/mcp' },
  chatgpt: { oauth: '/account/chatgpt/mcp', token: '/me/chatgpt/mcp' },
};

const trimmed = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

/** The edition served at an OAuth path (`/account/...`), if any. */
export function editionForOAuthPath(pathname: string): AccountEdition | undefined {
  const path = trimmed(pathname);
  return (Object.keys(editionPaths) as AccountEdition[]).find((edition) => editionPaths[edition].oauth === path);
}

/** The edition served at a token path (`/me/...`), if any. */
export function editionForTokenPath(pathname: string): AccountEdition | undefined {
  const path = trimmed(pathname);
  return (Object.keys(editionPaths) as AccountEdition[]).find((edition) => editionPaths[edition].token === path);
}

/**
 * Payment rails each edition's `start_payment` offers. The directory edition pays by card only;
 * the ChatGPT edition doesn't register `start_payment` at all (chatgptHandOffs).
 */
export const paymentRails = { full: ['card', 'onchain'], directory: ['card'], chatgpt: ['card'] } as const satisfies Record<AccountEdition, readonly string[]>;

export function editionHasTool(edition: AccountEdition, name: string): boolean {
  return edition === 'full' || !(name in editionHandOffs[edition]);
}
