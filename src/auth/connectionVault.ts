import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRandomValues } from 'expo-crypto';

import { ConnectionsLocked, ConnectionVault, createConnectionVault, parseAccountKey, vaultName } from '../domain/connectionVault';
import { connectionNames, connectionRecordNames, connectionSecretNames, isNetworkSessionKey } from '../domain/networkSessionKeys';
import { networkSecretStorage } from './networkSecretStorage';
import { currentUserId, getSupabaseClient } from './supabase';

export { ConnectionsLocked };

/**
 * The device side of the account vault (ADR 0049, rules in src/domain/connectionVault.ts).
 *
 * Two places, both sealed with the account's connection key and named per account:
 * - `connectionSecrets()`: keys and tokens, in the Keychain/Keystore on phones and in the browser's
 *   encrypted store on web (src/auth/networkSecretStorage.ts), so they are sealed twice there;
 * - `connectionRecords()`: what isn't a secret but is still the person's (which Hive or DeSo account,
 *   what was already cross-posted), in plain app storage, which suits records written often.
 *
 * The account key is kept in memory and, while signed in, in the device's secret store, so
 * connections open offline. Sign-out forgets it (`lockConnections`); the sealed values stay.
 */

const plainStorage = {
  getItem: (name: string) => AsyncStorage.getItem(name),
  setItem: (name: string, value: string) => AsyncStorage.setItem(name, value),
  removeItem: (name: string) => AsyncStorage.removeItem(name),
};

const cachedKeyName = (owner: string) => `open-media.connection-key.${owner}`;
// One account is signed in at a time, so this holds one entry; cleared on sign-out.
const keys = new Map<string, Promise<Uint8Array>>();

async function fetchAccountKey(owner: string): Promise<Uint8Array> {
  const cached = await networkSecretStorage().getItem(cachedKeyName(owner)).catch(() => null);
  if (cached) {
    try { return parseAccountKey(cached); } catch { /* Damaged copy: ask the server again. */ }
  }
  const supabase = getSupabaseClient();
  if (!supabase) throw new ConnectionsLocked('Open Media is not connected to its backend.');
  const { data, error } = await supabase.rpc('open_media_connection_key');
  if (error) throw new ConnectionsLocked('Couldn’t reach Open Media to open your connections. Check your connection and try again.');
  const key = parseAccountKey(data);
  await networkSecretStorage().setItem(cachedKeyName(owner), data as string).catch(() => undefined);
  return key;
}

// Whose key this device last opened, so a session that ends by itself can still lock it.
let lastOwner: string | undefined;

function accountKey(owner: string): Promise<Uint8Array> {
  lastOwner = owner;
  if (keys.size && !keys.has(owner)) keys.clear();
  let pending = keys.get(owner);
  if (!pending) {
    pending = fetchAccountKey(owner);
    keys.set(owner, pending);
    // A failure (offline) is not remembered: the next read tries again.
    pending.catch(() => { if (keys.get(owner) === pending) keys.delete(owner); });
  }
  return pending;
}

const random = (length: number) => getRandomValues(new Uint8Array(length));
const owner = () => currentUserId();

let secrets: ConnectionVault | undefined;
let records: ConnectionVault | undefined;

/** Keys and tokens for the signed-in person's network connections. */
export function connectionSecrets(): ConnectionVault {
  return secrets ??= createConnectionVault({ storage: networkSecretStorage(), owner, accountKey, random, legacy: [networkSecretStorage(), plainStorage] });
}

/** Non-secret records of the signed-in person's connections and cross-posts. */
export function connectionRecords(): ConnectionVault {
  return records ??= createConnectionVault({ storage: plainStorage, owner, accountKey, random, legacy: [plainStorage] });
}

/**
 * Opens the signed-in person's connections on this device, or throws `ConnectionsLocked` (signed
 * out, session not restored yet, or Open Media unreachable before the key was cached). Callers
 * check this first so a locked vault is never mistaken for "not connected".
 */
export async function openConnections(): Promise<void> {
  const signedIn = await owner();
  if (!signedIn) throw new ConnectionsLocked();
  try { await accountKey(signedIn); } catch (error) {
    throw error instanceof ConnectionsLocked ? error : new ConnectionsLocked('Couldn’t reach Open Media to open your connections. Check your connection and try again.');
  }
}

/**
 * Moves what an older version left unsealed into the signed-in person's vault. Runs after sign-in
 * and before sign-out, so nothing unsealed is ever left for the next person to find.
 */
export async function adoptLegacyConnections(): Promise<void> {
  const plainNames = (await AsyncStorage.getAllKeys().catch(() => [] as readonly string[])).filter((name) => isNetworkSessionKey(name));
  // Each name has one home; an unknown old name is treated as a secret, the safer place.
  const unknown = plainNames.filter((name) => !connectionNames.includes(name));
  await connectionSecrets().adoptLegacy([...connectionSecretNames, ...unknown]);
  await connectionRecords().adoptLegacy(connectionRecordNames);
}

/** Erases unsealed copies an older version left, when they can't be moved (offline sign-out). */
export async function eraseLegacyConnections(): Promise<void> {
  const plainNames = (await AsyncStorage.getAllKeys().catch(() => [] as readonly string[])).filter((name) => isNetworkSessionKey(name));
  const names = [...new Set([...connectionNames, ...plainNames])];
  const secure = networkSecretStorage();
  await Promise.all(names.flatMap((name) => [plainStorage.removeItem(name).catch(() => undefined), secure.removeItem(name).catch(() => undefined)]));
}

/** Sign-out: forget the account key on this device. The sealed connections stay, unreadable. */
export async function lockConnections(owner: string | undefined = lastOwner): Promise<void> {
  keys.clear();
  owner ??= lastOwner;
  if (owner === lastOwner) lastOwner = undefined;
  if (owner) await networkSecretStorage().removeItem(cachedKeyName(owner)).catch(() => undefined);
}

/** Account deletion: erase every sealed connection of `owner` on this device, and the cached key. */
export async function eraseConnections(owner: string | undefined): Promise<void> {
  await eraseLegacyConnections();
  if (owner) {
    const secure = networkSecretStorage();
    const scoped = connectionNames.map((name) => vaultName(owner, name));
    const prefix = vaultName(owner, '');
    const plainScoped = (await AsyncStorage.getAllKeys().catch(() => [] as readonly string[])).filter((name) => name.startsWith(prefix));
    await Promise.all([...new Set([...scoped, ...plainScoped])].flatMap((name) => [plainStorage.removeItem(name).catch(() => undefined), secure.removeItem(name).catch(() => undefined)]));
  }
  await lockConnections(owner);
}
