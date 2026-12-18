/**
 * OpenAI's domain check for the ChatGPT plugin directory: the token its dashboard shows, served as
 * plain text at /.well-known/openai-apps-challenge on the MCP host. The token is public (anyone can
 * read it at this address) and set as the Worker variable OPENAI_APPS_CHALLENGE_TOKEN; until then
 * the address answers 404.
 */
export const openAiChallengePath = '/.well-known/openai-apps-challenge';

export interface OpenAiChallengeEnv { OPENAI_APPS_CHALLENGE_TOKEN?: string }

export function openAiAppsChallenge(request: Request, env: OpenAiChallengeEnv): Response | undefined {
  const url = new URL(request.url);
  if (url.pathname !== openAiChallengePath || (request.method !== 'GET' && request.method !== 'HEAD')) return undefined;
  const token = env.OPENAI_APPS_CHALLENGE_TOKEN?.trim();
  if (!token) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  return new Response(request.method === 'HEAD' ? null : token, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
