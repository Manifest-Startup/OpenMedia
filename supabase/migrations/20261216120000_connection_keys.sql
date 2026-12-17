-- Connections stay connected across sign-out and sign-in (ADR 0049).
--
-- Network keys and tokens stay on the person's device (ADR 0007, 0048), sealed with a key that
-- belongs to their Open Media account. That key lives here, one per account, and is handed only to
-- the signed-in owner. The device keeps a copy while signed in and forgets it on sign-out, so what
-- the device holds is unreadable until the same person signs in again: nobody else using the device
-- can post as them, and signing back in brings every connection back. The server never sees a
-- network key or token, only this account key. Deleting the account deletes the key, so any sealed
-- copy left on a device can never be opened again.

create table if not exists public.connection_keys (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  key text not null check (char_length(key) = 44),
  created_at timestamptz not null default now()
);

alter table public.connection_keys enable row level security;
alter table public.connection_keys force row level security;
-- No policies and no grants: only open_media_connection_key() below reads or writes it.
revoke all on public.connection_keys from public, anon, authenticated;

comment on table public.connection_keys is 'Per-account key that seals network connections on the person''s devices (ADR 0049). Never a network key or token.';

create or replace function public.open_media_connection_key()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  found text;
begin
  if caller is null then
    raise exception 'Sign in to Open Media first.' using errcode = '42501';
  end if;
  -- Created once, on first use; two devices asking at once get the same key.
  insert into public.connection_keys (owner_id, key)
    values (caller, encode(extensions.gen_random_bytes(32), 'base64'))
    on conflict (owner_id) do nothing;
  select key into found from public.connection_keys where owner_id = caller;
  return found;
end;
$$;

revoke all on function public.open_media_connection_key() from public, anon;
grant execute on function public.open_media_connection_key() to authenticated;

comment on function public.open_media_connection_key()
  is 'The signed-in person''s connection key, created on first use (ADR 0049).';
