-- お客様向け。Next.js サーバー(service_role)からだけ呼べる。

create function get_menu() returns jsonb language sql stable security definer set search_path = public as $$
select jsonb_build_object(
  'settings', (select to_jsonb(s) - 'id' from store_settings s),
  'closures', (select coalesce(jsonb_agg(closed_on order by closed_on),'[]') from store_closures where closed_on >= current_date - 1),
  'categories', (select jsonb_agg(id order by sort) from categories),
  'ingredients', (select jsonb_object_agg(i.id, jsonb_build_object(
      'names', (select coalesce(jsonb_object_agg(locale,name),'{}') from ingredient_translations t where t.ingredient_id=i.id),
      'tags', (select coalesce(jsonb_agg(jsonb_build_object('tag',tag_code,'presence',presence,'verification',verification)),'[]') from ingredient_tags t where t.ingredient_id=i.id)
    )) from ingredients i),
  'items', (select jsonb_agg(to_jsonb(m) || jsonb_build_object(
      't', (select jsonb_object_agg(locale, jsonb_build_object('name',name,'catchphrase',catchphrase,'description',description)) from menu_item_translations t where t.item_id=m.id),
      'ingredients', (select coalesce(jsonb_agg(jsonb_build_object('id',ingredient_id,'presence',presence,'verification',verification) order by sort, ingredient_id),'[]') from menu_item_ingredients t where t.item_id=m.id),
      'tags', (select coalesce(jsonb_agg(jsonb_build_object('tag',tag_code,'presence',presence,'verification',verification)),'[]') from menu_item_tags t where t.item_id=m.id),
      'modifiers', (select coalesce(jsonb_agg(jsonb_build_object('code',code,'group',exclusive_group) order by sort),'[]') from menu_item_modifiers t join modifiers x on x.code=t.modifier_code where t.item_id=m.id)
    ) order by m.sort) from menu_items m)
) $$;

create function resolve_table_code(p_code text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('table_no', t.no, 'token', s.token)
  from dining_tables t left join table_sessions s on s.table_no = t.no and s.ended_at is null where t.code = p_code $$;

create function get_table_session(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('table_no', table_no, 'opened_at', opened_at) from table_sessions where token = p_token and ended_at is null $$;

-- 受け取り時刻の検証。営業日・ラストオーダー・準備時間・刻みを確認する
create function check_pickup(p_mode text, p_at timestamptz, p_now timestamptz) returns void language plpgsql stable security definer set search_path = public as $$
declare s store_settings; l timestamp := p_now at time zone 'Asia/Taipei'; a timestamp := p_at at time zone 'Asia/Taipei';
begin
  select * into s from store_settings;
  if not s.takeout_enabled then raise exception 'TAKEOUT_DISABLED'; end if;
  if extract(dow from l)::int = any(s.closed_weekdays) or exists(select 1 from store_closures where closed_on = l::date) then raise exception 'CLOSED_DAY'; end if;
  if l::time > s.last_order_time then raise exception 'AFTER_LAST_ORDER'; end if;
  if p_mode = 'asap' then
    if l::time < s.open_time then raise exception 'BEFORE_OPEN'; end if;
  elsif p_mode = 'scheduled' then
    if p_at is null or a::date <> l::date or a::time < s.open_time or a::time > s.last_order_time
      or p_at < p_now + make_interval(mins => s.min_lead_minutes)
      or extract(second from a) <> 0
      or mod((extract(hour from a)*60 + extract(minute from a))::int, s.slot_minutes) <> 0
    then raise exception 'INVALID_PICKUP_TIME'; end if;
  else raise exception 'INVALID_PICKUP_TIME'; end if;
end $$;

create function insert_order_lines(p_order uuid, p_items jsonb, p_restrictions jsonb, p_takeout boolean) returns int
language plpgsql security definer set search_path = public as $$
declare l jsonb; m menu_items; v_qty int; v_total int := 0; v_line uuid; v_sum int; i int := 0;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then raise exception 'EMPTY_CART'; end if;
  for l in select * from jsonb_array_elements(p_items) loop
    select * into m from menu_items where id = l->>'item_id' and is_active for share;
    if not found then raise exception 'ITEM_NOT_FOUND'; end if;
    if m.is_sold_out then raise exception 'SOLD_OUT:%', m.id; end if;
    if p_takeout and not m.takeout_allowed then raise exception 'NO_TAKEOUT:%', m.id; end if;
    v_qty := (l->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 99 then raise exception 'BAD_QTY:%', m.id; end if;
    -- 備考違いで行が分かれていても、同じ品の合計で最低数を判定する
    select sum((x->>'qty')::int) into v_sum from jsonb_array_elements(p_items) x where x->>'item_id' = m.id;
    if v_sum < m.min_qty then raise exception 'MIN_QTY:%', m.id; end if;
    insert into order_items(order_id,item_id,names,unit_price,qty,note,conflicts,tags,sort)
    values (p_order, m.id, (select jsonb_object_agg(locale,name) from menu_item_translations where item_id=m.id),
      m.price, v_qty, left(coalesce(l->>'note',''),200), coalesce(l->'conflicts','[]'), coalesce(l->'tags','[]'), i) returning id into v_line;
    i := i + 1;
    insert into order_item_modifiers select distinct v_line, x from jsonb_array_elements_text(coalesce(l->'modifiers','[]')) x
      where exists (select 1 from menu_item_modifiers mm where mm.item_id=m.id and mm.modifier_code=x);
    v_total := v_total + m.price * v_qty;
  end loop;
  insert into order_restrictions select p_order, left(r->>'code',40), left(coalesce(r->>'note',''),200)
    from jsonb_array_elements(coalesce(p_restrictions,'[]')) r on conflict do nothing;
  update orders set total = v_total where id = p_order;
  return v_total;
end $$;

create function place_dine_in_order(p_token text, p_request_id uuid, p_device text, p_items jsonb, p_restrictions jsonb, p_locale text, p_note text, p_now timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public as $$
declare s table_sessions; o orders;
begin
  select * into s from table_sessions where token = p_token and ended_at is null for update;
  if not found then raise exception 'SESSION_CLOSED'; end if;
  select * into o from orders where client_request_id = p_request_id;
  if found then
    if o.session_id is distinct from s.id then raise exception 'BAD_REQUEST'; end if;
    return jsonb_build_object('id', o.id, 'total', o.total);
  end if;
  if (select count(*) from orders where session_id = s.id and created_at > p_now - interval '1 minute') >= 6 then raise exception 'TOO_MANY'; end if;
  insert into orders(order_type,source,session_id,table_no,client_request_id,business_date,device_id,needs_review,locale,note,created_at)
  values ('dine_in','table',s.id,s.table_no,p_request_id,(p_now at time zone 'Asia/Taipei')::date,p_device,
    not exists(select 1 from orders where session_id=s.id and device_id=p_device), p_locale, left(coalesce(p_note,''),300), p_now) returning * into o;
  o.total := insert_order_lines(o.id, p_items, p_restrictions, false);
  return jsonb_build_object('id', o.id, 'total', o.total);
end $$;

create function place_takeout_order(p_source text, p_request_id uuid, p_name text, p_phone text, p_mode text, p_at timestamptz,
  p_bag boolean, p_utensils boolean, p_items jsonb, p_restrictions jsonb, p_locale text, p_note text, p_now timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders; d date := (p_now at time zone 'Asia/Taipei')::date; n int; v_phone text := nullif(regexp_replace(coalesce(p_phone,''),'[^0-9+]','','g'),'');
begin
  if p_source not in ('kiosk','phone') then raise exception 'BAD_REQUEST'; end if;
  select * into o from orders where client_request_id = p_request_id;
  if found then return jsonb_build_object('id',o.id,'total',o.total,'pickup_no',o.pickup_no,'token',o.public_token); end if;
  if length(trim(coalesce(p_name,''))) = 0 then raise exception 'NAME_REQUIRED'; end if;
  if p_source = 'phone' and v_phone is null then raise exception 'PHONE_REQUIRED'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9]{8,15}$' then raise exception 'PHONE_INVALID'; end if;
  perform check_pickup(p_mode, p_at, p_now);
  if p_source = 'phone' and (select count(*) from orders where customer_phone = v_phone and business_date = d and status in ('new','cooking','ready')) >= 3 then raise exception 'TOO_MANY'; end if;
  if p_source = 'phone' and (select count(*) from orders where source = 'phone' and created_at > p_now - interval '5 minutes') >= 30 then raise exception 'TOO_MANY'; end if;
  insert into pickup_counters values (d, 1) on conflict (business_date) do update set last_no = pickup_counters.last_no + 1 returning last_no into n;
  insert into orders(order_type,source,pickup_no,client_request_id,business_date,customer_name,customer_phone,pickup_mode,pickup_at,need_bag,need_utensils,needs_review,locale,note,created_at)
  values ('takeout',p_source,n,p_request_id,d,left(trim(p_name),40),v_phone,p_mode,case when p_mode='scheduled' then p_at end,
    coalesce(p_bag,false),coalesce(p_utensils,false),p_source='phone',p_locale,left(coalesce(p_note,''),300),p_now) returning * into o;
  o.total := insert_order_lines(o.id, p_items, p_restrictions, true);
  return jsonb_build_object('id',o.id,'total',o.total,'pickup_no',n,'token',o.public_token);
end $$;

create function order_lines_json(p_order uuid) returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'item_id',i.item_id,'names',i.names,'unit_price',i.unit_price,'qty',i.qty,'note',i.note,
    'conflicts',i.conflicts,'modifiers',(select coalesce(jsonb_agg(modifier_code),'[]') from order_item_modifiers m where m.order_item_id=i.id)) order by i.sort),'[]')
  from order_items i where i.order_id = p_order $$;

create function get_session_orders(p_token text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s table_sessions;
begin
  select * into s from table_sessions where token = p_token and ended_at is null;
  if not found then raise exception 'SESSION_CLOSED'; end if;
  return jsonb_build_object('table_no', s.table_no,
    'total', (select coalesce(sum(total),0) from orders where session_id=s.id and status<>'cancelled'),
    'calls', (select coalesce(jsonb_agg(kind),'[]') from service_calls where session_id=s.id and resolved_at is null),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'status',status,'payment_status',payment_status,'total',total,'created_at',created_at,'items',order_lines_json(id)) order by created_at),'[]') from orders where session_id=s.id));
end $$;

create function create_service_call(p_token text, p_kind text) returns jsonb language plpgsql security definer set search_path = public as $$
declare s table_sessions;
begin
  select * into s from table_sessions where token = p_token and ended_at is null;
  if not found then raise exception 'SESSION_CLOSED'; end if;
  insert into service_calls(session_id,table_no,kind) values (s.id,s.table_no,p_kind) on conflict do nothing;
  return '{"ok":true}';
end $$;

create function get_takeout_status(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('pickup_no',pickup_no,'status',status,'payment_status',payment_status,'total',total,'pickup_mode',pickup_mode,'pickup_at',pickup_at,
    'created_at',created_at,'items',order_lines_json(id)) from orders where public_token = p_token and order_type='takeout' $$;

create function get_pickup_display(p_now timestamptz default now()) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ready', coalesce(jsonb_agg(pickup_no order by updated_at desc) filter (where status='ready'),'[]'),
    'cooking', coalesce(jsonb_agg(pickup_no order by pickup_no) filter (where status in ('new','cooking')),'[]'))
  from orders where order_type='takeout' and business_date=(p_now at time zone 'Asia/Taipei')::date $$;

-- 保存期間を過ぎた氏名・電話・制限の申告を消す
create function purge_personal_data(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare c date := (p_now at time zone 'Asia/Taipei')::date - (select retention_days from store_settings); n int;
begin
  delete from order_restrictions r using orders o where o.id=r.order_id and o.business_date < c;
  update order_items i set conflicts='[]', note='' from orders o where o.id=i.order_id and o.business_date < c;
  update orders set customer_name=null, customer_phone=null, note='', device_id=null where business_date < c and (customer_name is not null or customer_phone is not null or note<>'' or device_id is not null);
  get diagnostics n = row_count; return n;
end $$;

do $$ declare f text; begin
  foreach f in array array['get_menu()','resolve_table_code(text)','get_table_session(text)','check_pickup(text,timestamptz,timestamptz)','insert_order_lines(uuid,jsonb,jsonb,boolean)',
    'place_dine_in_order(text,uuid,text,jsonb,jsonb,text,text,timestamptz)','place_takeout_order(text,uuid,text,text,text,timestamptz,boolean,boolean,jsonb,jsonb,text,text,timestamptz)',
    'get_session_orders(text)','create_service_call(text,text)','get_takeout_status(text)','get_pickup_display(timestamptz)','purge_personal_data(timestamptz)','order_lines_json(uuid)','write_audit()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant execute on function order_lines_json(uuid) to authenticated;
