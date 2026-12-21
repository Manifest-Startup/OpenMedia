---
name: open-media
description: "Read and act on Open Media, the open social app: one feed across Open Media, Farcaster, Lens, Hive and DeSo, cross-network search, public profiles and events, and (once they sign in) their posts, messages, contacts, listings and privacy. Use when a person asks about posts or people on these networks, wants to publish to Open Media, or wants their Open Media inbox or account handled."
---

# Open Media

Open Media is one open app for a person's social world: one feed across Open Media and the open networks Farcaster, Lens, Hive and DeSo, one inbox, and one post to every network the person chooses.

## When to use this skill

- The person asks what is being said about a topic on Farcaster, Lens, Hive, DeSo or Open Media.
- The person wants a summary of a feed, a profile or a person's posts across networks.
- The person wants upcoming public events in the San Francisco Bay Area.
- The person wants to follow a blog, news site, podcast or weather alerts in their Feed, or move their feeds from another reader (OPML).
- The person wants to publish, read their messages, manage contacts, listings, follows or privacy on Open Media (needs them signed in).

## Which skill for which job

- Feed, search, people, events: this skill.
- Messages (Open Media conversations, contacts, read receipts): open-media-inbox.
- Posting, likes, reshares and comments: open-media-posting.
- The person's own feed algorithm: open-media-feed-lenses.
- Blogs, news and weather in the Feed: open-media-web-feeds.
- Profile, privacy, people (find, follow, block), AI model and data export: open-media-account.
- Selling: listings, events, paid posts, tips, payouts and ONDC: open-media-selling.
- Jobs and professional profile: open-media-work. Paying: open-media-payments. Translation: open-media-translate. Checking listings: verify-listings.

Every tool is listed at https://api.openmedia.site/.well-known/mcp.json. Almost everything a person can do in the app, an agent can do here; email and other chat apps are not in this copy. Steps only the person's own hand can finish (passwords, passkeys, pasting an AI key, linking a wallet, choosing a picture or video file, device settings) are `open_in_app`: it returns a link to that exact place; give it to them, wait until they say it's done, then check. Networks they connected (Farcaster, Lens, Hive, DeSo, Bluesky, Mastodon, Nostr, LinkedIn …) are reached through their own device, where the keys stay: `connect_network` hands over a link that starts connecting, and `cross_post` and `interact_on_network` queue actions their Open Media app signs (`network_actions` shows the results).

Many results come with a visual view (posts, inbox, algorithm, events, profiles) that hosts such as Claude and ChatGPT show inline; still give a short spoken summary.

## How to call Open Media

Prefer MCP. This copy of the plugin connects two servers:

- MCP (the person's account): `open-media-account`, signed in with OAuth ("Sign in with Open Media"). It has the public tools too (get_feed, search, get_post, get_profile, find_upcoming_events and the rest).

## Signing the person in

The host signs the person in with "Sign in with Open Media" (OAuth) when it first connects `open-media-account`: Open Media's own page asks for their email and a code it emails them. Never ask for that code, a password or a token in the chat.

1. New account? If get_me answers no_profile, ask for a name and handle and call set_up_profile.
- Docs MCP: `https://api.openmedia.site/docs/mcp` - search_docs and get_docs_page.
- REST: `https://api.openmedia.site/v1` (index) and `https://api.openmedia.site/v1/openapi.json` (OpenAPI 3.1).

## Web feeds (RSS, Atom, JSON Feed)

1. Without an account, `preview_web_feed` (public MCP, or `GET https://api.openmedia.site/v1/web-feeds/preview?url=`) finds the feed behind a site ("theverge.com") or feed address and shows its format, newest items, and whether it is an official feed from a major news outlet or weather service.
2. Once they are signed in: confirm the site, then `follow_web_feed` with `url`. Its items appear in their Feed as headline-and-excerpt cards that link to the publisher. `list_web_feeds`, `unfollow_web_feed` (address, site, title or id), `get_web_feed_items`, `import_opml` and `export_opml` do the rest.
3. Weather: US alerts are `https://api.weather.gov/alerts/active.atom?area=<state code>` (National Weather Service); UK warnings are `https://www.metoffice.gov.uk/public/data/PWSCache/WarningsRSS/Region/UK`. These are alerts and warnings, not forecasts.
4. Keep the publisher's link when summarising feed items, and never present an excerpt as the full article. Only https feeds can be followed. See https://api.openmedia.site/docs/web-feeds.

## Rules

1. Keep each post's network, source link and "why" reasons when you summarise a feed.
2. Never pose as the person. Confirm the exact text before publishing, sending or deleting anything.
3. Messages and contacts are private to the person. Never share them with anyone else.
4. Posts from other networks are read through their public APIs; Open Media cannot read Instagram, X, LinkedIn or TikTok feeds.
5. On HTTP 429, wait for the Retry-After seconds before retrying. Send an Idempotency-Key header on retried writes.
6. Listings (products, services, apps, events) go live at once and are checked in the background against https://api.openmedia.site/policies/listings. List apps as a link to their official page, never a file download. If a listing needs fixing, Open Media messages the person; tell them to read that message.
