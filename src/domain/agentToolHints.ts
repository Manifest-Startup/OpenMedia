/**
 * MCP tool annotations for the account and public servers (ADR 0048), as data.
 *
 * Hosts use them to decide when to ask the person first, and OpenAI's plugin review checks each one
 * against what the tool does:
 * - `destructiveHint` is true for a write that deletes, overwrites the person's content, cancels,
 *   revokes access, or sends something others see that can't be taken back (a post, a message,
 *   an email, a report, a payment). Being able to undo it later doesn't make it false.
 * - `openWorldHint` is true when the tool reaches public, open-ended things: posts and people on
 *   open networks, the open web, outside services, or other people's inboxes. It is false for the
 *   person's own bounded account and Open Media's own catalogs.
 * Every write tool is listed in exactly one of `destructiveTools` or `additiveTools`, so a new tool
 * can't ship without a decision (agentToolHints.test.ts).
 */
export interface ToolHints { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean }

/** Writes that delete, overwrite, cancel, revoke or send irreversibly. */
export const destructiveTools: ReadonlySet<string> = new Set([
  // Deletes and removals
  'delete_post', 'delete_my_account', 'delete_contact', 'delete_feed_lens', 'discard_message_draft', 'remove_wallet', 'remove_follower', 'remove_mailbox', 'remove_ai_key', 'clear_ai_chat',
  // Revoking access or cancelling
  'unfollow', 'unfollow_web_feed', 'block_person', 'disconnect_chat_network', 'disconnect_network', 'cancel_network_action', 'cancel_chat_network_sign_in', 'undo_on_network',
  // Overwriting the person's content
  'edit_profile', 'set_profile_fields', 'set_professional_profile', 'set_linked_accounts', 'import_resume', 'import_portfolio', 'update_listing', 'revert_feed_lens', 'tune_feed_lens',
  // Sends others see, which can't be unsent
  'publish_post', 'publish_job', 'publish_listing', 'publish_paid_post', 'comment_on_post', 'reshare_post', 'cross_post', 'interact_on_network', 'comment_on_web_item', 'reshare_web_item',
  'start_conversation', 'send_message', 'send_message_draft', 'reply_in_inbox', 'send_email', 'send_bridged_message',
  'report_post', 'report_conversation', 'report_comment', 'report_person',
  // Decisions and money
  'answer_follow_request', 'decide_listing', 'answer_appeal', 'submit_verification', 'start_payment', 'submit_payment_transaction',
]);

/** Writes that only add, mark or change a preference, and destroy nothing. */
export const additiveTools: ReadonlySet<string> = new Set([
  'request_sign_in_code', 'sign_in_with_code', 'refresh_sign_in',
  'ask_ai', 'like_post', 'save_message_draft', 'update_message_draft', 'mark_conversation_read', 'mark_conversation_unread', 'set_read_receipts', 'save_contacts',
  'set_up_profile', 'get_verification_task', 'rate_listing', 'check_payment', 'start_payout_setup', 'refresh_payout_setup', 'set_ondc_store', 'set_tips', 'set_my_privacy',
  'start_identity_verification', 'follow_web_feed', 'import_opml', 'save_feed_lens', 'install_feed_lens', 'follow', 'mark_inbox_read', 'connect_mailbox', 'sync_mailbox',
  'start_chat_network_sign_in', 'continue_chat_network_sign_in', 'set_network_posting_default', 'react_to_message', 'set_feed_interests', 'like_web_item', 'mark_email_read',
  'mark_bridged_chat_read', 'choose_ai_model',
]);

/** Tools that reach public, open-ended things (open networks, the web, outside services, other people). */
export const openWorldTools: ReadonlySet<string> = new Set([
  // Public reads across networks and the web
  'get_feed', 'preview_feed_lens', 'search', 'get_network_replies', 'get_post', 'get_profile', 'get_resume', 'get_person_timeline', 'find_upcoming_events', 'find_jobs',
  'preview_profile_from_url', 'preview_web_feed', 'get_my_feed', 'get_web_feed_items', 'get_web_item_comments', 'find_people', 'search_gifs',
  // Outside services
  'ask_ai', 'follow_web_feed', 'import_opml', 'sync_mailbox',
  // Things other people see, on Open Media or another network
  'publish_post', 'publish_job', 'publish_listing', 'publish_paid_post', 'update_listing', 'rate_listing', 'comment_on_post', 'reshare_post', 'like_post', 'cross_post', 'interact_on_network',
  'undo_on_network', 'comment_on_web_item', 'reshare_web_item', 'like_web_item', 'follow', 'unfollow', 'start_conversation', 'send_message', 'send_message_draft', 'reply_in_inbox',
  'send_email', 'send_bridged_message', 'react_to_message', 'edit_profile', 'set_linked_accounts', 'start_payment', 'submit_payment_transaction',
]);

export function toolHints(name: string, readOnly: boolean): ToolHints {
  return { readOnlyHint: readOnly, destructiveHint: !readOnly && destructiveTools.has(name), openWorldHint: openWorldTools.has(name) };
}
