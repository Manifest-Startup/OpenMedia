# ADR 0049: Connections stay connected (an account vault on the device)

- Status: **accepted; built and tested locally, not deployed** (2026-12-16). Amends [ADR 0007](0007-cross-posting-to-blockchain-networks.md), [ADR 0033](0033-every-social-network-bluesky-mastodon-nostr-and-official-oauth.md) and [ADR 0048](0048-agents-can-do-everything.md) on what happens to network connections at sign-out. Keys still never leave the device.

## Context

The owner found every network they had connected shown as disconnected. The account record (`network_connections`) still listed Bluesky, Mastodon and DeSo, last reported on 2026-12-11, and the account had signed in again several times since. Nothing had disconnected them: the device had erased them.

Why:

1. **Sign-out erased every connection.** `signOut()` called `clearNetworkSessions()`, which deleted every key, token and record, so the next person on the device couldn't post as the last one (LinkedIn LI-04, LI-07). Any sign-out, including an expired session or switching browsers' sign-in on the gateway (ADR 0042), meant connecting every network again.
2. **X, Threads, LinkedIn, Instagram and Facebook deleted themselves** when the owner check ran while no session was loaded yet (`!owner` → `removeItem`), for example at launch while the session refreshed.
3. **Two web tabs could make two browser keys.** The non-extractable AES key in IndexedDB was read and written in separate transactions; the loser's sealed connections could never be opened again.
4. **Bluesky, Mastodon and Nostr weren't tied to the account** that made them (compliance gaps BS G-07, MA G-06, NO G-06).
5. The app showed a network connected on another device as simply "Connect", with no hint that the account already had it.

What serious multi-account apps do: tokens belong to the *account*, not to the device session. Sign-out ends access to them; signing back in restores them. Server-side token stores (Buffer, Hootsuite) do this by keeping tokens on the server, which Open Media rejects (ADR 0007, 0048: keys stay on the device; LinkedIn's report promises the server keeps nothing).

## Decision

**An account vault on the device, opened by a key held for the account on the server.**

- Everything a device keeps about the person's connections (keys, tokens, which account, the cross-post and interaction ledgers, DeSo Identity's state on phones) is stored under names scoped to the Open Media user ID (`open-media.account.<user>.…`) and sealed with AES-256-GCM under that account's **connection key**. The value's name is authenticated, so a sealed value can't be moved to another name or account. Pure rules: `src/domain/connectionVault.ts` (@noble/ciphers, so the same code runs on web and Hermes).
- The connection key is 32 random bytes in `public.connection_keys`, one per account, created on first use and handed only to the signed-in owner by `open_media_connection_key()` (`security definer`, no table grants). The server never sees a network key or token.
- Two places on the device (`src/auth/connectionVault.ts`): **secrets** in the Keychain/Keystore on phones and in the browser's encrypted store on web (so sealed twice there), and **records** in plain app storage (still sealed). Each name has one home (`connectionRecordNames` in `src/domain/networkSessionKeys.ts`).
- **Sign-out locks; it doesn't erase.** The device forgets its copy of the connection key; the sealed values stay and are unreadable. Signing in again as the same person fetches the key and every connection is back. Another account on the same device has its own names and key and sees nothing.
- **Account deletion erases.** The device removes the account's sealed values, and deleting the user cascades to `connection_keys`, so any copy left on another device can never be opened (crypto-shredding).
- **Locked is never gone.** Signed out or offline before the key is cached, reads throw `ConnectionsLocked`; nothing is deleted. The key is cached in the device's secret store while signed in, so connections open offline.
- **Old data moves in.** Values an older version left unsealed are moved into the signed-in person's vault on load and before sign-out; a record naming another owner is dropped. If Open Media can't be reached at sign-out, the unsealed copies are erased, as before, so nothing unsealed is ever left for the next person.
- **Honest across devices.** Keys never leave the device that made them, so a phone and a browser each connect once. Settings → Connections now shows "Connected as … on another device. Connect here to post from this one too." from `network_connections`.
- The web key is created check-and-set in one IndexedDB transaction, so tabs agree on it.
- **Locked is never shown as disconnected.** Every connector reads a locked vault as "nothing here", so the app opens the vault before checking any network (`openConnections`). If it can't, Settings says so with Try again and offers no Connect button, and the check runs again when the session is restored, the person signs in, or someone else signs in. Before this, a check that ran while the session was still restoring showed every network as not connected for the rest of the visit, and the account's record turned that into "Connected as … on another device", asking the person to connect a network this device already had.

## Consequences

- Connecting once per device is enough; signing out and in, session expiry and app updates no longer disconnect anything. Connections already erased before this change can't be recovered: they must be connected once more.
- Tokens that expire on the network's side (LinkedIn and Threads after 60 days without refresh) still need reconnecting; that is the network's rule, not the vault's.
- Plumbing only: no new person-facing action, so no new MCP tool (ADR 0048). `list_connected_networks` already reads `network_connections`.
- Compliance reports for every cross-posting network updated: sign-out now locks rather than erases; account deletion still erases; Bluesky G-07, Mastodon G-06 and Nostr G-06 are fixed.
- Rejected: syncing sealed tokens through the server (one connection for all devices). It would put every token on the server, even if sealed, and break the device-only promise in the LinkedIn, X and Meta reports. Reconsider only with a key the server can't read (for example a passkey PRF).
