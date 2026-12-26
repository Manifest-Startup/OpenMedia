begin;

select plan(8);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'alice@example.test', '', now(), now(), now()),
  ('20000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'bob@example.test', '', now(), now(), now());

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);

select set_config('test.account', public.open_media_save_mail_account('alice@example.test', 'imap', 'imap.example.test', 993, true, 'alice', 'old', 'smtp.example.test', 587, 'starttls')::text, true);

select ok(public.open_media_set_mail_status(current_setting('test.account')::uuid, 'error'), 'a refused sign-in marks the mailbox');
select is((select status from public.open_media_list_mail_accounts()), 'error', 'the list says the mailbox stopped working');
select ok(not public.open_media_set_mail_status(current_setting('test.account')::uuid, 'error'), 'marking it again changes nothing');

select is(
  public.open_media_save_mail_account('Alice@example.test', 'imap', 'imap.example.test', 993, true, 'alice', 'new', 'smtp.example.test', 587, 'starttls'),
  current_setting('test.account')::uuid,
  'connecting the same address again repairs the same mailbox'
);
select is((select count(*) from public.open_media_list_mail_accounts()), 1::bigint, 'and adds no second one');
select is(
  (select encrypted_secret || ' ' || status from public.open_media_get_mail_account(current_setting('test.account')::uuid)),
  'new connected',
  'with the new password, connected again'
);

select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000002', true);
select ok(not public.open_media_set_mail_status(current_setting('test.account')::uuid, 'error'), 'nobody else can mark it');
select isnt(
  public.open_media_save_mail_account('alice@example.test', 'imap', 'imap.example.test', 993, true, 'alice', 'bobs'),
  current_setting('test.account')::uuid,
  'another person saving the same address never touches it'
);

select * from finish();
rollback;
