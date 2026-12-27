-- Earlier versions of every page, so a mistake can be undone later. Only adds; no saved row is changed.
-- The page can read its own versions. Only the database writes or removes them.

create table public.docs_old (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  id         text        not null,
  rev        bigint      not null,
  data       jsonb       not null,
  saved_at   timestamptz not null, -- when this version was written
  changed_at timestamptz not null default clock_timestamp(), -- when it was replaced
  primary key (user_id, id, rev)
);
create index docs_old_changed on public.docs_old (user_id, changed_at desc);

alter table public.docs_old enable row level security;
revoke all on public.docs_old from public, anon, authenticated;
grant select on public.docs_old to authenticated;
create policy "read own earlier versions" on public.docs_old for select to authenticated
  using ((select auth.uid()) = user_id);

create function sange_private.docs_keep() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last timestamptz;
  adds boolean := octet_length(new.data::text) >= octet_length(old.data::text)
                  and (new.data - 't' - 'tab') @> (old.data - 't' - 'tab');
  gap interval := case when adds then interval '10 minutes'
                       when octet_length(old.data::text) > 20000 then interval '15 seconds' else interval '0' end;
begin
  select max(h.changed_at) into last from public.docs_old h where h.user_id = old.user_id and h.id = old.id;
  -- Something only added: one version in 10 minutes is enough. Something changed or removed: always,
  -- except while typing in a very big page.
  if last > clock_timestamp() - gap then
    return null;
  end if;
  -- The free database holds 500 MB. The numbers of today always come first.
  if pg_catalog.pg_database_size(pg_catalog.current_database()) > 400000000 then return null; end if;

  insert into public.docs_old (user_id, id, rev, data, saved_at)
  values (old.user_id, old.id, old.rev, old.data, old.updated_at) on conflict do nothing;

  -- Two days: every version. After that the first one and the last one of each day, for 400 days.
  delete from public.docs_old h
   where h.user_id = old.user_id and h.id = old.id and h.changed_at < now() - interval '2 days'
     and (h.changed_at < now() - interval '400 days' or h.rev > 1 and exists (
       select 1 from public.docs_old n where n.user_id = h.user_id and n.id = h.id and n.rev > h.rev
          and (n.saved_at at time zone 'Asia/Dubai')::date = (h.saved_at at time zone 'Asia/Dubai')::date));
  delete from public.docs_old h
   where h.user_id = old.user_id and h.id = old.id and h.rev > 1 and h.rev <= (
     select x.rev from public.docs_old x where x.user_id = old.user_id and x.id = old.id order by x.rev desc offset 400 limit 1);
  -- 40 MB of versions for one account; the oldest go first.
  if random() < 0.1 then
    delete from public.docs_old h using (
      select o.id, o.rev, sum(pg_column_size(o.data)) over (order by o.changed_at desc, o.id, o.rev) as size
        from public.docs_old o where o.user_id = old.user_id) s
     where h.user_id = old.user_id and h.id = s.id and h.rev = s.rev and s.size > 40000000;
  end if;
  return null;
exception when others then
  raise warning 'version not kept: %', sqlerrm; -- saving the page itself must never fail because of this
  return null;
end $$;
revoke all on function sange_private.docs_keep() from public, anon, authenticated;
create trigger docs_keep after update on public.docs
  for each row when (old.data is distinct from new.data) execute function sange_private.docs_keep();

-- Everything as it was at one moment. Runs with the rights of the caller, so only the own rows.
create function public.docs_at(moment timestamptz) returns table (id text, data jsonb, saved_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select distinct on (v.id) v.id, v.data, v.saved_at from (
    select d.id, d.data, d.updated_at as saved_at from public.docs d where d.user_id = (select auth.uid())
    union all
    select h.id, h.data, h.saved_at from public.docs_old h where h.user_id = (select auth.uid())
  ) v where v.saved_at <= moment order by v.id, v.saved_at desc
$$;
revoke all on function public.docs_at(timestamptz) from public, anon;
grant execute on function public.docs_at(timestamptz) to authenticated;
