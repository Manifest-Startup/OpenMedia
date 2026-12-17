begin;

select plan(8);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('c1000000-0000-0000-0000-0000000000d1', 'authenticated', 'authenticated', 'vault-a@example.test', '', now(), now(), now()),
  ('c2000000-0000-0000-0000-0000000000d2', 'authenticated', 'authenticated', 'vault-b@example.test', '', now(), now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
create temporary table first_key on commit drop as select public.open_media_connection_key() as key;
select is(length(decode((select key from first_key), 'base64')), 32, 'the key is 32 random bytes');
select is(public.open_media_connection_key(), (select key from first_key), 'asking again returns the same key');
select throws_ok($$ select * from public.connection_keys $$, '42501', null, 'the table itself is not readable');

select set_config('request.jwt.claims', '{"sub":"c2000000-0000-0000-0000-0000000000d2","role":"authenticated"}', true);
select isnt(public.open_media_connection_key(), (select key from first_key), 'each account has its own key');

reset role;
set local role anon;
select throws_ok($$ select public.open_media_connection_key() $$, '42501', null, 'signed-out callers get nothing');

reset role;
select is((select count(*)::int from public.connection_keys), 2, 'one key per account');
delete from auth.users where id = 'c1000000-0000-0000-0000-0000000000d1';
select is((select count(*)::int from public.connection_keys where owner_id = 'c1000000-0000-0000-0000-0000000000d1'), 0, 'deleting the account deletes its key');
select is((select count(*)::int from information_schema.routine_privileges where routine_name = 'open_media_connection_key' and grantee = 'anon'), 0, 'anon has no grant');

select * from finish();
rollback;
