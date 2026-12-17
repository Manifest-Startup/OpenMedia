/** The directory edition of the account server (src/domain/agentEditions.ts): what it leaves out, and that every hand-off has a place in the app. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { directoryHandOffs, editionHasTool } from '../../../src/domain/agentEditions';
import { handOffLink } from '../../../src/domain/networkRelay';
import { Account, accountMcp, AgentEnv } from './agentApi.js';
import { directoryMcpPath, accountMcpRequest } from './accountOAuth.js';

const origin = 'https://api.openmedia.site';
interface ListedTool { name: string; description: string; inputSchema: { properties?: Record<string, { enum?: string[] }> } }

async function tools(edition: 'full' | 'directory'): Promise<ListedTool[]> {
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
