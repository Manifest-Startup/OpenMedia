# ChatGPT compliance report

| | |
|---|---|
| **Connection** | ChatGPT (OpenAI) as an agent host: people connect ChatGPT to their Open Media account through the ChatGPT plugin directory, and ChatGPT calls Open Media's tools as that person |
| **How it connects** | Remote MCP server `https://api.openmedia.site/account/chatgpt/mcp` (streamable HTTP), the ChatGPT edition of the account server. OAuth 2.1 with S256 PKCE; ChatGPT registers by client ID metadata document (CIMD), DCR also works; scope `account`; redirect `https://chatgpt.com/connector_platform_oauth_redirect` |
| **Developer app** | Plugin "Open Media" in the Manifest Startup organization at <https://platform.openai.com/plugins>, managed by the organization owner. Package built by `npm run chatgpt-plugin:build` |
| **Secrets** | None held for OpenAI. `OPENAI_APPS_CHALLENGE_TOKEN` (domain-verification token, public by design) is a Worker variable in `services/mail-sync`. OAuth grants are stored by `@cloudflare/workers-oauth-provider` in the `OAUTH_KV` namespace |
| **Status** | Built, off (endpoint not deployed; plugin is a draft, not submitted) |
| **Last reviewed** | 2026-12-21 by Claude Code for Mihir Kavishwar |
| **Next review** | 2027-06-18, or sooner when OpenAI changes its plugin guidelines, submission rules or auth requirements, or the edition's tools change |
| **Related ADRs** | 0027, 0043 (and its directory-edition addendum), 0048 |

## Summary

The ChatGPT edition is the account server minus every tool OpenAI's guidelines don't allow: no third-party passwords or one-time codes (so no email or mailbox tools, since every mailbox connects with an app password today), no payments, payouts, tips or paid posts, and no chat bridges or combined inbox at all. Payments are handed to the person in the Open Media app with `open_in_app`; email and other chat apps are simply not offered. Every tool carries a title and all three hints. Open items are the owner's: deploy, domain verification, a reviewer account, a demo video, and confirming the privacy policy covers agent access.

## What Open Media accesses and keeps

| Data | Why | Where it lives | How long | How it is deleted |
|---|---|---|---|---|
| OAuth grant: Open Media user id, email, the person's Open Media session tokens, scope `account` | Act as the person when ChatGPT calls a tool | `OAUTH_KV` (workers-oauth-provider), props stored encrypted with the token | Until the person disconnects, or the Open Media session ends (refresh then fails and the host must reconnect; `services/mail-sync/src/accountOAuth.ts:248-261`) | Settings → Apps signed in with Open Media, `DELETE /v1/me/apps/{grantId}` or `revoke_app` (`services/mail-sync/src/agentApi.ts:529-533`) |
| ChatGPT's client metadata (client id URL, name, redirect URI) | Recognise the client and show its name on the consent page and in signed-in apps | `OAUTH_KV` | While a grant exists | Removed with the grant |
| Tool inputs and results | Answer the person's request | Not stored by the connection; tools read and write the person's own Open Media data under their permissions | n/a | n/a |

OpenAI receives the tool results ChatGPT asks for during the person's conversation. That is governed by OpenAI's own terms with the person.

## Requirements matrix

| ID | Requirement | Source (retrieved date) | How Open Media complies | Evidence | Status |
|---|---|---|---|---|---|
| CGPT-01 | OAuth with PKCE; CIMD or DCR client registration | OpenAI auth docs (2026-12-17) | Authorization server advertises S256, CIMD and DCR; `mcp.json` sets client mode `cimd` | `services/mail-sync/src/accountOAuth.ts`; `agentEditions.test.ts` "the ChatGPT path reaches the ChatGPT edition as the person, and asks for the account" | Complies |
| CGPT-02 | `iss` on authorization responses (RFC 9207) for the stable redirect URI | OpenAI auth docs (2026-12-17) | `iss` on success and error redirects; `authorization_response_iss_parameter_supported` | `services/mail-sync/src/events/oauthErrors.ts:7-14`; `openaiChallenge.test.ts` "authorization errors carry iss" | Complies |
| CGPT-03 | Domain verification at `/.well-known/openai-apps-challenge` | OpenAI submission docs (2026-12-17) | Token served as plain text, 404 until set | `services/mail-sync/src/openaiChallenge.ts`; `openaiChallenge.test.ts` | Partial: token not set yet (GAP-CGPT-1) |
| CGPT-04 | No collecting passwords, one-time codes or other credentials in chat | Plugin guidelines (2026-12-17) | Every mailbox, email and chat-app sign-in tool and the email-code sign-in are not registered, with no hand-off to a password page | `src/domain/agentEditions.ts` `directoryHandOffs`, `chatgptHandOffs`; `agentEditions.test.ts` "takes no third-party password" | Complies |
| CGPT-05 | Commerce only for physical goods; no money or crypto transfers, no digital goods | Plugin guidelines (2026-12-17) | Payment, payout, tip and paid-post tools are left out; listings are posts, paid for only in the app | `src/domain/agentEditions.ts:40` `chatgptHandOffs`; `agentEditions.test.ts` "the ChatGPT edition is the directory edition minus…" | Complies |
| CGPT-06 | Not primarily an unofficial connector; no pass-through for unofficial integrations | Plugin guidelines 3.5 (2026-12-17) | Every chat-bridge tool and the combined inbox (`list_inbox`, `reply_in_inbox` …) are left out | `src/domain/agentEditions.ts`; `agentEditions.test.ts` "reduced editions offer no email, chat-bridge or combined-inbox tool" | Complies |
| CGPT-07 | Accurate tool titles and `readOnlyHint`, `destructiveHint`, `openWorldHint` on every tool | Plugin guidelines, submission docs (2026-12-17) | Hints are data, every write classified in exactly one list | `src/domain/agentToolHints.ts:2-13`; `agentEditions.test.ts` "every tool on every edition has a title and all three hints" | Complies |
| CGPT-08 | Writes ask the person first | Plugin guidelines (2026-12-17) | Destructive and outward writes are `destructiveHint: true`; skills tell agents to confirm text before sending | `src/domain/agentToolHints.ts`; `src/domain/agentSkills.ts` | Complies |
| CGPT-09 | Listing: valid category, URLs, icons, 5 positive and 3 negative test cases; no credentials in the package | Submission docs (2026-12-17) | Checked by the package build and its test | `scripts/build-chatgpt-plugin.ts`; `agentEditions.test.ts` "the ChatGPT package meets OpenAI's listing rules…" | Complies |
| CGPT-10 | Skills teach only tools the edition has | Submission docs (package scan, 2026-12-17) | The build rewrites skill text for left-out tools | `scripts/build-chatgpt-plugin.ts`; same test as CGPT-09 | Complies |
| CGPT-11 | Reviewer demo account with sample data, no MFA, email codes or magic links | Submission docs (2026-12-17) | Password sign-in exists ("Use a password instead") | `docs/CHATGPT_PLUGIN_SUBMISSION.md` step 3 | Gap (GAP-CGPT-2) |
| CGPT-12 | Demo recording | Submission docs (2026-12-17) | Not recorded yet | | Gap (GAP-CGPT-3) |
| CGPT-13 | Privacy policy covers the data the plugin uses, purposes, retention and controls | Plugin guidelines (2026-12-17) | `https://api.openmedia.site/privacy` answers 200; not yet checked for agent-access wording | | Unclear (GAP-CGPT-4) |
| CGPT-14 | The person can disconnect | Plugin guidelines (2026-12-17) | Signed-in apps list and `revoke_app` | `services/mail-sync/src/agentApi.ts:529-533`, `:2930` | Complies |

## Gaps and remediation

| ID | Gap | Fix | Owner | Due | Done |
|---|---|---|---|---|---|
| GAP-CGPT-0 | Endpoint not deployed | Merge #51 and #53 (needs a second approver), then deploy the Worker | Mihir | Before submission | |
| GAP-CGPT-1 | Domain token not set | Copy the token from the dashboard's Verify Domain step, `wrangler secret put OPENAI_APPS_CHALLENGE_TOKEN`, click Verify | Mihir | Before submission | |
| GAP-CGPT-2 | No reviewer account | Create a password account without a second factor, with sample posts, conversations, a feed lens and a web feed; enter credentials only in the dashboard | Mihir | Before submission | |
| GAP-CGPT-3 | No demo video | Record connect plus the five positive test cases with the reviewer account | Mihir | Before submission | |
| GAP-CGPT-4 | Privacy policy not checked for agent access | Confirm it names connected AI apps, what they can read and change, and how to disconnect; update it if not | Mihir | Before submission | |

## Answers to common questions

- **What data does ChatGPT get?** Only what the person's request needs, through tools that act as the signed-in person under their own permissions (CGPT-01, CGPT-08). Open Media stores only the OAuth grant (see the data table).
- **Does it take passwords or codes?** No. Those steps open in the Open Media app (CGPT-04).
- **Does it move money or sell anything?** No. Payments, payouts, tips and paid posts happen only in the app (CGPT-05).
- **Does it send through WhatsApp, Signal or other bridged chats?** No. The ChatGPT edition has no chat-bridge tools (CGPT-06).
- **How does a person disconnect?** Settings → Apps signed in with Open Media, or ask the agent to use `revoke_app` (CGPT-14).

## Sources

- <https://developers.openai.com/plugins/deploy/submission> (2026-12-17)
- <https://developers.openai.com/plugins/plugin-guidelines> (2026-12-17)
- <https://developers.openai.com/plugins/build/auth> (2026-12-17)
- <https://developers.openai.com/plugins/deploy/submission-errors> (2026-12-17)
- <https://chatgpt.com/oauth/client.json> (ChatGPT's client ID metadata document, 2026-12-17)

## Change log

| Date | Change |
|---|---|
| 2026-12-18 | First report, for plugin 2.2.6: ChatGPT edition, bridged-chat replies handed off in reduced editions. |
| 2026-12-21 | Plugin 2.2.7: reduced editions drop every email, mailbox, chat-bridge and combined-inbox tool (no hand-off to a password page), after the Claude directory's review (ADR 0043 addendum 2026-12-21). |
