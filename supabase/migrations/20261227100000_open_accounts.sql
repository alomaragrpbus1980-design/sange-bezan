-- Anybody can make an account now, so each account gets its own share of the free space.
-- One account can hold 20,000 rows and about 30 MB of pages, and 300 files or about 150 MB of photos.

create schema if not exists sange_private;
revoke all on schema sange_private from public, anon;
grant usage on schema sange_private to authenticated;

create function sange_private.docs_room() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare n bigint; size bigint;
begin
  if tg_op = 'UPDATE' and octet_length(new.data::text) <= octet_length(old.data::text) then
    return new;
  end if;
  select count(*), coalesce(sum(pg_column_size(d.data)), 0) into n, size
    from public.docs d where d.user_id = new.user_id;
  if size + pg_column_size(new.data) > 30000000 or (tg_op = 'INSERT' and n >= 20000) then
    raise exception 'account is full' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function sange_private.docs_room() from public, anon, authenticated;
create trigger docs_room before insert or update on public.docs
  for each row execute function sange_private.docs_room();

-- Looks only at the files of the account that asks.
create function sange_private.files_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 300 and coalesce(sum((o.metadata ->> 'size')::bigint), 0) < 150000000
    from storage.objects o
   where o.bucket_id = 'files' and (storage.foldername(o.name))[1] = (select auth.uid())::text
$$;
revoke all on function sange_private.files_room() from public, anon;
grant execute on function sange_private.files_room() to authenticated;

alter policy "sange bezan add own files" on storage.objects
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select sange_private.files_room()));
