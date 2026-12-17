# ChatGPT plugin directory: submission kit

Ready-to-copy answers for the first submission of the Open Media plugin to the ChatGPT plugin directory. Field rules were checked against OpenAI's docs on 2026-12-17 (sources at the end). Never put passwords, tokens or reviewer credentials in this file, the repository or the ZIP.

## Before you submit

1. **Merge PR #51 (the Claude directory edition), then this change, and deploy the Worker** (`npm run deploy`). ChatGPT connects to `https://api.openmedia.site/account/chatgpt/mcp`, which answers 404 until this change is deployed. The deploy also brings the new tool hints and `iss` on OAuth error redirects.
2. **Domain verification.** In the dashboard, open the plugin's **Verify Domain** step and copy the token. Set it as the Worker variable `OPENAI_APPS_CHALLENGE_TOKEN` (`npx wrangler secret put OPENAI_APPS_CHALLENGE_TOKEN` in `services/mail-sync`; the token is public, so a plain `vars` entry also works). Then check that `https://api.openmedia.site/.well-known/openai-apps-challenge` returns the token as plain text, and click Verify.
3. **Reviewer account.** OpenAI needs "a fully featured demo account that includes sample data", which signs in without MFA, email or SMS codes, or magic links. Open Media's sign-in page has **Use a password instead**, so create a dedicated account that:
   - has a password and **no** passkey or authenticator-app second step;
   - has a profile (name and handle), a few posts, a couple of Open Media conversations with unread messages, a saved feed lens, and a followed web feed;
   - has no real person's data and no connected mailbox or chat app.

   Enter its email and password only in the dashboard's **Review details** form. The login page is reached through Connect (`https://api.openmedia.site/authorize`, which forwards to `https://openmedia.site/signin`).
4. **Demo video.** Record a short walkthrough in ChatGPT with the reviewer account (connect, the five positive test cases) and host it at a link reviewers can open. Paste it as the demo recording URL in the dashboard.
5. **Build the ZIP:** `npm run chatgpt-plugin:build`. It prints the path, `dist/open-media-chatgpt-plugin-<version>.zip`.

## ChatGPT plugin directory

Portal: <https://platform.openai.com/plugins> → **Upload new or existing plugin**, in the verified organization (owner role or "Apps Management Write").

| Step | What to enter |
| --- | --- |
| Package | `dist/open-media-chatgpt-plugin-<version>.zip`: `plugin.json`, `mcp.json`, `skills/` (10 skills) and `assets/` at the root, plus `LICENSE` and `NOTICE`. |
| Listing | Read from `plugin.json` → `extensions.com.openai.interface`: name "Open Media", subtitle "Your open social feed & inbox", the description, 3 starter prompts, icons (`assets/icon.png` 512 px, `assets/logo.png` 256 px), brand colours `#111111` / `#F6F6F2`, and the website (`https://openmedia.site/`), support (`https://api.openmedia.site/contact`), privacy (`https://api.openmedia.site/privacy`) and terms (`https://api.openmedia.site/terms`) URLs. All four answered 200 on 2026-12-17. |
| Category | **Communication**. Open Media is a social feed and inbox. (Allowed: Productivity, Creativity, Developer Tools, Business & Operations, Data & Analytics, Communication, Education & Research, Security, Finance, Healthcare, Travel, Entertainment, Other.) |
| MCP server | One server: `https://api.openmedia.site/account/chatgpt/mcp`, OAuth, client mode **CIMD** (read from `mcp.json`), scope `account`. The authorization server advertises S256 PKCE, CIMD, DCR and `authorization_response_iss_parameter_supported`, and returns `iss` on success and error redirects, so ChatGPT uses `https://chatgpt.com/connector_platform_oauth_redirect`. ChatGPT's client document lists that redirect, so nothing needs allowlisting. |
| Tool scan | 145 tools: the account server minus the hand-offs in `src/domain/agentEditions.ts` (`chatgptHandOffs`). Every tool has a title and sets `readOnlyHint`, `destructiveHint` and `openWorldHint` (rules in `src/domain/agentToolHints.ts`). If the form asks for a justification per hint, use the rule in that file's header. |
| Test cases | 5 positive and 3 negative, read from `plugin.json` → `review.test_cases`. |
| Commerce | **No.** The ChatGPT edition doesn't offer, start or set up payments, payouts, tips or paid posts, and moves no money or crypto. People can publish classified listings for things they sell, but buying and paying happen in the Open Media app. |
| Countries | No restriction (`[]`). |
| Release notes | Read from `plugin.json` → `publication.release_notes`. |
| Attestations | Answered by you under **Submit for review**. |

## What the ChatGPT edition leaves out, and why

| Left out | Why (OpenAI guideline) | Where the person does it |
| --- | --- | --- |
| `connect_mailbox`, chat-app sign-in (`start_`/`continue_`/`cancel_chat_network_sign_in`) | No collecting passwords or one-time codes | `open_in_app` → `email`, `chat-networks` |
| `send_bridged_message` | No pass-through for unofficial connectors | `open_in_app` → `chat-networks` |
| `request_sign_in_code`, `sign_in_with_code`, `refresh_sign_in` | No one-time codes in chat; OAuth signs the person in | Sign in with Open Media |
| `get_payment_options`, `start_payment`, `submit_payment_transaction`, `start_payout_setup`, `refresh_payout_setup` | No money or crypto transfers | `open_in_app` → `payments` |
| `set_tips`, `publish_paid_post` | No selling digital goods | `open_in_app` → `tips`, `payments` |

## Review risks to watch

- **Bridged chats in the inbox.** `list_inbox` and `reply_in_inbox` include chats the person bridged from WhatsApp, Signal and others, if they connected any in the app. Guideline 3.5 refuses plugins that "primarily function as unofficial connectors". Open Media's inbox is its own product, and the reviewer account has no bridged chats, but a reviewer may ask. If they do, the next step is to leave bridged conversations out of the ChatGPT edition's inbox tools.
- **Listings.** Listings are public posts with a price. No checkout happens in ChatGPT, which is why the Commerce answer is No. If a reviewer reads listings as commerce, explain that ChatGPT never takes or starts a payment.
- **Hints.** Most writes others can see are `destructiveHint: true`, so ChatGPT asks before running them. That's intended.
- **Annotation justifications.** OpenAI's docs disagree on whether each hint needs a written justification. Be ready to paste the rule from `src/domain/agentToolHints.ts`.

## Sources

- <https://developers.openai.com/plugins/deploy/submission>
- <https://developers.openai.com/plugins/plugin-guidelines>
- <https://developers.openai.com/plugins/build/auth>
- <https://developers.openai.com/plugins/deploy/submission-errors>
- ChatGPT's client ID metadata document: <https://chatgpt.com/oauth/client.json>
