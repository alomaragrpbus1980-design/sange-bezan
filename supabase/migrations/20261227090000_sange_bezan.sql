-- Sange bezan: one row per page or box, and one private place for files.
-- Every rule here is enforced by the database, whatever the web page does.

create table public.docs (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null check (char_length(id) between 1 and 200),
  data       jsonb       not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1000000),
  rev        bigint      not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index docs_changed on public.docs (user_id, updated_at, id);

-- The database sets the owner, the version number and the time. The page cannot choose them.
create function public.docs_stamp() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.rev := 1;
  else
    new.user_id := old.user_id;
    new.id := old.id;
    new.rev := old.rev + 1;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke all on function public.docs_stamp() from public, anon, authenticated;
create trigger docs_stamp before insert or update on public.docs
  for each row execute function public.docs_stamp();

alter table public.docs enable row level security;
alter table public.docs force row level security;

-- Nobody without a login. With a login: read, add and change only. Deleting is a mark inside the row.
revoke all on public.docs from public, anon, authenticated;
grant select on public.docs to authenticated;
grant insert (id, data) on public.docs to authenticated;
grant update (data) on public.docs to authenticated;

create policy "read own rows" on public.docs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "add own rows" on public.docs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "change own rows" on public.docs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Cheque photos and bank statements: a private bucket, one folder for each account.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 8388608, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif', 'application/pdf', 'text/csv',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "sange bezan read own files" on storage.objects for select to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "sange bezan add own files" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "sange bezan remove own files" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
