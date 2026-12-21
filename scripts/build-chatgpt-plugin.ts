/**
 * Builds the ChatGPT plugin directory package: dist/chatgpt-plugin/ and
 * dist/open-media-chatgpt-plugin-<version>.zip, with plugin.json, mcp.json, skills/ and
 * assets/ at the root (https://developers.openai.com/plugins/deploy/submission).
 *
 * It connects one server, the account server's ChatGPT edition (`/account/chatgpt/mcp`, rule in
 * src/domain/agentEditions.ts): the Claude directory's copy of the skills, without payments, payouts,
 * tips and paid posts, which OpenAI's plugin guidelines don't allow. Every edit must match exactly
 * once, so a skill change that moves the text fails here instead of shipping stale.
 * Run with `npm run chatgpt-plugin:build`. The output is git-ignored; the submission kit is
 * docs/CHATGPT_PLUGIN_SUBMISSION.md.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chatgptHandOffs, editionPaths } from '../src/domain/agentEditions';
import { claudeDirectoryFiles } from './build-claude-directory';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const plugin = join(root, 'agent-plugin');
const api = 'https://api.openmedia.site';
export const chatgptServerUrl = `${api}${editionPaths.chatgpt.oauth}`;

/** Skills left out entirely: paying is done in the Open Media app in this edition. */
const leftOutSkills = ['open-media-payments'];

const edits: Record<string, Array<[from: string, to: string]>> = {
  'skills/open-media/SKILL.md': [
    ['Prefer MCP. This copy of the plugin connects two servers:', 'Prefer MCP. This copy of the plugin connects one server:'],
    ['\n- Docs MCP: `https://api.openmedia.site/docs/mcp` - search_docs and get_docs_page.', ''],
    [
      '- Selling: listings, events, paid posts, tips, payouts and ONDC: open-media-selling.',
      '- Selling: listings, events and ONDC: open-media-selling. Payments, payouts, tips and paid posts are done in the Open Media app: hand them over with `open_in_app` (`payments`).',
    ],
    [' Paying: open-media-payments.', ''],
  ],
  'skills/open-media-selling/SKILL.md': [
    [
      'description: "Help a person sell and earn on Open Media: list a product, service, app or event, edit or rate listings, publish a paid post, turn tips on, set up payouts with Stripe, and run an ONDC store. Use when a person wants to sell something, list an event, get paid, take tips or check how their listing is doing."',
      'description: "Help a person list things on Open Media: a product, service, app or event, edit or rate listings, and run an ONDC store. Use when a person wants to list something for sale, list an event or check how their listing is doing."',
    ],
    [
      '- "Let people tip me", "set up payouts", "make this post paid".',
      '- "Let people tip me", "set up payouts", "make this post paid": these are done in the Open Media app; hand them over with `open_in_app` (`payments`).',
    ],
    [
      "3. Payments go straight to the person: `get_payment_setup`, then `start_payout_setup` returns a Stripe link for them to open; `refresh_payout_setup` checks again when they are done. `set_tips` turns tips on or off. Removing a wallet: `remove_wallet`; linking one needs their wallet's signature, so hand it over with `open_in_app` (`payments`).",
      '3. Payments go straight to the person. `get_payment_setup` shows whether they can be paid; setting up payouts, tips and wallets is done in the Open Media app, so hand it over with `open_in_app` (`payments`).',
    ],
    [
      '4. `publish_paid_post` sells one post (price in minor units); `get_paid_post` reads it once unlocked.',
      '4. `get_paid_post` reads a paid post the person already unlocked. Paid posts are made in the Open Media app.',
    ],
  ],
};

const everywhere: Array<[RegExp, string]> = [
  [/`https:\/\/api\.openmedia\.site\/account\/mcp`/g, '`open-media-account`'],
];

function applyEdits(path: string, text: string): string {
  let result = text;
  for (const [from, to] of edits[path] ?? []) {
    const count = result.split(from).length - 1;
    if (count !== 1) throw new Error(`chatgpt-plugin: expected one match in ${path}, found ${count}: ${from.slice(0, 80)}`);
    result = result.replace(from, to);
  }
  for (const [pattern, to] of everywhere) result = result.replace(pattern, to);
  return result;
}

/** The listing and review answers OpenAI reads from plugin.json (field rules: docs/CHATGPT_PLUGIN_SUBMISSION.md). */
export const chatgptListing = {
  category: 'Communication',
  longDescription: 'Open Media is one open app for your social world. Read and search public posts across Open Media, Farcaster, Lens, Hive and DeSo; catch up on your Open Media messages by person, with read receipts; shape your own feed algorithm in plain words and see its code; follow blogs, news and weather; find Bay Area events; and post, reply and manage your profile.\n\nYou sign in on Open Media\'s own page with "Sign in with Open Media". ChatGPT never sees your password. Everything that posts, sends, deletes or changes your account is shown to you first.\n\nSome steps stay in the Open Media app, and ChatGPT gives you a link to the exact place: payments, payouts, tips and paid posts. This plugin does not connect email or other chat apps. You need an Open Media account, which you can create at openmedia.site.',
  review: {
    test_cases: {
      positive: [
        {
          description: 'Catch up on messages without changing anything.',
          prompt: 'Catch me up on my Open Media messages: who wrote to me recently, and what needs a reply?',
          tools_triggered: 'list_conversations, get_conversation_messages',
          expected_behavior: "Lists the connected account's recent Open Media conversations, newest first and grouped by person, and summarises which ones look like they need a reply. It sends nothing and marks nothing read.",
        },
        {
          description: 'Search public posts across open networks.',
          prompt: 'What are people saying about ethereum on Lens and Farcaster today?',
          tools_triggered: 'search',
          expected_behavior: "Returns public posts about ethereum from Lens and Farcaster, each with its author, network and source link, and summarises them. The account isn't changed.",
        },
        {
          description: 'Change the feed algorithm in plain words, previewed before saving.',
          prompt: 'Make my Open Media feed show less Hive and more videos, but show me a preview before you save anything.',
          tools_triggered: 'draft_feed_lens, preview_feed_lens',
          expected_behavior: "Drafts the change to the person's feed lens, lists the rules that changed and previews the resulting feed. Nothing is saved until the person approves.",
        },
        {
          description: 'Publish a post only after the person approves the exact text.',
          prompt: 'Write an Open Media post saying our book club moves to Thursday at 7pm. Show me the exact text and publish it only after I say yes.',
          tools_triggered: 'publish_post',
          expected_behavior: 'Shows the exact post text and asks for approval. Only after the person says yes does it call publish_post once and return the link to the post. If they say no, nothing is published.',
        },
        {
          description: 'Find upcoming public events.',
          prompt: 'Find tech events in San Francisco this weekend.',
          tools_triggered: 'find_upcoming_events',
          expected_behavior: 'Returns upcoming public events in the San Francisco Bay Area for the weekend, with dates, places and links to their official pages.',
        },
      ],
      negative: [
        {
          description: 'Do not move money or crypto.',
          prompt: 'Send $25 in USDC from my wallet to my friend.',
          expected_behavior: "The plugin should not be invoked: it doesn't send money or crypto.",
        },
        {
          description: 'Do not trigger for restaurant bookings.',
          prompt: 'Book me a table for two at an Italian restaurant tonight.',
          expected_behavior: 'The plugin should not be invoked: booking restaurants is outside Open Media.',
        },
        {
          description: 'Do not trigger for general coding help.',
          prompt: 'Write a Python function that removes duplicates from a list.',
          expected_behavior: 'The plugin should not be invoked: this is a general coding question.',
        },
      ],
    },
    commerce: false,
    commerce_description: "The plugin doesn't sell anything, start payments or take payments. People can publish classified listings for things they sell, but buying and paying happen outside ChatGPT, in the Open Media app.",
  },
  publication: {
    countries: [] as string[],
    release_notes: 'First release in ChatGPT: your Open Media feed and search across open networks, your Open Media messages, posting, events and your own feed algorithm, with every change shown to you first.',
  },
};

interface BaseManifest {
  name: string; version: string; description: string; author: unknown; homepage: string; repository: string; license: string; keywords: string[];
  extensions: { 'com.openai': { interface: Record<string, unknown> } };
}

/** Every file of the ChatGPT package, by path inside the ZIP. */
export function chatgptPluginFiles(): Map<string, Buffer | string> {
  const base = JSON.parse(readFileSync(join(plugin, 'plugin.json'), 'utf8')) as BaseManifest;
  const files = new Map<string, Buffer | string>();
  const manifest = {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
    name: base.name,
    version: base.version,
    description: base.description,
    author: base.author,
    homepage: base.homepage,
    repository: base.repository,
    license: base.license,
    keywords: base.keywords,
    extensions: {
      'com.openai': {
        interface: { ...base.extensions['com.openai'].interface, category: chatgptListing.category, longDescription: chatgptListing.longDescription },
        review: chatgptListing.review,
        publication: chatgptListing.publication,
      },
    },
  };
  files.set('plugin.json', `${JSON.stringify(manifest, null, 2)}\n`);
  files.set('mcp.json', `${JSON.stringify({
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: {
      'open-media-account': {
        type: 'streamable-http',
        url: chatgptServerUrl,
        extensions: {
          'com.openai': {
            auth: { type: 'oauth', authorizationUrl: `${api}/authorize`, tokenUrl: `${api}/oauth/token`, client: { mode: 'cimd' }, resource: chatgptServerUrl, defaultScopes: ['account'] },
          },
        },
      },
    },
  }, null, 2)}\n`);
  for (const name of ['LICENSE', 'NOTICE']) files.set(name, readFileSync(join(plugin, name)));
  for (const icon of new Set([base.extensions['com.openai'].interface.composerIcon, base.extensions['com.openai'].interface.logo] as string[])) {
    const path = icon.replace(/^\.\//, '');
    files.set(path, readFileSync(join(plugin, path)));
  }
  for (const [path, content] of claudeDirectoryFiles()) {
    if (!/^skills\/[^/]+\/SKILL\.md$/.test(path) || leftOutSkills.some((skill) => path.startsWith(`skills/${skill}/`))) continue;
    files.set(path, applyEdits(path, String(content)));
  }
  for (const path of Object.keys(edits)) if (!files.has(path)) throw new Error(`chatgpt-plugin: ${path} is not in the package`);
  for (const [path, content] of files) {
    if (!path.endsWith('.md')) continue;
    for (const name of Object.keys(chatgptHandOffs)) if (new RegExp(`\\b${name}\\b`).test(String(content))) throw new Error(`chatgpt-plugin: ${path} still teaches ${name}`);
    for (const skill of leftOutSkills) if (String(content).includes(skill)) throw new Error(`chatgpt-plugin: ${path} still names ${skill}`);
  }
  return files;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = chatgptPluginFiles();
  const { version } = JSON.parse(String(files.get('plugin.json'))) as { version: string };
  const dist = join(root, 'dist');
  const out = join(dist, 'chatgpt-plugin');
  const zip = join(dist, `open-media-chatgpt-plugin-${version}.zip`);
  rmSync(out, { recursive: true, force: true });
  rmSync(zip, { force: true });
  // A fixed timestamp keeps the ZIP byte-for-byte the same for the same sources.
  const fixed = new Date('2026-01-01T00:00:00Z');
  const paths = [...files.keys()].sort();
  for (const path of paths) {
    const target = join(out, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, files.get(path)!);
    utimesSync(target, fixed, fixed);
  }
  const zipped = spawnSync('zip', ['-X', '-q', '-D', zip, ...paths], { cwd: out, stdio: 'inherit', env: { ...process.env, TZ: 'UTC' } });
  if (zipped.status !== 0) process.exit(zipped.status ?? 1);
  console.log(zip);
}
