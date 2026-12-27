-- Run after the migration, with two accounts in auth.users. Everything is rolled back.
begin;
select id as a from auth.users order by id limit 1 \gset
select id as b from auth.users order by id offset 1 limit 1 \gset
create function pg_temp.fails(q text) returns text language plpgsql as $$ declare n bigint; begin execute q; get diagnostics n = row_count; return case when n = 0 then 'blocked' else 'ALLOWED' end; exception when others then return 'blocked'; end $$;
create function pg_temp.sees(q text) returns bigint language plpgsql as $$ declare n bigint; begin execute q into n; return n; end $$;
create function pg_temp.many() returns boolean language plpgsql as $$ begin for i in 1..299 loop insert into storage.objects(bucket_id,name) values ('files', auth.uid()::text || '/many' || i); end loop; return true; end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'a', 'role', 'authenticated')::text, true) \g /dev/null
insert into public.docs (id, data) values ('t-cash', '{"v":1}');
insert into storage.objects (bucket_id, name) values ('files', :'a' || '/one');
select 'own row, version 1' as test, case when rev = 1 and user_id::text = :'a' then 'ok' else 'FAIL' end from public.docs where id = 't-cash';
update public.docs set data = '{"v":2}' where id = 't-cash';
select 'version goes up' as test, case when rev = 2 then 'ok' else 'FAIL' end from public.docs where id = 't-cash';
select 'earlier version kept' as test, case when data = '{"v":1}' then 'ok' else 'FAIL' end from public.docs_old where id = 't-cash';
update public.docs set data = '{"v":2,"w":1}' where id = 't-cash';
select 'only added: not kept again' as test, case when count(*) = 1 then 'ok' else 'FAIL' end from public.docs_old where id = 't-cash';
update public.docs set data = '{"v":3,"w":1}' where id = 't-cash';
select 'changed: kept' as test, case when count(*) = 2 then 'ok' else 'FAIL' end from public.docs_old where id = 't-cash';
select 'everything at one moment' as test, case when (select data from public.docs_at((select saved_at from public.docs_old where rev = 1 and id = 't-cash')) where id = 't-cash') = '{"v":1}' then 'ok' else 'FAIL' end;
select 'change an earlier version' as test, pg_temp.fails('update public.docs_old set data = ''{}''');
select 'delete earlier versions' as test, pg_temp.fails('delete from public.docs_old');
select 'write a false version' as test, pg_temp.fails(format('insert into public.docs_old values (%L,''x'',1,''{}'',now(),now())', :'a'));
select 'choose the owner' as test, pg_temp.fails(format('insert into public.docs(user_id,id,data) values (%L,''x'',''{}'')', :'b'));
select 'give a row away' as test, pg_temp.fails(format('update public.docs set user_id=%L', :'b'));
select 'fake the version' as test, pg_temp.fails('update public.docs set rev=99');
select 'delete rows' as test, pg_temp.fails('delete from public.docs');
select 'empty the table' as test, pg_temp.fails('truncate public.docs');
select 'too big' as test, pg_temp.fails($q$insert into public.docs(id,data) values ('big', jsonb_build_object('x', repeat('a',1000001)))$q$);
select 'put a file in another folder' as test, pg_temp.fails(format('insert into storage.objects(bucket_id,name) values (''files'',%L)', :'b' || '/x'));
select 'put a file outside a folder' as test, pg_temp.fails('insert into storage.objects(bucket_id,name) values (''files'',''x'')');
select 'fill the database' as test, pg_temp.fails($q$insert into public.docs(id,data) select 'f'||g, jsonb_build_object('x', (select string_agg(md5(random()::text||g||i), '') from generate_series(1,29000) i)) from generate_series(1,60) g$q$);
select pg_temp.many() \g /dev/null
select 'fill the file space' as test, pg_temp.fails(format('insert into storage.objects(bucket_id,name) values (''files'',%L)', :'a' || '/more'));
select set_config('request.jwt.claims', json_build_object('sub', :'b', 'role', 'authenticated')::text, true) \g /dev/null
select 'other account sees rows' as test, case when pg_temp.sees('select count(*) from public.docs where id = ''t-cash''') = 0 then 'blocked' else 'ALLOWED' end;
select 'other account sees earlier versions' as test, case when pg_temp.sees('select count(*) from public.docs_old where id = ''t-cash''') + pg_temp.sees('select count(*) from public.docs_at(now() + interval ''1 day'') where id = ''t-cash''') = 0 then 'blocked' else 'ALLOWED' end;
select 'other account changes rows' as test, pg_temp.fails('update public.docs set data=''{}'' where id = ''t-cash''');
select 'other account sees files' as test, case when pg_temp.sees(format('select count(*) from storage.objects where name = %L', :'a' || '/one')) = 0 then 'blocked' else 'ALLOWED' end;
select 'other account removes files' as test, pg_temp.fails(format('delete from storage.objects where name = %L', :'a' || '/one'));
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true) \g /dev/null
select 'no login reads rows' as test, pg_temp.fails('select 1 from public.docs');
select 'no login reads earlier versions' as test, pg_temp.fails('select 1 from public.docs_old');
select 'no login asks for a moment' as test, pg_temp.fails('select 1 from public.docs_at(now())');
select 'no login adds rows' as test, pg_temp.fails('insert into public.docs(id,data) values (''z'',''{}'')');
select 'no login sees files' as test, case when pg_temp.sees('select count(*) from storage.objects where bucket_id = ''files''') = 0 then 'blocked' else 'ALLOWED' end;
rollback;
