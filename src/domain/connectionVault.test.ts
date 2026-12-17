import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';

import { ConnectionsLocked, createConnectionVault, legacyBelongsTo, openValue, parseAccountKey, sealValue, vaultName } from './connectionVault';
import type { SecretStore } from './secretSealing';

const alice = '11111111-1111-4111-8111-111111111111';
const bob = '22222222-2222-4222-8222-222222222222';
const random = (length: number) => new Uint8Array(randomBytes(length));

function memory(): SecretStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (name) => data.get(name) ?? null,
    setItem: async (name, value) => { data.set(name, value); },
    removeItem: async (name) => { data.delete(name); },
  };
}

/** A device: one storage, one legacy store, the server's keys, and whoever is signed in. */
function device() {
  const storage = memory();
  const legacy = memory();
  const server = new Map<string, Uint8Array>();
  let signedIn: string | undefined;
  let offline = false;
  const vault = createConnectionVault({
    storage,
    legacy: [legacy],
    random,
    owner: async () => signedIn,
    accountKey: async (owner) => {
      if (offline) throw new Error('offline');
      if (!server.has(owner)) server.set(owner, random(32));
      return server.get(owner)!;
    },
  });
  return { vault, storage, legacy, server, signIn: (owner: string | undefined) => { signedIn = owner; }, setOffline: (value: boolean) => { offline = value; } };
}

test('a connection survives signing out and back in as the same person', async () => {
  const phone = device();
  phone.signIn(alice);
  await phone.vault.setItem('open-media.network.bluesky', '{"handle":"alice.bsky.social"}');
  phone.signIn(undefined);
  await assert.rejects(phone.vault.getItem('open-media.network.bluesky'), ConnectionsLocked);
  phone.signIn(alice);
  assert.equal(await phone.vault.getItem('open-media.network.bluesky'), '{"handle":"alice.bsky.social"}');
});

test('another account on the same device sees nothing and cannot overwrite it', async () => {
  const phone = device();
  phone.signIn(alice);
  await phone.vault.setItem('open-media.network.linkedin', 'alice-token');
  phone.signIn(bob);
  assert.equal(await phone.vault.getItem('open-media.network.linkedin'), null);
  await phone.vault.setItem('open-media.network.linkedin', 'bob-token');
  phone.signIn(alice);
  assert.equal(await phone.vault.getItem('open-media.network.linkedin'), 'alice-token');
});

test('nothing is stored in the clear, and a value moved to another name or account does not open', async () => {
  const phone = device();
  phone.signIn(alice);
  await phone.vault.setItem('open-media.network.x', 'secret-token');
  const [[name, stored]] = [...phone.storage.data];
  assert.equal(name, vaultName(alice, 'open-media.network.x'));
  assert.ok(!stored.includes('secret-token'));
  const key = phone.server.get(alice)!;
  assert.equal(openValue(key, name, stored), 'secret-token');
  assert.equal(openValue(key, vaultName(alice, 'open-media.network.threads'), stored), null);
  assert.equal(openValue(random(32), name, stored), null);
});

test('a deleted account key leaves sealed copies unreadable', async () => {
  const phone = device();
  phone.signIn(alice);
  await phone.vault.setItem('open-media.network.lens', 'refresh');
  phone.server.delete(alice);
  assert.equal(await phone.vault.getItem('open-media.network.lens'), null);
});

test('offline: the connection is locked, never deleted', async () => {
  const phone = device();
  phone.signIn(alice);
  await phone.vault.setItem('open-media.network.mastodon', 'token');
  phone.setOffline(true);
  await assert.rejects(phone.vault.getItem('open-media.network.mastodon'), ConnectionsLocked);
  phone.setOffline(false);
  assert.equal(await phone.vault.getItem('open-media.network.mastodon'), 'token');
});

test('an older unsealed connection moves into the signed-in person’s vault once', async () => {
  const phone = device();
  phone.legacy.data.set('open-media.network.bluesky', 'old');
  phone.legacy.data.set('open-media.network.x', JSON.stringify({ token: 't', owner: bob }));
  phone.signIn(alice);
  assert.equal(await phone.vault.adoptLegacy(['open-media.network.bluesky', 'open-media.network.x', 'open-media.network.nostr']), 1);
  assert.equal(phone.legacy.data.size, 0, 'no unsealed copy stays behind');
  assert.equal(await phone.vault.getItem('open-media.network.bluesky'), 'old');
  assert.equal(await phone.vault.getItem('open-media.network.x'), null, 'another account’s connection is dropped');
});

test('reading adopts a legacy value lazily, and a stale legacy copy is dropped', async () => {
  const phone = device();
  phone.signIn(alice);
  phone.legacy.data.set('open-media.network.hive', 'alice');
  assert.equal(await phone.vault.getItem('open-media.network.hive'), 'alice');
  phone.legacy.data.set('open-media.network.hive', 'stale');
  assert.equal(await phone.vault.adoptLegacy(['open-media.network.hive']), 0);
  assert.equal(await phone.vault.getItem('open-media.network.hive'), 'alice');
  assert.equal(phone.legacy.data.size, 0);
});

test('signed out, nothing can be written', async () => {
  const phone = device();
  await assert.rejects(phone.vault.setItem('open-media.network.x', 'v'), ConnectionsLocked);
});

test('names, keys and ownership checks', () => {
  assert.equal(vaultName(alice, 'open-media.network.x'), `open-media.account.${alice}.network.x`);
  assert.equal(vaultName(alice, 'desoIdentityUsers'), `open-media.account.${alice}.desoIdentityUsers`);
  assert.throws(() => vaultName('../evil', 'x'));
  assert.equal(parseAccountKey(Buffer.from(random(32)).toString('base64')).length, 32);
  assert.throws(() => parseAccountKey('short'), ConnectionsLocked);
  assert.throws(() => parseAccountKey(undefined), ConnectionsLocked);
  assert.ok(legacyBelongsTo('plain-handle', alice));
  assert.ok(legacyBelongsTo(JSON.stringify({ owner: alice }), alice));
  assert.ok(!legacyBelongsTo(JSON.stringify({ owner: bob }), alice));
  assert.ok(legacyBelongsTo(JSON.stringify({ owner: '0x52908400098527886E0F7030069857D2E4169EE7', refreshToken: 'r' }), alice), 'a Lens wallet address is not an Open Media owner');
  const key = random(32);
  assert.equal(openValue(key, 'n', sealValue(key, 'n', 'v', random)), 'v');
});

test('a Lens connection (wallet address as owner) moves into the vault instead of being dropped', async () => {
  const phone = device();
  const lens = JSON.stringify({ owner: '0x52908400098527886E0F7030069857D2E4169EE7', refreshToken: 'lens-refresh' });
  phone.legacy.data.set('open-media.network.lens', lens);
  phone.signIn(alice);
  assert.equal(await phone.vault.adoptLegacy(['open-media.network.lens']), 1);
  assert.equal(await phone.vault.getItem('open-media.network.lens'), lens);
});

test('a failed write during migration keeps the old copy', async () => {
  const phone = device();
  phone.legacy.data.set('open-media.network.bluesky', 'old');
  phone.signIn(alice);
  const write = phone.storage.setItem;
  phone.storage.setItem = async () => { throw new Error('QuotaExceededError'); };
  await assert.rejects(phone.vault.getItem('open-media.network.bluesky'));
  assert.equal(phone.legacy.data.get('open-media.network.bluesky'), 'old', 'nothing is lost');
  phone.storage.setItem = write;
  assert.equal(await phone.vault.getItem('open-media.network.bluesky'), 'old');
  assert.equal(phone.legacy.data.size, 0);
});
