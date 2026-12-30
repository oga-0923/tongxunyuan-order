-- RLS: お客様(anon)はDBへ直接アクセスできない。店員(staff_profiles 登録者)だけが許可される。
create function is_staff() returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from staff_profiles where user_id = auth.uid()) $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on function is_staff() to authenticated, service_role;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
  -- 店員が読み書きできる表
  foreach t in array array['store_settings','store_closures','menu_items','menu_item_ingredients','menu_item_tags',
    'ingredients','ingredient_translations','ingredient_tags','menu_item_modifiers','checklist_answers',
    'dining_tables','table_sessions','orders','payments','service_calls'] loop
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('create policy staff_all on %I for all to authenticated using (is_staff()) with check (is_staff())', t);
  end loop;
  -- 店員が読むだけの表
  foreach t in array array['categories','menu_item_translations','dietary_tags','modifiers','checklist_questions',
    'order_items','order_item_modifiers','order_restrictions','audit_logs'] loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy staff_read on %I for select to authenticated using (is_staff())', t);
  end loop;
end $$;
-- 店員権限の付与は service_role だけ。本人の行は読める
grant select on staff_profiles to authenticated;
create policy own_profile on staff_profiles for select to authenticated using (user_id = auth.uid());

create function write_audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into audit_logs(actor, table_name, action, old_row, new_row)
  values (auth.uid(), tg_table_name, tg_op,
    case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['store_settings','menu_items','menu_item_ingredients','menu_item_tags','ingredient_tags','checklist_answers'] loop
    execute format('create trigger audit after insert or update or delete on %I for each row execute function write_audit()', t);
  end loop;
end $$;

-- Realtime(店員だけが RLS を通して受信)
alter publication supabase_realtime add table orders, service_calls, table_sessions;

-- 画像: 閲覧は公開、書き込みはサーバー(service_role)のみ
insert into storage.buckets(id, name, public) values ('menu-images','menu-images', true) on conflict (id) do nothing;
