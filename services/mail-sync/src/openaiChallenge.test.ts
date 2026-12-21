import assert from 'node:assert/strict';
import test from 'node:test';

import { authorizationErrorLocation } from './events/oauthErrors.js';
import { openAiAppsChallenge } from './openaiChallenge.js';

const origin = 'https://api.openmedia.site';

test('the OpenAI domain check answers the token as plain text', async () => {
  const response = openAiAppsChallenge(new Request(`${origin}/.well-known/openai-apps-challenge`), { OPENAI_APPS_CHALLENGE_TOKEN: ' token-from-dashboard \n' })!;
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^text\/plain/);
  assert.equal(await response.text(), 'token-from-dashboard');
});

test('the OpenAI domain check is 404 until the token is set, and ignores other paths', () => {
  assert.equal(openAiAppsChallenge(new Request(`${origin}/.well-known/openai-apps-challenge`), {})!.status, 404);
  assert.equal(openAiAppsChallenge(new Request(`${origin}/.well-known/other`), { OPENAI_APPS_CHALLENGE_TOKEN: 't' }), undefined);
  assert.equal(openAiAppsChallenge(new Request(`${origin}/.well-known/openai-apps-challenge`, { method: 'POST' }), { OPENAI_APPS_CHALLENGE_TOKEN: 't' }), undefined);
});

test('authorization errors carry iss (RFC 9207), which ChatGPT requires', () => {
  const location = new URL(authorizationErrorLocation({ code: 'invalid_request', description: 'bad', redirectUri: 'https://chatgpt.com/connector_platform_oauth_redirect', state: 's', issuer: origin }));
  assert.equal(location.searchParams.get('iss'), origin);
  assert.equal(location.searchParams.get('state'), 's');
  assert.equal(location.searchParams.get('error'), 'invalid_request');
});
