# Open Media for Claude

Open Media is one open app for your social world: one feed and search across Open Media, Farcaster, Lens, Hive and DeSo, your inbox, your own feed algorithm, web feeds, events and your account. This plugin lets Claude do those things for you, and asks before any change others can see.

This is the Claude directory's copy of the [Open Media plugin](https://github.com/Manifest-Startup/open-media/tree/main/agent-plugin), version 2.2.4.

## Sign in

When you first use it, Claude connects to Open Media and asks you to **Sign in with Open Media**: a browser page asks for your email, Open Media emails you a code, and you approve what Claude may do. Claude never sees your password or the code.

## What's inside

- **2 MCP servers:**
  - `open-media-account` (`https://api.openmedia.site/account/directory/mcp`): your account, over OAuth
  - `open-media-docs` (`https://api.openmedia.site/docs/mcp`): Open Media's documentation, no sign-in
- Skills and slash commands for the feed, inbox, posting, people, events, jobs, payments, selling, translation and settings.

## Done in the Open Media app

Some steps need your own hand, so Claude gives you a link to the exact place in the app (Settings → Email, Settings → Chat networks, Settings → Payments) and checks afterwards:

- connecting a mailbox or a chat app (any password or code goes into the app, never into the chat);
- replying in a chat app such as WhatsApp or Signal;
- paying in USDC from your own wallet. Card payments go through Stripe checkout, which you open yourself.

## Data and other services

The plugin reads and changes your Open Media account (profile, feed, inbox, email, posts and settings) through the three Open Media MCP servers, only after you sign in, and asks before any change others can see. Your content is kept in your Open Media account until you delete it.

One skill can use a service other than Open Media, and only when you ask for it:

- **Reactive Resume** (`rxresu.me`, or your own copy): to make a designed PDF of your resume, the `open-media-work` skill can send your public resume (JSON Resume format) to Reactive Resume through your own Reactive Resume connection. Open Media never stores your Reactive Resume key.

**Other AI models.** Some tools return text another AI model wrote, not Claude: Open Media's AI chat, search summaries and translations. By default that model is Meta's Llama 3.3 70B, run by Cloudflare (Workers AI); translations can also use Meta's M2M-100, run by Cloudflare. If you add your own key in Settings → Open Media AI, your chosen provider (OpenAI, Anthropic, Google, OpenRouter, Groq, Mistral, DeepSeek or xAI) writes the chat and summaries instead.

Weather alert feeds (National Weather Service, Met Office) are web feed addresses that Open Media follows for you; nothing about you is sent to them.

## License

Apache License 2.0 ([LICENSE](LICENSE), [NOTICE](NOTICE)). The Open Media app and server it connects to are AGPL-3.0-only; using its MCP servers from this plugin is unaffected by that.
