import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

import { isNetworkSessionKey, networkSessionKeys } from './networkSessionKeys';

test('every network connection a publisher stores is in the account vault', () => {
  const dir = new URL('../connectors/publishing/', import.meta.url);
  const keys = readdirSync(dir).filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    .flatMap((file) => [...readFileSync(new URL(file, dir), 'utf8').matchAll(/'(open-media\.network\.[a-z.]+)'/g)].map((match) => match[1]));
  assert.ok(keys.length >= 8);
  for (const key of keys) assert.ok((networkSessionKeys as readonly string[]).includes(key), `${key} must be in networkSessionKeys`);
  for (const id of ['x', 'threads', 'linkedin', 'instagram', 'facebook']) assert.ok(isNetworkSessionKey(`open-media.network.${id}`));
  assert.ok(isNetworkSessionKey('open-media.cross-posting.ledger'));
  assert.ok(!isNetworkSessionKey('open-media.appearance'));
});

test('every connection name has one home in the account vault (ADR 0049)', async () => {
  const { connectionNames, connectionRecordNames, connectionSecretNames, desoIdentityKeys } = await import('./networkSessionKeys');
  for (const name of connectionRecordNames) assert.ok(connectionNames.includes(name), `${name} must be a connection name`);
  for (const name of desoIdentityKeys) assert.ok(connectionSecretNames.includes(name), `${name} holds a key and must be a secret`);
  assert.equal(connectionRecordNames.length + connectionSecretNames.length, connectionNames.length);
  // Sign-out locks connections; only account deletion erases them.
  const auth = readFileSync(new URL('../auth/supabase.ts', import.meta.url), 'utf8');
  const signOut = auth.slice(auth.indexOf('export async function signOut'), auth.indexOf('export function localAutoSignInAvailable'));
  assert.match(signOut, /lockConnections/);
  assert.doesNotMatch(signOut, /eraseConnections|clearNetworkSessions\(\)/);
});
