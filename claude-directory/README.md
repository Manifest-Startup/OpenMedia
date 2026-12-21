# Open Media for Claude

Open Media is one open app for your social world: one feed and search across Open Media, Farcaster, Lens, Hive and DeSo, your inbox, your own feed algorithm, web feeds, events and your account. This plugin lets Claude do those things for you, and asks before any change others can see.

This is the Claude directory's copy of the [Open Media plugin](https://github.com/Manifest-Startup/open-media/tree/main/agent-plugin), version 2.2.7.

## Sign in

When you first use it, Claude connects to Open Media and asks you to **Sign in with Open Media**: a browser page asks for your email, Open Media emails you a code, and you approve what Claude may do. Claude never sees your password or the code.

## What's inside

- **2 MCP servers:**
  - `open-media-account` (`https://api.openmedia.site/account/directory/mcp`): your account, over OAuth
  - `open-media-docs` (`https://api.openmedia.site/docs/mcp`): Open Media's documentation, no sign-in
- Skills and slash commands for the feed, Open Media messages, posting, people, events, jobs, payments, selling, translation and settings.

## Done in the Open Media app

Some steps need your own hand, so Claude gives you a link to the exact place in the app (Settings → Payments) and checks afterwards:

- paying in USDC from your own wallet. Card payments go through Stripe checkout, which you open yourself.

Connecting a network to post to goes through that network's own approval: X, Threads, LinkedIn, Instagram and Facebook ask you to approve Open Media on their own sign-in page (OAuth), and Farcaster, Lens, Hive and DeSo use a key you approve in that network, which stays on your device. For Bluesky you create an app password for Open Media in Bluesky (Settings → Privacy and security → App passwords) and enter it in the Open Media app on your device, which sends it straight to Bluesky and keeps only the session Bluesky returns, on your device. The app password isn't kept and never reaches Open Media's server.

## Not in this copy

This copy of the plugin doesn't connect email or other chat apps (WhatsApp, Signal, Telegram and the like), and never asks for another service's password. It doesn't read or act through a personal account on another platform. Your Open Media messages, feed, posting, people, events, jobs, payments, selling, translation and settings are all here.

## Data and other services

The plugin reads and changes your Open Media account (profile, feed, messages, posts and settings) through the Open Media MCP servers above, only after you sign in, and asks before any change others can see. Your content is kept in your Open Media account until you delete it.

One skill can use a service other than Open Media, and only when you ask for it:

- **Reactive Resume** (`rxresu.me`, or your own copy): to make a designed PDF of your resume, the `open-media-work` skill can send your public resume (JSON Resume format) to Reactive Resume through your own Reactive Resume connection. Open Media never stores your Reactive Resume key.

**Other AI models.** Some tools return text another AI model wrote, not Claude: Open Media's AI chat, search summaries and translations. By default that model is Meta's Llama 3.3 70B, run by Cloudflare (Workers AI); translations can also use Meta's M2M-100, run by Cloudflare. If you add your own key in Settings → Open Media AI, your chosen provider (OpenAI, Anthropic, Google, OpenRouter, Groq, Mistral, DeepSeek or xAI) writes the chat and summaries instead.

Weather alert feeds (National Weather Service, Met Office) are web feed addresses that Open Media follows for you; nothing about you is sent to them.

## License

Apache License 2.0 ([LICENSE](LICENSE), [NOTICE](NOTICE)). The Open Media app and server it connects to are AGPL-3.0-only; using its MCP servers from this plugin is unaffected by that.
