-- 車クイズ用のテーブルと画像置き場。
-- Supabase の SQL Editor に貼り付けて実行してください(何度実行しても安全です)。

create table if not exists public.cars (
  id          text primary key,
  maker       text not null,               -- 表示するメーカー名(例: トヨタ)
  model       text not null,               -- 表示する車名(例: プリウス)
  image_url   text not null,
  credit      text,                        -- 撮影者など
  license     text,                        -- 例: CC BY-SA 4.0
  license_url text,
  source_url  text,                        -- 元の写真のページ
  source      text not null default 'wikimedia', -- wikimedia / user
  enabled     boolean not null default true,     -- false にすると出題しない
  created_at  timestamptz not null default now()
);

alter table public.cars enable row level security;

-- だれでも読める(書き込みはサービスロールキーを使うスクリプトだけ)
drop policy if exists "cars are readable by everyone" on public.cars;
create policy "cars are readable by everyone"
  on public.cars for select
  to anon, authenticated
  using (enabled);

-- 自分で用意した写真を置く公開バケット
insert into storage.buckets (id, name, public)
values ('car-images', 'car-images', true)
on conflict (id) do nothing;
