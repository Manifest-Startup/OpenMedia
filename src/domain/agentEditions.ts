/**
 * Editions of the account MCP server (ADR 0048).
 *
 * `full` is every account tool. `directory` is the same server, minus the tools that the Claude
 * directory's policy does not list. People still do those things in Open Media: the
 * directory edition's agents hand them over with `open_in_app` (the `setting` named here).
 * One rule, read by the Worker (which tools to register) and the plugin build (what the skills say).
 */
export type AccountEdition = 'full' | 'directory';

export interface DirectoryHandOff {
  /** Why the directory edition leaves the tool out. */
  reason: 'third_party_password' | 'personal_session' | 'crypto_transaction' | 'signed_in_by_oauth';
  /** The `open_in_app` setting where the person does it themselves; none when OAuth already did it. */
  setting?: 'email' | 'chat-networks' | 'payments';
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

/** Payment rails each edition's `start_payment` offers. The directory edition pays by card only. */
export const paymentRails = { full: ['card', 'onchain'], directory: ['card'] } as const satisfies Record<AccountEdition, readonly string[]>;

export function editionHasTool(edition: AccountEdition, name: string): boolean {
  return edition === 'full' || !(name in directoryHandOffs);
}
