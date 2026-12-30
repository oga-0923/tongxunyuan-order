-- 店員向け。security invoker なので RLS がそのまま効く。加えて冒頭で店員か確認する。
create function assert_staff() returns void language plpgsql stable set search_path = public as $$
begin if not is_staff() then raise exception 'FORBIDDEN' using errcode='42501'; end if; end $$;

create function staff_board() returns jsonb language plpgsql stable set search_path = public as $$
begin
  perform assert_staff();
  return jsonb_build_object(
    'tables', (select jsonb_agg(jsonb_build_object('no',t.no,'code',t.code,'opened_at',s.opened_at,'total',
        (select coalesce(sum(total),0) from orders where session_id=s.id and status<>'cancelled')) order by t.no)
      from dining_tables t left join table_sessions s on s.table_no=t.no and s.ended_at is null),
    'calls', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'table_no',table_no,'kind',kind,'created_at',created_at) order by created_at),'[]') from service_calls where resolved_at is null),
    'orders', (select coalesce(jsonb_agg((to_jsonb(o) - 'device_id' - 'public_token' - 'client_request_id') || jsonb_build_object('items',order_lines_json(o.id),
        'restrictions',(select coalesce(jsonb_agg(jsonb_build_object('code',code,'note',note) order by code),'[]') from order_restrictions r where r.order_id=o.id)) order by o.created_at),'[]')
      from orders o left join table_sessions s on s.id=o.session_id
      where o.status<>'cancelled' and ((o.order_type='dine_in' and s.ended_at is null)
        or (o.order_type='takeout' and (o.status<>'served' or o.payment_status='unpaid')))));
end $$;

create function staff_set_status(p_order uuid, p_status order_status) returns jsonb language plpgsql set search_path = public as $$
declare o orders;
begin
  perform assert_staff();
  select * into o from orders where id=p_order for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_status='ready' and o.order_type<>'takeout' then raise exception 'BAD_REQUEST'; end if;
  if o.payment_status='paid' and p_status='cancelled' then raise exception 'ALREADY_PAID'; end if;
  update orders set status=p_status, needs_review=false, updated_at=now() where id=p_order;
  return '{"ok":true}';
end $$;

create function staff_review_order(p_order uuid) returns jsonb language plpgsql set search_path = public as $$
begin perform assert_staff(); update orders set needs_review=false, updated_at=now() where id=p_order; return '{"ok":true}'; end $$;

create function staff_pay_order(p_order uuid, p_method text default 'cash') returns jsonb language plpgsql set search_path = public as $$
declare o orders;
begin
  perform assert_staff();
  select * into o from orders where id=p_order for update;
  if not found or o.order_type<>'takeout' or o.status='cancelled' then raise exception 'BAD_REQUEST'; end if;
  if o.payment_status='paid' then raise exception 'ALREADY_PAID'; end if;
  insert into payments(order_id,amount,method) values (o.id,o.total,p_method);
  update orders set payment_status='paid', updated_at=now() where id=o.id;
  return '{"ok":true}';
end $$;

create function staff_open_table(p_no int) returns jsonb language plpgsql set search_path = public as $$
begin
  perform assert_staff();
  if exists(select 1 from table_sessions where table_no=p_no and ended_at is null) then raise exception 'ALREADY_OPEN'; end if;
  insert into table_sessions(table_no) values (p_no);
  return '{"ok":true}';
end $$;

-- 会計して卓を閉じる。以後、その回のトークンは使えない
create function staff_close_table(p_no int, p_method text default 'cash') returns jsonb language plpgsql set search_path = public as $$
declare s table_sessions; v int;
begin
  perform assert_staff();
  select * into s from table_sessions where table_no=p_no and ended_at is null for update;
  if not found then raise exception 'SESSION_CLOSED'; end if;
  select coalesce(sum(total),0) into v from orders where session_id=s.id and status<>'cancelled' and payment_status='unpaid';
  if v > 0 then insert into payments(session_id,amount,method) values (s.id,v,p_method); end if;
  update orders set payment_status='paid', status='served', needs_review=false, updated_at=now() where session_id=s.id and status<>'cancelled';
  update service_calls set resolved_at=now() where session_id=s.id and resolved_at is null;
  update table_sessions set ended_at=now() where id=s.id;
  return jsonb_build_object('total', v);
end $$;

create function staff_reissue_code(p_no int) returns jsonb language plpgsql set search_path = public as $$
begin perform assert_staff(); update dining_tables set code=replace(gen_random_uuid()::text,'-','') where no=p_no; return '{"ok":true}'; end $$;

create function staff_resolve_call(p_id uuid) returns jsonb language plpgsql set search_path = public as $$
begin perform assert_staff(); update service_calls set resolved_at=now() where id=p_id; return '{"ok":true}'; end $$;

create function staff_update_item(p_id text, p_patch jsonb) returns jsonb language plpgsql set search_path = public as $$
begin
  perform assert_staff();
  update menu_items set
    price = coalesce((p_patch->>'price')::int, price),
    is_sold_out = coalesce((p_patch->>'is_sold_out')::boolean, is_sold_out),
    is_active = coalesce((p_patch->>'is_active')::boolean, is_active),
    takeout_allowed = coalesce((p_patch->>'takeout_allowed')::boolean, takeout_allowed),
    image_path = case when p_patch ? 'image_path' then p_patch->>'image_path' else image_path end
  where id=p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  return '{"ok":true}';
end $$;

create function staff_checklist() returns jsonb language plpgsql stable set search_path = public as $$
begin
  perform assert_staff();
  return (select jsonb_agg(jsonb_build_object('code',q.code,'group',q.group_no,'answer',a.answer,'answered_at',a.answered_at) order by q.sort)
    from checklist_questions q left join checklist_answers a on a.question_code=q.code);
end $$;

-- 回答に応じて材料・タグを confirmed に更新する
create function staff_answer_checklist(p_code text, p_answer boolean) returns jsonb language plpgsql set search_path = public as $$
declare e jsonb;
begin
  perform assert_staff();
  insert into checklist_answers(question_code,answer) values (p_code,p_answer)
    on conflict (question_code) do update set answer=excluded.answer, answered_by=auth.uid(), answered_at=now();
  for e in select x from checklist_questions q, jsonb_array_elements(q.effects) x where q.code=p_code and (x->>'when')::boolean = p_answer loop
    if e->>'op'='link' then
      insert into menu_item_ingredients(item_id,ingredient_id,presence,verification,sort) values (e->>'item',e->>'ingredient',(e->>'presence')::presence,'confirmed',90)
        on conflict (item_id,ingredient_id) do update set presence=excluded.presence, verification='confirmed';
    elsif e->>'op'='tag' then
      insert into ingredient_tags values (e->>'ingredient',e->>'tag',(e->>'presence')::presence,'confirmed')
        on conflict (ingredient_id,tag_code) do update set presence=excluded.presence, verification='confirmed';
    elsif e->>'op'='modifier' then
      if (e->>'enabled')::boolean then insert into menu_item_modifiers values (e->>'item',e->>'modifier') on conflict do nothing;
      else delete from menu_item_modifiers where item_id=e->>'item' and modifier_code=e->>'modifier'; end if;
    end if;
  end loop;
  return '{"ok":true}';
end $$;

create function staff_set_item_ingredient(p_item text, p_ingredient text, p_presence presence) returns jsonb language plpgsql set search_path = public as $$
begin
  perform assert_staff();
  insert into menu_item_ingredients values (p_item,p_ingredient,p_presence,'confirmed',90)
    on conflict (item_id,ingredient_id) do update set presence=excluded.presence, verification='confirmed';
  return '{"ok":true}';
end $$;
create function staff_set_ingredient_tag(p_ingredient text, p_tag text, p_presence presence) returns jsonb language plpgsql set search_path = public as $$
begin
  perform assert_staff();
  insert into ingredient_tags values (p_ingredient,p_tag,p_presence,'confirmed')
    on conflict (ingredient_id,tag_code) do update set presence=excluded.presence, verification='confirmed';
  return '{"ok":true}';
end $$;
-- 「含む」と登録済みの行だけをまとめて確認済みにする。「可能性あり」は1件ずつ答えてもらう
create function staff_confirm_contains(p_kind text, p_id text) returns jsonb language plpgsql set search_path = public as $$
begin
  perform assert_staff();
  if p_kind='item' then update menu_item_ingredients set verification='confirmed' where item_id=p_id and presence='contains';
  elsif p_kind='ingredient' then update ingredient_tags set verification='confirmed' where ingredient_id=p_id and presence='contains';
  else raise exception 'BAD_REQUEST'; end if;
  return '{"ok":true}';
end $$;
create function staff_create_ingredient(p_names jsonb) returns jsonb language plpgsql set search_path = public as $$
declare v text := 'x_' || left(replace(gen_random_uuid()::text,'-',''),12);
begin
  perform assert_staff();
  if length(trim(coalesce(p_names->>'zh-TW',''))) = 0 then raise exception 'NAME_REQUIRED'; end if;
  insert into ingredients values (v);
  insert into ingredient_translations select v, key, left(value,80) from jsonb_each_text(p_names) where trim(value)<>'';
  return jsonb_build_object('id',v);
end $$;

create function staff_update_settings(p_patch jsonb) returns jsonb language plpgsql set search_path = public as $$
begin
  perform assert_staff();
  update store_settings set
    shop_name=coalesce(nullif(trim(p_patch->>'shop_name'),''),shop_name),
    open_time=coalesce((p_patch->>'open_time')::time,open_time), close_time=coalesce((p_patch->>'close_time')::time,close_time),
    last_order_time=coalesce((p_patch->>'last_order_time')::time,last_order_time),
    closed_weekdays=case when p_patch ? 'closed_weekdays' then array(select x::int from jsonb_array_elements_text(p_patch->'closed_weekdays') x) else closed_weekdays end,
    slot_minutes=coalesce((p_patch->>'slot_minutes')::int,slot_minutes), min_lead_minutes=coalesce((p_patch->>'min_lead_minutes')::int,min_lead_minutes),
    show_image_notice=coalesce((p_patch->>'show_image_notice')::boolean,show_image_notice), takeout_enabled=coalesce((p_patch->>'takeout_enabled')::boolean,takeout_enabled),
    retention_days=coalesce((p_patch->>'retention_days')::int,retention_days)
  where id=1;
  if (select not (open_time < last_order_time and last_order_time <= close_time) from store_settings) then raise exception 'BAD_HOURS'; end if;
  return '{"ok":true}';
end $$;
create function staff_set_closure(p_date date, p_closed boolean, p_reason text default '') returns jsonb language plpgsql set search_path = public as $$
begin
  perform assert_staff();
  if p_closed then insert into store_closures values (p_date,p_reason) on conflict (closed_on) do update set reason=excluded.reason;
  else delete from store_closures where closed_on=p_date; end if;
  return '{"ok":true}';
end $$;

create function staff_report(p_from date, p_to date) returns jsonb language plpgsql stable set search_path = public as $$
begin
  perform assert_staff();
  return jsonb_build_object(
    'days',(select coalesce(jsonb_agg(d order by d->>'date' desc),'[]') from (select jsonb_build_object('date',business_date,'orders',count(*),'total',sum(total),
        'paid',coalesce(sum(total) filter (where payment_status='paid'),0),'dine_in',coalesce(sum(total) filter (where order_type='dine_in'),0),'takeout',coalesce(sum(total) filter (where order_type='takeout'),0)) d
      from orders where status<>'cancelled' and business_date between p_from and p_to group by business_date) q),
    'items',(select coalesce(jsonb_agg(d order by (d->>'amount')::int desc),'[]') from (select jsonb_build_object('item_id',i.item_id,'qty',sum(i.qty),'amount',sum(i.qty*i.unit_price)) d
      from order_items i join orders o on o.id=i.order_id where o.status<>'cancelled' and o.business_date between p_from and p_to group by i.item_id) q));
end $$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and (proname like 'staff\_%' or proname='assert_staff') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
