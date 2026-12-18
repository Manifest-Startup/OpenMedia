/** The directory edition of the account server (src/domain/agentEditions.ts): what it leaves out, and that every hand-off has a place in the app. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { chatgptHandOffs, directoryHandOffs, editionHasTool, editionPaths } from '../../../src/domain/agentEditions';
import { additiveTools, destructiveTools, openWorldTools } from '../../../src/domain/agentToolHints';
import { handOffLink } from '../../../src/domain/networkRelay';
import { Account, accountMcp, AgentEnv } from './agentApi.js';
import { chatgptMcpPath, directoryMcpPath, accountMcpRequest, wantsAccount } from './accountOAuth.js';

const origin = 'https://api.openmedia.site';
interface ListedTool { name: string; title?: string; description: string; inputSchema: { properties?: Record<string, { enum?: string[] }> }; annotations?: Record<string, unknown> }

async function tools(edition: 'full' | 'directory' | 'chatgpt'): Promise<ListedTool[]> {
  const server = accountMcp({} as AgentEnv, origin, {} as Account, edition);
  const response = await server.fetch(new Request(`${origin}/me/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }));
  const text = await response.text();
  const payload = text.trimStart().startsWith('{') ? text : text.split('\n').find((line) => line.startsWith('data: '))!.slice(6);
  return (JSON.parse(payload) as { result: { tools: ListedTool[] } }).result.tools;
}

test('the directory edition is the full account server minus the hand-offs', async () => {
  const full = await tools('full');
  const directory = await tools('directory');
  const left = new Set(directory.map((tool) => tool.name));
  for (const name of Object.keys(directoryHandOffs)) {
    assert.ok(full.some((tool) => tool.name === name), `${name} exists in the full edition`);
    assert.ok(!left.has(name), `${name} is left out of the directory edition`);
  }
  assert.deepEqual([...left].sort(), full.map((tool) => tool.name).filter((name) => editionHasTool('directory', name)).sort());
  assert.ok(left.has('open_in_app'), 'the hand-off tool stays');
});

test('the directory edition takes no third-party password and builds no crypto transfer', async () => {
  for (const tool of await tools('directory')) {
    const fields = Object.keys(tool.inputSchema.properties ?? {});
    assert.ok(!fields.some((field) => /^(password|otp|code|txHash)$/i.test(field)), `${tool.name} takes ${fields.join(', ')}`);
  }
  const payment = (await tools('directory')).find((tool) => tool.name === 'start_payment')!;
  assert.deepEqual(payment.inputSchema.properties?.rail?.enum, ['card']);
  assert.ok(!('chain' in (payment.inputSchema.properties ?? {})));
  assert.doesNotMatch(payment.description, /exact transfer/);
});

test('every hand-off names a place open_in_app can open', () => {
  for (const [name, handOff] of Object.entries(directoryHandOffs)) if (handOff.setting) assert.ok(handOffLink('https://openmedia.site', handOff.setting), `${name} hands off to ${handOff.setting}`);
});

test('the directory path reaches the directory edition as the person', () => {
  const grant = { kind: 'account' as const, userId: 'u', email: 'e@example.com', accessToken: 'session', refreshToken: 'r', expiresAt: 0, scopes: ['account'] };
  assert.equal(new URL(accountMcpRequest(new Request(`${origin}${directoryMcpPath}`, { method: 'POST' }), grant).url).pathname, '/me/directory/mcp');
  assert.equal(new URL(accountMcpRequest(new Request(`${origin}/account/mcp`, { method: 'POST' }), grant).url).pathname, '/me/mcp');
});

test('claude-directory/ is built from agent-plugin/ and teaches none of the left-out tools', async () => {
  const { claudeDirectoryFiles, directoryServers } = await import('../../../scripts/build-claude-directory');
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const files = claudeDirectoryFiles();
  for (const [path, content] of files) {
    assert.deepEqual(readFileSync(join(import.meta.dirname, '../../../claude-directory', path)), Buffer.from(content), `${path} is stale: run npm run claude-directory:build`);
    if (!path.endsWith('.md')) continue;
    for (const name of Object.keys(directoryHandOffs)) assert.doesNotMatch(String(content), new RegExp(`\\b${name}\\b`), `${path} mentions ${name}`);
    assert.doesNotMatch(String(content), /\/(me|open)\/mcp|Bearer|seed phrase.*transfer|USDC transfer/, path);
  }
  assert.deepEqual(JSON.parse(String(files.get('.mcp.json'))).mcpServers, directoryServers);
  assert.equal(directoryServers['open-media-account'].url, `${origin}${directoryMcpPath}`);
  assert.ok(![...files.keys()].some((path) => /\.(sh|py|js|mjs|ts)$/.test(path)), 'no scripts');
  assert.ok(![...files].some(([path, content]) => path.endsWith('.md') && /\.(png|jpe?g|svg|gif)\b/.test(String(content))), 'no text file names an image');
});

test('the ChatGPT edition is the directory edition minus starting, offering or setting up payments and selling digital goods', async () => {
  const full = await tools('full');
  const chatgpt = await tools('chatgpt');
  const left = new Set(chatgpt.map((tool) => tool.name));
  for (const name of Object.keys(chatgptHandOffs)) {
    assert.ok(full.some((tool) => tool.name === name), `${name} exists in the full edition`);
    assert.ok(!left.has(name), `${name} is left out of the ChatGPT edition`);
  }
  for (const name of Object.keys(directoryHandOffs)) assert.ok(name in chatgptHandOffs, `${name} is left out of ChatGPT too`);
  assert.deepEqual([...left].sort(), full.map((tool) => tool.name).filter((name) => editionHasTool('chatgpt', name)).sort());
  for (const name of ['open_in_app', 'list_my_payments', 'get_payment', 'publish_listing', 'list_inbox', 'publish_post']) assert.ok(left.has(name), `${name} stays`);
  for (const tool of chatgpt) {
    const fields = Object.keys(tool.inputSchema.properties ?? {});
    assert.ok(!fields.some((field) => /^(password|otp|code|txHash|amountMinor|rail)$/i.test(field)), `${tool.name} takes ${fields.join(', ')}`);
  }
});

test('every hand-off of the ChatGPT edition names a place open_in_app can open', () => {
  for (const [name, handOff] of Object.entries(chatgptHandOffs)) if (handOff.setting) assert.ok(handOffLink('https://openmedia.site', handOff.setting), `${name} hands off to ${handOff.setting}`);
});

test('the ChatGPT path reaches the ChatGPT edition as the person, and asks for the account', () => {
  const grant = { kind: 'account' as const, userId: 'u', email: 'e@example.com', accessToken: 'session', refreshToken: 'r', expiresAt: 0, scopes: ['account'] };
  assert.equal(chatgptMcpPath, '/account/chatgpt/mcp');
  assert.equal(new URL(accountMcpRequest(new Request(`${origin}${chatgptMcpPath}/`, { method: 'POST' }), grant).url).pathname, editionPaths.chatgpt.token);
  assert.ok(wantsAccount({ scope: [], resource: `${origin}${chatgptMcpPath}` }));
  assert.ok(!wantsAccount({ scope: ['events:read'], resource: `${origin}/mcp` }));
});

test('every tool on every edition has a title and all three hints, and every write is classified', async () => {
  const full = await tools('full');
  const names = new Set(full.map((tool) => tool.name));
  for (const tool of full) {
    assert.ok(tool.title, `${tool.name} has a title`);
    for (const hint of ['readOnlyHint', 'destructiveHint', 'openWorldHint']) assert.equal(typeof tool.annotations?.[hint], 'boolean', `${tool.name} sets ${hint}`);
    if (tool.annotations?.readOnlyHint) {
      assert.equal(tool.annotations.destructiveHint, false, `${tool.name} reads only`);
      assert.ok(!destructiveTools.has(tool.name) && !additiveTools.has(tool.name), `${tool.name} reads only, so it is neither destructive nor additive`);
    } else {
      assert.ok(destructiveTools.has(tool.name) !== additiveTools.has(tool.name), `${tool.name} is either destructive or additive, not both or neither`);
    }
  }
  for (const set of [destructiveTools, additiveTools, openWorldTools]) for (const name of set) assert.ok(names.has(name), `${name} is a real tool`);
  const hints = (name: string) => full.find((tool) => tool.name === name)!.annotations!;
  assert.deepEqual(hints('send_email'), { readOnlyHint: false, destructiveHint: true, openWorldHint: true });
  assert.deepEqual(hints('list_inbox'), { readOnlyHint: true, destructiveHint: false, openWorldHint: false });
  assert.deepEqual(hints('search'), { readOnlyHint: true, destructiveHint: false, openWorldHint: true });
  assert.deepEqual(hints('mark_inbox_read'), { readOnlyHint: false, destructiveHint: false, openWorldHint: false });
});

test('the ChatGPT package meets OpenAI\'s listing rules and teaches only tools its edition has', async () => {
  const { chatgptPluginFiles, chatgptServerUrl } = await import('../../../scripts/build-chatgpt-plugin');
  const files = chatgptPluginFiles();
  const manifest = JSON.parse(String(files.get('plugin.json')));
  const openai = manifest.extensions['com.openai'];
  const ui = openai.interface;
  assert.match(manifest.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.ok(manifest.description.length <= 1024);
  assert.ok(manifest.keywords.length <= 25);
  assert.ok(ui.displayName.length <= 30 && ui.shortDescription.length <= 30 && !ui.shortDescription.includes('\n'));
  assert.ok(ui.longDescription.length <= 4000);
  assert.ok(['Productivity', 'Creativity', 'Developer Tools', 'Business & Operations', 'Data & Analytics', 'Communication', 'Education & Research', 'Security', 'Finance', 'Healthcare', 'Travel', 'Entertainment', 'Other'].includes(ui.category));
  assert.ok(ui.defaultPrompt.length <= 3 && ui.defaultPrompt.every((prompt: string) => prompt.length <= 128 && !prompt.includes('@')));
  for (const color of [ui.brandColor, ui.brandColorDark]) assert.match(color, /^#[0-9A-F]{6}$/i);
  for (const url of [ui.websiteURL, ui.supportURL, ui.privacyPolicyURL, ui.termsOfServiceURL]) assert.match(url, /^https:\/\//);
  for (const icon of [ui.logo, ui.composerIcon]) assert.ok(files.has(icon.replace(/^\.\//, '')), `${icon} is in the package`);
  assert.equal(openai.review.commerce, false);
  const { positive, negative } = openai.review.test_cases;
  assert.equal(positive.length, 5);
  assert.equal(negative.length, 3);
  const chatgpt = new Set((await tools('chatgpt')).map((tool) => tool.name));
  for (const testCase of positive) {
    for (const field of ['description', 'prompt', 'tools_triggered', 'expected_behavior']) assert.ok(testCase[field], `${field} is set`);
    for (const name of testCase.tools_triggered.split(/,\s*/)) assert.ok(chatgpt.has(name), `${name} is on the ChatGPT edition`);
  }
  for (const testCase of negative) assert.ok(testCase.description && testCase.prompt);
  const servers = JSON.parse(String(files.get('mcp.json'))).mcpServers;
  assert.deepEqual(Object.values(servers).map((server) => (server as { url: string }).url), [chatgptServerUrl]);
  assert.equal(chatgptServerUrl, `${origin}${editionPaths.chatgpt.oauth}`);
  assert.ok([...files.keys()].every((path) => /^(plugin\.json|mcp\.json|LICENSE|NOTICE|assets\/[^/]+\.png|skills\/[^/]+\/SKILL\.md)$/.test(path)), 'only the package files');
  for (const [path, content] of files) {
    if (!path.endsWith('.md')) continue;
    for (const name of Object.keys(chatgptHandOffs)) assert.doesNotMatch(String(content), new RegExp(`\\b${name}\\b`), `${path} mentions ${name}`);
    assert.doesNotMatch(String(content), /\/(me|open|docs)\/mcp|Bearer|open-media-payments|USDC/, path);
  }
});

test('reduced editions hand bridged-chat replies to the person instead of sending them; the full edition sends', async () => {
  const sent: string[] = [];
  const account = Object.assign(Object.create(Account.prototype) as Account, {
    inboxEntry: async () => ({ entry: { kind: 'bridged', conversation: { messages: [] } } }),
    sendBridged: async (roomId: string) => { sent.push(roomId); return { sent: true }; },
    appOrigin: () => 'https://openmedia.site',
  });
  async function reply(edition: 'full' | 'directory' | 'chatgpt') {
    const server = accountMcp({} as AgentEnv, origin, account, edition);
    const response = await server.fetch(new Request(`${origin}/me/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'reply_in_inbox', arguments: { conversationId: '!room:bridge', text: 'On my way' } } }) }));
    const text = await response.text();
    const payload = text.trimStart().startsWith('{') ? text : text.split('\n').find((line) => line.startsWith('data: '))!.slice(6);
    return JSON.parse((JSON.parse(payload) as { result: { content: { text: string }[] } }).result.content[0].text) as Record<string, unknown>;
  }
  for (const edition of ['chatgpt', 'directory'] as const) {
    const result = await reply(edition);
    assert.equal(result.sent, false, edition);
    assert.match(JSON.stringify(result.action_required), /chat-networks|Chat/i, edition);
  }
  assert.deepEqual(sent, [], 'no reduced edition sent into a bridged chat');
  assert.equal((await reply('full')).sent, true);
  assert.deepEqual(sent, ['!room:bridge']);
  const listed = (await tools('chatgpt')).find((tool) => tool.name === 'reply_in_inbox')!;
  assert.match(listed.description, /open_in_app/);
  assert.doesNotMatch((await tools('full')).find((tool) => tool.name === 'reply_in_inbox')!.description, /open_in_app/);
});
