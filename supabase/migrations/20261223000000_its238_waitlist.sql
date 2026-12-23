-- ITS-238: the shadowbx.io email waitlist.
--
-- Written only by the `waitlist` edge function through join_waitlist(). Nothing is readable or
-- writable with a public or signed-in key: RLS is on with no policies, and grants are revoked.

create table public.waitlist_signups (
  id bigint generated always as identity primary key,
  email text not null,
  -- The words the person agreed to, kept as the record of consent.
  consent_text text not null,
  created_at timestamptz not null default now(),
  unsubscribed_at timestamptz,
  constraint waitlist_signups_email_format
    check (email = lower(email) and length(email) <= 254 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  constraint waitlist_signups_email_key unique (email)
);

comment on table public.waitlist_signups is
  'Emails collected on shadowbx.io for the launch announcement only (ITS-238).';

-- Serves the hourly cap in join_waitlist().
create index waitlist_signups_created_at_idx on public.waitlist_signups (created_at);

alter table public.waitlist_signups enable row level security;
revoke all on public.waitlist_signups from anon, authenticated;

-- Adds an email, or re-subscribes one that had left. Says nothing about whether the address was
-- already there, so the form can't be used to look people up. Caps new rows per hour across
-- everyone, which bounds what a script can write.
create function public.join_waitlist(p_email text, p_consent_text text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
begin
  update public.waitlist_signups
  set unsubscribed_at = null, consent_text = p_consent_text
  where email = v_email;
  if found then
    return;
  end if;

  if (select count(*) from public.waitlist_signups where created_at > now() - interval '1 hour') >= 500 then
    raise exception 'waitlist_busy' using errcode = 'P0001';
  end if;

  insert into public.waitlist_signups (email, consent_text)
  values (v_email, p_consent_text)
  on conflict (email) do nothing;
end;
$$;

revoke all on function public.join_waitlist(text, text) from public, anon, authenticated;
grant execute on function public.join_waitlist(text, text) to service_role;
