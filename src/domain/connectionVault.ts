import { gcm } from '@noble/ciphers/aes';

import type { SecretStore } from './secretSealing';

/**
 * The account vault for network connections (ADR 0049).
 *
 * Everything a device keeps about a person's network connections (keys, tokens, which account,
 * what was already cross-posted) is stored under that person's Open Media account and sealed with
 * their account's connection key (AES-256-GCM). The key comes from Open Media's server and only to
 * the signed-in owner; the device forgets its copy on sign-out. So:
 *
 * - signing out locks the connections instead of erasing them, and signing back in as the same
 *   person opens them again: nothing to reconnect;
 * - anyone else using the device sees nothing, and can't post as the person (each account has its
 *   own names and its own key);
 * - deleting the account deletes the key, so a sealed copy left behind can never be opened.
 *
 * Pure: storage, the signed-in owner, the key and randomness are passed in, so it runs in tests,
 * browsers and Hermes alike (@noble/ciphers, no Web Crypto needed).
 */

export interface VaultDependencies {
  /** Where sealed values go: the Keychain/Keystore for secrets, plain app storage for records. */
  storage: SecretStore;
  /** The signed-in person's Open Media user ID, or undefined when signed out. */
  owner(): Promise<string | undefined>;
  /** The owner's 32-byte connection key. Rejects when it can't be had right now (for example offline). */
  accountKey(owner: string): Promise<Uint8Array>;
  random(length: number): Uint8Array;
  /**
   * Where an older version kept the same names, unsealed and shared by whoever was signed in. A
   * value found there is moved into the signed-in person's vault the first time it is read.
   */
  legacy?: SecretStore[];
}

/** Thrown while signed out, or while the account key can't be fetched: the connection is locked, not gone. */
export class ConnectionsLocked extends Error {
  constructor(message = 'Sign in to Open Media to use your connections.') { super(message); this.name = 'ConnectionsLocked'; }
}

const sealedPrefix = 'omv1:';
const ownerPattern = /^[A-Za-z0-9-]{1,64}$/;
const namePrefix = 'open-media.';

/**
 * The name a value is kept under for one account. Keychain names allow only letters, digits, `.`,
 * `-` and `_`, which user IDs (UUIDs) and our names already are.
 */
export function vaultName(owner: string, name: string): string {
  if (!ownerPattern.test(owner)) throw new Error('Not an Open Media user ID.');
  return `open-media.account.${owner}.${name.startsWith(namePrefix) ? name.slice(namePrefix.length) : name}`;
}

const toBase64 = (bytes: Uint8Array) => { let text = ''; for (const byte of bytes) text += String.fromCharCode(byte); return btoa(text); };
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** Decodes the base64 key the server hands out, refusing anything but 32 bytes. */
export function parseAccountKey(text: unknown): Uint8Array {
  if (typeof text !== 'string') throw new ConnectionsLocked('Open Media didn’t return a connection key.');
  let key: Uint8Array;
  try { key = fromBase64(text); } catch { throw new ConnectionsLocked('Open Media returned a damaged connection key.'); }
  if (key.length !== 32) throw new ConnectionsLocked('Open Media returned a damaged connection key.');
  return key;
}

/** Seals `value` for `name`: the name is authenticated too, so a sealed value can't be moved to another name or account. */
export function sealValue(key: Uint8Array, name: string, value: string, random: (length: number) => Uint8Array): string {
  const nonce = random(12);
  const sealed = gcm(key, nonce, new TextEncoder().encode(name)).encrypt(new TextEncoder().encode(value));
  return `${sealedPrefix}${toBase64(nonce)}:${toBase64(sealed)}`;
}

/** Opens a value sealed by sealValue, or null if it was sealed for another name or with another key. */
export function openValue(key: Uint8Array, name: string, stored: string): string | null {
  if (!stored.startsWith(sealedPrefix)) return null;
  const [nonce, sealed] = stored.slice(sealedPrefix.length).split(':');
  if (!nonce || !sealed) return null;
  try {
    return new TextDecoder().decode(gcm(key, fromBase64(nonce), new TextEncoder().encode(name)).decrypt(fromBase64(sealed)));
  } catch {
    return null;
  }
}

/** Open Media user IDs are UUIDs; other `owner` fields (a Lens wallet address `0x…`) are not. */
const openMediaUserId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whether an unsealed value from an older version may join `owner`'s vault. Connections made by
 * another Open Media account (X, Threads, LinkedIn, Instagram and Facebook records name their
 * `owner` by user ID) never do. An `owner` that isn't an Open Media user ID means something else to
 * its network (Lens keeps the wallet address there) and says nothing about who made the connection.
 */
export function legacyBelongsTo(value: string, owner: string): boolean {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (parsed && typeof parsed === 'object' && 'owner' in parsed) {
      const recorded = (parsed as { owner: unknown }).owner;
      if (typeof recorded === 'string' && openMediaUserId.test(recorded)) return recorded.toLowerCase() === owner.toLowerCase();
    }
  } catch { /* Not JSON (a Hive username, a Farcaster FID): no owner recorded. */ }
  return true;
}

export interface ConnectionVault extends SecretStore {
  /**
   * Moves every unsealed value an older version left under `names` into the signed-in person's
   * vault (or drops it if it names another owner). Returns how many were moved.
   */
  adoptLegacy(names: readonly string[]): Promise<number>;
}

export function createConnectionVault(dependencies: VaultDependencies): ConnectionVault {
  const { storage, legacy = [] } = dependencies;

  async function unlocked(): Promise<{ owner: string; key: Uint8Array }> {
    const owner = await dependencies.owner();
    if (!owner) throw new ConnectionsLocked();
    let key: Uint8Array;
    try { key = await dependencies.accountKey(owner); } catch (error) {
      throw error instanceof ConnectionsLocked ? error : new ConnectionsLocked('Couldn’t reach Open Media to open your connections. Check your connection and try again.');
    }
    return { owner, key };
  }

  async function adopt(owner: string, key: Uint8Array, name: string): Promise<string | null> {
    for (const source of legacy) {
      const value = await source.getItem(name).catch(() => null);
      if (value === null) continue;
      const removeOldCopies = () => Promise.all(legacy.map((each) => each.removeItem(name).catch(() => undefined)));
      if (!legacyBelongsTo(value, owner)) { await removeOldCopies(); return null; }
      // Sealed copy first, then the old ones go: a failed write (storage full) leaves the old copy
      // to try again next time instead of losing the connection. Sign-out erases what is left.
      await storage.setItem(vaultName(owner, name), sealValue(key, vaultName(owner, name), value, dependencies.random));
      await removeOldCopies();
      return value;
    }
    return null;
  }

  return {
    async getItem(name) {
      const { owner, key } = await unlocked();
      const scoped = vaultName(owner, name);
      const stored = await storage.getItem(scoped);
      if (stored !== null) return openValue(key, scoped, stored);
      return adopt(owner, key, name);
    },
    async setItem(name, value) {
      const { owner, key } = await unlocked();
      const scoped = vaultName(owner, name);
      await storage.setItem(scoped, sealValue(key, scoped, value, dependencies.random));
    },
    async removeItem(name) {
      const owner = await dependencies.owner();
      await Promise.all(legacy.map((each) => each.removeItem(name).catch(() => undefined)));
      if (owner) await storage.removeItem(vaultName(owner, name));
    },
    async adoptLegacy(names) {
      const { owner, key } = await unlocked();
      let moved = 0;
      for (const name of names) {
        if (await storage.getItem(vaultName(owner, name)) !== null) {
          // Already in the vault: an old copy is stale, drop it.
          await Promise.all(legacy.map((each) => each.removeItem(name).catch(() => undefined)));
          continue;
        }
        if (await adopt(owner, key, name) !== null) moved += 1;
      }
      return moved;
    },
  };
}
