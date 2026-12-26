-- Reconnecting a mailbox repairs it in place, and a mailbox whose sign-in stopped working says so.
--
-- Before this, connecting an address again (the way to give a new app password) inserted a second
-- mailbox beside the broken one, and nothing ever set status 'error'. Same signatures, additive.

create or replace function public.open_media_save_mail_account(
  p_email text,
  p_protocol text,
  p_host text,
  p_port integer,
  p_secure boolean,
  p_username text,
  p_encrypted_secret text,
  p_smtp_host text default null,
  p_smtp_port integer default null,
  p_smtp_security text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_account_id uuid;
begin
  if v_user_id is null then
    raise exception 'A valid Open Media session is required.' using errcode = '42501';
  end if;

  -- Two saves of one address at once (a double tap) must not both insert.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text || ':' || lower(p_email) || ':' || p_protocol, 0));

  update private.mail_accounts as account
  set email = p_email, host = p_host, port = p_port, secure = p_secure, username = p_username,
      encrypted_secret = p_encrypted_secret, status = 'connected',
      smtp_host = nullif(p_smtp_host, ''), smtp_port = p_smtp_port, smtp_security = nullif(p_smtp_security, ''),
      updated_at = now()
  where account.id = (
    select existing.id
    from private.mail_accounts as existing
    where existing.user_id = v_user_id
      and lower(existing.email) = lower(p_email)
      and existing.protocol = p_protocol
    order by existing.created_at desc
    limit 1
  )
  returning account.id into v_account_id;

  if v_account_id is null then
    insert into private.mail_accounts (
      user_id, email, protocol, host, port, secure, username, encrypted_secret, status,
      smtp_host, smtp_port, smtp_security
    ) values (
      v_user_id, p_email, p_protocol, p_host, p_port, p_secure, p_username, p_encrypted_secret, 'connected',
      nullif(p_smtp_host, ''), p_smtp_port, nullif(p_smtp_security, '')
    )
    returning id into v_account_id;
  end if;

  return v_account_id;
end;
$$;

-- The mail service records whether the saved sign-in still works.
create or replace function public.open_media_set_mail_status(p_account_id uuid, p_status text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'A valid Open Media session is required.' using errcode = '42501';
  end if;

  update private.mail_accounts as account
  set status = p_status, updated_at = now()
  where account.id = p_account_id
    and account.user_id = v_user_id
    and account.status is distinct from p_status;
  return found;
end;
$$;

revoke all on function public.open_media_set_mail_status(uuid, text) from public, anon;
grant execute on function public.open_media_set_mail_status(uuid, text) to authenticated;

comment on function public.open_media_set_mail_status(uuid, text)
  is 'Marks one of the authenticated Open Media user''s mailboxes as connected or error (its saved sign-in was refused).';
