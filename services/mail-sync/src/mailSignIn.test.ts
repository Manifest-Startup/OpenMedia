import assert from 'node:assert/strict';
import { createServer, Socket } from 'node:net';
import test from 'node:test';

import { MailSignInError, UserFacingError } from './errors.js';
import { syncImap } from './imap.js';
import { trackSignIn } from './mailHandler.js';
import type { SupabaseRestRepository } from './supabaseRestRepository.js';
import type { MailAccountInput, StoredMailAccount } from './types.js';

/** An IMAP server that refuses every sign-in with `refusal`. */
async function refusingServer(refusal: string) {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => undefined);
    socket.write('* OK [CAPABILITY IMAP4rev1] ready\r\n');
    socket.on('data', (data) => {
      for (const line of data.toString().split('\r\n').filter(Boolean)) {
        const [tag, command] = line.split(' ');
        if (command === 'LOGIN') socket.write(`${tag} NO ${refusal}\r\n`);
        else if (command === 'CAPABILITY') socket.write(`* CAPABILITY IMAP4rev1\r\n${tag} OK Completed\r\n`);
        else socket.write(`${tag} OK done\r\n`);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  return { port, close: () => { sockets.forEach((socket) => socket.destroy()); server.close(); } };
}

const syncAgainst = async (refusal: string) => {
  const server = await refusingServer(refusal);
  const input = { email: 'person@example.test', protocol: 'imap', host: '127.0.0.1', port: server.port, secure: true, allowPlaintext: true, username: 'person', password: 'old-password' } as MailAccountInput;
  try { await syncImap(input); } catch (error) { return error as Error; } finally { server.close(); }
  throw new Error('The sync should have failed.');
};

test('syncing with a password the server no longer accepts asks to reconnect', async () => {
  const error = await syncAgainst('[AUTHENTICATIONFAILED] Authentication Failed');
  assert.ok(error instanceof MailSignInError);
  assert.match(error.message, /person@example\.test was signed out/);
  assert.doesNotMatch(error.message, /old-password/);
});

test('a server that is only unavailable does not sign the mailbox out', async () => {
  assert.ok(!(await syncAgainst('[UNAVAILABLE] Try again later') instanceof MailSignInError));
});

test('a mailbox is marked when its sign-in is refused, and cleared when it works again', async () => {
  const marks: string[] = [];
  const repository = { setStatus: async (_id: string, status: string) => { marks.push(status); } } as unknown as SupabaseRestRepository;
  const mailbox = (status: 'connected' | 'error') => ({ id: 'a', status }) as StoredMailAccount;
  const refuse = async () => { throw new MailSignInError('signed out'); };
  await assert.rejects(trackSignIn(repository, mailbox('connected'), refuse), MailSignInError);
  await assert.rejects(trackSignIn(repository, mailbox('error'), refuse), MailSignInError);
  await assert.rejects(trackSignIn(repository, mailbox('connected'), async () => { throw new UserFacingError('no connection'); }));
  assert.equal(await trackSignIn(repository, mailbox('connected'), async () => 1), 1);
  assert.deepEqual(marks, ['error']);
  await trackSignIn(repository, mailbox('error'), async () => 1);
  assert.deepEqual(marks, ['error', 'connected']);
});
