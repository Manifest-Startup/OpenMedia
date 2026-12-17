/**
 * Every place this device keeps a person's connection to another network, plus what Open Media
 * remembers about posts copied there. All of it belongs to the signed-in person, so it lives in
 * their account vault (ADR 0049, src/domain/connectionVault.ts): locked on sign-out, opened again
 * when they sign back in, erased on account deletion. The next person using this device can never
 * post as them (LinkedIn API Terms §3.1, §4.4; see docs/compliance/linkedin.md).
 */
export const networkSessionPrefix = 'open-media.network.';

export const networkSessionKeys = [
  'open-media.network.x', 'open-media.network.threads', 'open-media.network.linkedin',
  'open-media.network.instagram', 'open-media.network.facebook',
  'open-media.network.bluesky', 'open-media.network.mastodon', 'open-media.network.mastodon.apps', 'open-media.network.nostr',
  'open-media.network.farcaster', 'open-media.network.farcaster.fid', 'open-media.network.lens',
  'open-media.network.hive', 'open-media.network.hive.session', 'open-media.network.deso',
  'open-media.cross-posting.ledger', 'open-media.cross-posting.posts', 'open-media.network-interactions',
] as const;

/** DeSo Identity's own names for its state on phones, which includes the derived key's seed. */
export const desoIdentityKeys = ['desoActivePublicKey', 'desoIdentityUsers', 'desoLoginKeyPair'] as const;

/**
 * Names kept as records (plain app storage, still sealed with the account key): not secrets, and
 * some are written often. Every other connection name is a secret (Keychain/Keystore on phones).
 */
export const connectionRecordNames: readonly string[] = [
  'open-media.network.hive', 'open-media.network.deso', 'open-media.network.farcaster.fid', 'open-media.network.mastodon.apps',
  'open-media.cross-posting.ledger', 'open-media.cross-posting.posts', 'open-media.network-interactions',
];

/** Every name the account vault manages, so an older version's unsealed copies can be moved in. */
export const connectionNames: readonly string[] = [...networkSessionKeys, ...desoIdentityKeys];

/** Connection names kept in the secret store. */
export const connectionSecretNames: readonly string[] = connectionNames.filter((name) => !connectionRecordNames.includes(name));

/** Whether a stored key is one of the person's network connections or cross-post records. */
export function isNetworkSessionKey(key: string): boolean {
  return key.startsWith(networkSessionPrefix) || (networkSessionKeys as readonly string[]).includes(key);
}
