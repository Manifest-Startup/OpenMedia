/**
 * Writes claude-directory/: the copy of the agent plugin that the Claude directory lists.
 *
 * It is agent-plugin/ with the account server's directory edition (src/domain/agentEditions.ts):
 * the same skills and commands, connected to `/account/directory/mcp`, with the lines that taught
 * the left-out tools pointing the person to the matching place in the app instead. Every edit must
 * match exactly once, so a skill change that moves the text fails here instead of shipping stale.
 * Run with `npm run claude-directory:build` (`-- --check` to fail on drift); agent-plugin:sync runs it too.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { directoryHandOffs } from '../src/domain/agentEditions';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const plugin = join(root, 'agent-plugin');
const out = join(root, 'claude-directory');
const api = 'https://api.openmedia.site';
export const directoryServers = {
  'open-media-account': { type: 'http', url: `${api}/account/directory/mcp` },
  'open-media-docs': { type: 'http', url: `${api}/docs/mcp` },
} as const;

const edits: Record<string, Array<[from: string, to: string]>> = {
  'skills/open-media/SKILL.md': [
    [
      'Prefer MCP. Public tools need no account:',
      'Prefer MCP. This copy of the plugin connects two servers:',
    ],
    [
      '- MCP (public, no key): `https://api.openmedia.site/open/mcp` - get_feed, list_feed_lenses, draft_feed_lens, preview_feed_lens, search, get_post, get_profile, get_resume, get_person_timeline, find_upcoming_events, get_listing_checks, get_transparency, list_networks, find_setting, about_open_media, and sign-in: request_sign_in_code, sign_in_with_code, refresh_sign_in.\n- MCP (the person\'s account): `https://api.openmedia.site/account/mcp`, signed in with OAuth ("Sign in with Open Media"); or `https://api.openmedia.site/me/mcp` with `Authorization: Bearer <token>` for scripts.',
      '- MCP (the person\'s account): `open-media-account`, signed in with OAuth ("Sign in with Open Media"). It has the public tools too (get_feed, search, get_post, get_profile, find_upcoming_events and the rest).',
    ],
    [
      'If the host connected the `open-media-account` server (`https://api.openmedia.site/account/mcp`), the person signed in with "Sign in with Open Media" (OAuth) and you can use the account tools directly. Otherwise:\n\n1. Ask for their email, then call request_sign_in_code (or `POST https://api.openmedia.site/v1/auth/email-code`). Open Media emails them a code from security@openmedia.site.\n2. Ask them for the code and call sign_in_with_code (or `POST https://api.openmedia.site/v1/auth/verify`). Keep the returned access_token and refresh_token private.\n3. New account?',
      'The host signs the person in with "Sign in with Open Media" (OAuth) when it first connects `open-media-account`: Open Media\'s own page asks for their email and a code it emails them. Never ask for that code, a password or a token in the chat.\n\n1. New account?',
    ],
    ['\n4. Renew with refresh_sign_in before expires_in runs out. In a terminal, `open-media login` does all of this, and `open-media token` prints the token for OPEN_MEDIA_TOKEN.', ''],
  ],
  'skills/open-media-payments/SKILL.md': [
    ['then hand them a Stripe checkout link or a USDC transfer for their own wallet.', 'then hand them a Stripe checkout link.'],
    ["USDC goes from the person's own wallet straight to the seller's wallet on Base.", 'Paying in USDC happens in the Open Media app: hand it over with `open_in_app` (`payments`).'],
    ['Today the server runs in test mode (Stripe test cards and Base Sepolia)', 'Today the server runs in test mode (Stripe test cards)'],
    ['Call `get_payment_options` on `https://api.openmedia.site/me/mcp` with', 'Call `get_payment_options` with'],
    ['USDC: give them the transfer for their own wallet, then pass the transaction hash to `submit_payment_transaction`.', 'To pay in USDC instead, hand it over with `open_in_app` (`payments`).'],
  ],
  'skills/open-media-inbox/SKILL.md': [
    ['with `send_message`, `send_email` or `send_bridged_message` on the channel they last used', 'with `send_message` or `send_email` on the channel they last used (a reply in a chat app such as WhatsApp is sent from the Open Media app: hand it over with `open_in_app` (`chat-networks`))'],
    [
      '`connect_mailbox` (an app password, never the main one), or Gmail and Outlook sign-in handed over with `open_in_app` (`email`)',
      'connecting a mailbox, and Gmail and Outlook sign-in, are handed over with `open_in_app` (`email`): the person enters any password in the app, never in the chat',
    ],
    [
      'chat apps through `list_chat_networks`, `chat_network_sign_in_options`, `start_chat_network_sign_in`, `continue_chat_network_sign_in`, `cancel_chat_network_sign_in` and `disconnect_chat_network`.',
      'chat apps through `list_chat_networks`, `chat_network_sign_in_options` and `disconnect_chat_network`; connecting one is handed over with `open_in_app` (`chat-networks`).',
    ],
  ],
  'skills/open-media-translate/SKILL.md': [
    [', or `POST https://api.openmedia.site/v1/translate` with `"private": true` and `Authorization: Bearer …`.', '.'],
  ],
  'commands/connect.md': [
    [
      'For email, ask for the mailbox settings and an app password (never my main password), then `connect_mailbox`. For a chat app, warn me first that the network does not approve bridges, then `chat_network_sign_in_options` and `start_chat_network_sign_in`, showing me each step (such as a QR code). For Gmail or Outlook sign-in, or',
      'For email (any mailbox, Gmail or Outlook), hand me the link from `open_in_app` (`email`); never ask for a password in the chat. For a chat app, warn me first that the network does not approve bridges, then hand me the link from `open_in_app` (`chat-networks`). For',
    ],
  ],
};

/** Applied to every file after its own edits: the directory copy reaches every tool through one OAuth server. */
const everywhere: Array<[RegExp, string]> = [
  [/`https:\/\/api\.openmedia\.site\/(me|open)\/mcp`( with (the person's|their) (own )?token)?/g, '`open-media-account`'],
  [/ with the person's token/g, ''],
  [/\(with the person’s own token\)/g, '(once they sign in)'],
  [/\(needs their token\)/g, '(needs them signed in)'],
  [/With the person's token:/g, 'Once they are signed in:'],
];

function applyEdits(path: string, text: string): string {
  let result = text;
  for (const [from, to] of edits[path] ?? []) {
    const count = result.split(from).length - 1;
    if (count !== 1) throw new Error(`claude-directory: expected one match in ${path}, found ${count}: ${from.slice(0, 80)}`);
    result = result.replace(from, to);
  }
  for (const [pattern, to] of everywhere) result = result.replace(pattern, to);
  return result;
}

function section(markdown: string, heading: string): string {
  const start = markdown.indexOf(`## ${heading}\n`);
  if (start < 0) throw new Error(`agent-plugin/README.md has no "## ${heading}" section`);
  const end = markdown.indexOf('\n## ', start + 3);
  return markdown.slice(start, end < 0 ? undefined : end).trim();
}

const settingWords: Record<string, string> = { email: 'Settings → Email', 'chat-networks': 'Settings → Chat networks', payments: 'Settings → Payments' };

function readme(manifest: { version: string }): string {
  const source = readFileSync(join(plugin, 'README.md'), 'utf8');
  const inApp = [...new Set(Object.values(directoryHandOffs).flatMap((handOff) => (handOff.setting ? [handOff.setting] : [])))];
  return `# Open Media for Claude

Open Media is one open app for your social world: one feed and search across Open Media, Farcaster, Lens, Hive and DeSo, your inbox, your own feed algorithm, web feeds, events and your account. This plugin lets Claude do those things for you, and asks before any change others can see.

This is the Claude directory's copy of the [Open Media plugin](https://github.com/Manifest-Startup/open-media/tree/main/agent-plugin), version ${manifest.version}.

## Sign in

When you first use it, Claude connects to Open Media and asks you to **Sign in with Open Media**: a browser page asks for your email, Open Media emails you a code, and you approve what Claude may do. Claude never sees your password or the code.

## What's inside

- **2 MCP servers:**
  - \`open-media-account\` (\`${directoryServers['open-media-account'].url}\`): your account, over OAuth
  - \`open-media-docs\` (\`${directoryServers['open-media-docs'].url}\`): Open Media's documentation, no sign-in
- Skills and slash commands for the feed, inbox, posting, people, events, jobs, payments, selling, translation and settings.

## Done in the Open Media app

Some steps need your own hand, so Claude gives you a link to the exact place in the app (${inApp.map((setting) => settingWords[setting] ?? setting).join(', ')}) and checks afterwards:

- connecting a mailbox or a chat app (any password or code goes into the app, never into the chat);
- replying in a chat app such as WhatsApp or Signal;
- paying in USDC from your own wallet. Card payments go through Stripe checkout, which you open yourself.

${section(source, 'Data and other services')}

## License

Apache License 2.0 ([LICENSE](LICENSE), [NOTICE](NOTICE)). The Open Media app and server it connects to are AGPL-3.0-only; using its MCP servers from this plugin is unaffected by that.
`;
}

/** Every file of the directory copy, by path inside claude-directory/. */
export function claudeDirectoryFiles(): Map<string, Buffer | string> {
  const files = new Map<string, Buffer | string>();
  const manifest = JSON.parse(readFileSync(join(plugin, '.claude-plugin', 'plugin.json'), 'utf8')) as { version: string };
  files.set('.claude-plugin/plugin.json', `${JSON.stringify(manifest, null, 2)}\n`);
  files.set('.claude-plugin/icon.png', readFileSync(join(plugin, '.claude-plugin', 'icon.png')));
  files.set('.mcp.json', `${JSON.stringify({ mcpServers: directoryServers }, null, 2)}\n`);
  files.set('README.md', readme(manifest));
  for (const name of ['LICENSE', 'NOTICE']) files.set(name, readFileSync(join(plugin, name)));
  for (const folder of ['skills', 'commands']) {
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.md')) {
          const path = relative(plugin, full).split('\\').join('/');
          files.set(path, applyEdits(path, readFileSync(full, 'utf8')));
        }
      }
    };
    walk(join(plugin, folder));
  }
  for (const path of Object.keys(edits)) if (!files.has(path)) throw new Error(`claude-directory: ${path} no longer exists in agent-plugin/`);
  return files;
}

function existing(dir: string, base = dir, found = new Set<string>()): Set<string> {
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) existing(full, base, found);
    else found.add(relative(base, full).split('\\').join('/'));
  }
  return found;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  const files = claudeDirectoryFiles();
  const stale: string[] = [];
  for (const path of existing(out)) {
    if (!files.has(path)) {
      stale.push(path);
      if (!check) rmSync(join(out, path));
    }
  }
  for (const [path, content] of files) {
    const target = join(out, path);
    const current = existsSync(target) ? readFileSync(target) : undefined;
    if (current && Buffer.compare(current, Buffer.from(content)) === 0) continue;
    stale.push(path);
    if (!check) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    }
  }
  if (check && stale.length) {
    console.error(`claude-directory/ is out of date (${stale.join(', ')}). Run npm run claude-directory:build.`);
    process.exit(1);
  }
  console.log(check ? 'claude-directory/ is up to date' : `wrote claude-directory/ (${stale.length} changed)`);
}
