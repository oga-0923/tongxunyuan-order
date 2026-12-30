-- 瞳薰緣美食坊 テーブル定義
create type presence as enum ('contains','may_contain','unknown','not_contains');
create type verification as enum ('estimated','confirmed');
create type order_status as enum ('new','cooking','ready','served','cancelled');
create type order_type as enum ('dine_in','takeout');

create table staff_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table store_settings (
  id int primary key default 1 check (id = 1),
  shop_name text not null,
  address text not null default '',
  phone text not null default '',
  open_time time not null default '10:30',
  close_time time not null default '23:00',
  last_order_time time not null default '22:30',
  closed_weekdays int[] not null default '{6}',       -- 0=日 … 6=土
  slot_minutes int not null default 15 check (slot_minutes between 5 and 60),
  min_lead_minutes int not null default 20 check (min_lead_minutes between 0 and 240),
  show_image_notice boolean not null default true,
  retention_days int not null default 30 check (retention_days between 1 and 365),
  takeout_enabled boolean not null default true
);
create table store_closures (closed_on date primary key, reason text not null default '');

create table categories (id text primary key, sort int not null);
create table menu_items (
  id text primary key,
  category_id text not null references categories(id),
  price int not null check (price >= 0 and price <= 10000),
  unit text not null default 'portion' check (unit in ('portion','piece')),
  min_qty int not null default 1 check (min_qty >= 1),
  pieces_per_portion int,
  is_signature boolean not null default false,
  is_active boolean not null default true,
  is_sold_out boolean not null default false,
  takeout_allowed boolean not null default true,
  takeout_notice text check (takeout_notice in ('spill','half_egg')),
  image_path text,                                      -- null の間はプレースホルダー
  sort int not null
);
create table menu_item_translations (
  item_id text not null references menu_items(id) on delete cascade,
  locale text not null,
  name text not null, catchphrase text not null, description text not null,
  primary key (item_id, locale)
);

create table dietary_tags (code text primary key, kind text not null check (kind in ('allergen','diet')), sort int not null);
create table ingredients (id text primary key);
create table ingredient_translations (
  ingredient_id text not null references ingredients(id) on delete cascade,
  locale text not null, name text not null,
  primary key (ingredient_id, locale)
);
create table ingredient_tags (
  ingredient_id text not null references ingredients(id) on delete cascade,
  tag_code text not null references dietary_tags(code),
  presence presence not null, verification verification not null default 'estimated',
  primary key (ingredient_id, tag_code)
);
create table menu_item_ingredients (
  item_id text not null references menu_items(id) on delete cascade,
  ingredient_id text not null references ingredients(id),
  presence presence not null, verification verification not null default 'estimated',
  sort int not null default 0,
  primary key (item_id, ingredient_id)
);
-- 材料に由来しない、品目へ直接付けるタグ
create table menu_item_tags (
  item_id text not null references menu_items(id) on delete cascade,
  tag_code text not null references dietary_tags(code),
  presence presence not null, verification verification not null default 'estimated',
  primary key (item_id, tag_code)
);

create table modifiers (code text primary key, exclusive_group text, sort int not null);
create table menu_item_modifiers (
  item_id text not null references menu_items(id) on delete cascade,
  modifier_code text not null references modifiers(code),
  primary key (item_id, modifier_code)
);

create table checklist_questions (code text primary key, group_no int not null, sort int not null, effects jsonb not null);
create table checklist_answers (
  question_code text primary key references checklist_questions(code) on delete cascade,
  answer boolean not null, answered_by uuid default auth.uid(), answered_at timestamptz not null default now()
);

create table dining_tables (
  no int primary key check (no between 1 and 99),
  code text not null unique default replace(gen_random_uuid()::text,'-','')
);
create table table_sessions (
  id uuid primary key default gen_random_uuid(),
  table_no int not null references dining_tables(no),
  token text not null unique default replace(gen_random_uuid()::text,'-',''),
  opened_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index one_open_session_per_table on table_sessions(table_no) where ended_at is null;

create table pickup_counters (business_date date primary key, last_no int not null);

create table orders (
  id uuid primary key default gen_random_uuid(),
  order_type order_type not null,
  source text not null check (source in ('table','kiosk','phone')),
  session_id uuid references table_sessions(id),
  table_no int,
  pickup_no int,
  public_token text not null unique default replace(gen_random_uuid()::text,'-',''),
  client_request_id uuid not null unique,
  business_date date not null,
  status order_status not null default 'new',
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid')),
  customer_name text, customer_phone text,
  pickup_mode text check (pickup_mode in ('asap','scheduled')),
  pickup_at timestamptz,
  need_bag boolean not null default false,
  need_utensils boolean not null default false,
  device_id text, needs_review boolean not null default false,
  locale text not null default 'zh-TW',
  note text not null default '',
  total int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((order_type = 'dine_in' and session_id is not null) or (order_type = 'takeout' and pickup_no is not null)),
  unique (business_date, pickup_no)
);
create index orders_session on orders(session_id);
create index orders_date on orders(business_date);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  item_id text not null references menu_items(id),
  names jsonb not null,                                 -- 注文時点の品名(言語別)
  unit_price int not null, qty int not null check (qty between 1 and 99),
  note text not null default '',
  conflicts jsonb not null default '[]',                -- 申告した制限に該当した内容
  tags jsonb not null default '[]',                     -- 注文時点のタグの控え
  sort int not null default 0
);
create index order_items_order on order_items(order_id);
create table order_item_modifiers (
  order_item_id uuid not null references order_items(id) on delete cascade,
  modifier_code text not null references modifiers(code),
  primary key (order_item_id, modifier_code)
);
create table order_restrictions (
  order_id uuid not null references orders(id) on delete cascade,
  code text not null,                                   -- 例: no_pork / a:peanut / other
  note text not null default '',
  primary key (order_id, code)
);

-- 決済。第1段階は method='cash' のみ。オンライン決済は provider / provider_ref を使う
create table payments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references table_sessions(id),
  order_id uuid references orders(id),
  amount int not null, method text not null default 'cash',
  provider text, provider_ref text,
  status text not null default 'paid' check (status in ('pending','paid','failed','refunded')),
  created_at timestamptz not null default now(),
  check (session_id is not null or order_id is not null)
);
create table service_calls (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references table_sessions(id),
  table_no int not null,
  kind text not null check (kind in ('staff','bill')),
  created_at timestamptz not null default now(), resolved_at timestamptz
);
create unique index one_open_call on service_calls(session_id, kind) where resolved_at is null;

create table audit_logs (
  id bigint generated always as identity primary key,
  actor uuid, table_name text not null, action text not null,
  old_row jsonb, new_row jsonb, created_at timestamptz not null default now()
);
