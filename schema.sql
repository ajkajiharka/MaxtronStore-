-- Jalankan sekali di Supabase: SQL Editor > New query > tempel > Run
create type app_role as enum ('member','reseller','penjual','partner','admin','owner');
create type product_status as enum ('pending','approved','rejected','hidden');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,40}$'),
  role app_role not null default 'member',
  created_at timestamptz not null default now()
);
create table wallets (
  user_id uuid primary key references profiles on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  held bigint not null default 0 check (held >= 0)
);
create table recovery_codes (
  user_id uuid primary key references profiles on delete cascade,
  code_hash text not null,
  attempts int not null default 0,
  locked_until timestamptz
);
create table products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null default auth.uid() references profiles,
  kind text not null check (kind in ('apk','zip','folder','dokumen')),
  title text not null check (char_length(title) between 3 and 80),
  description text not null default '',
  icon_url text not null default '',
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  discount_percent int not null default 0 check (discount_percent between 0 and 90),
  status product_status not null default 'pending',
  published_at timestamptz
);
create table product_prices (
  product_id uuid references products on delete cascade,
  duration text check (duration in ('harian','mingguan','bulanan','tahunan','permanen')),
  price bigint not null check (price >= 1000),
  primary key (product_id, duration)
);
create table orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references profiles,
  product_id uuid not null references products,
  duration text not null,
  amount bigint not null,
  status text not null default 'pending' check (status in ('pending','paid','expired','refunded')),
  gateway_ref text unique,
  created_at timestamptz not null default now()
);
create table licenses (
  key uuid primary key default gen_random_uuid(),
  order_id uuid unique not null references orders,
  expires_at timestamptz  -- null = permanen
);
create table reviews (
  order_id uuid primary key references orders,
  product_id uuid not null references products,
  stars int not null check (stars between 1 and 5),
  body text not null default '' check (char_length(body) <= 500),
  created_at timestamptz not null default now()
);

-- Akun baru: profil dan dompet dibuat oleh server
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare nama text;
begin
  if new.email like '%@users.codinger.invalid' then
    nama := lower(split_part(new.email, '@', 1));
    if nama ~ '(admin|owner|developer)' then raise exception 'username tidak boleh dipakai'; end if;
  else
    nama := 'user_' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;
  insert into profiles (id, username) values (new.id, nama);
  insert into wallets (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Kode pemulihan: hanya bisa dipasang sekali oleh pemilik akun
create function set_recovery_code(code_hash text) returns void language sql security definer set search_path = public as $$
  insert into recovery_codes (user_id, code_hash) values (auth.uid(), set_recovery_code.code_hash)
$$;
revoke execute on function set_recovery_code(text) from public, anon;
grant execute on function set_recovery_code(text) to authenticated;

-- Cek kode (hanya untuk fungsi server). 5x salah = terkunci 1 jam
create function check_recovery(p_username text, p_hash text) returns uuid language plpgsql security definer set search_path = public as $$
declare r recovery_codes;
begin
  select c.* into r from recovery_codes c join profiles p on p.id = c.user_id where p.username = p_username for update of c;
  if not found or r.locked_until > now() then return null; end if;
  if r.code_hash = p_hash then
    delete from recovery_codes where user_id = r.user_id;  -- sekali pakai
    return r.user_id;
  end if;
  update recovery_codes set attempts = case when attempts >= 4 then 0 else attempts + 1 end,
    locked_until = case when attempts >= 4 then now() + interval '1 hour' end where user_id = r.user_id;
  return null;
end $$;
revoke execute on function check_recovery(text, text) from public, anon, authenticated;
grant execute on function check_recovery(text, text) to service_role;

-- Keamanan baris: semua tabel terkunci, lalu dibuka seperlunya
alter table profiles enable row level security;
alter table wallets enable row level security;
alter table recovery_codes enable row level security;
alter table products enable row level security;
alter table product_prices enable row level security;
alter table orders enable row level security;
alter table licenses enable row level security;
alter table reviews enable row level security;

revoke insert, update, delete on profiles, wallets, recovery_codes, products, product_prices, orders, licenses, reviews from anon, authenticated;

create policy "profil publik" on profiles for select using (true);
create policy "dompet sendiri" on wallets for select using (user_id = auth.uid());
create policy "produk tampil" on products for select using (status = 'approved' or seller_id = auth.uid());
create policy "harga tampil" on product_prices for select using (exists (select 1 from products p where p.id = product_id));
create policy "pesanan sendiri" on orders for select using (buyer_id = auth.uid());
create policy "lisensi sendiri" on licenses for select using (exists (select 1 from orders o where o.id = order_id and o.buyer_id = auth.uid()));
create policy "ulasan tampil" on reviews for select using (true);

grant insert (order_id, product_id, stars, body) on reviews to authenticated;
create policy "ulas setelah bayar" on reviews for insert to authenticated with check (
  exists (select 1 from orders o where o.id = order_id and o.product_id = reviews.product_id
          and o.buyer_id = auth.uid() and o.status = 'paid'));

-- Kartu toko: hanya angka gabungan dari data asli
create view product_cards as
select p.id, p.title, p.description, p.icon_url, p.size_bytes, p.discount_percent, p.published_at,
  (select min(price) from product_prices where product_id = p.id) as min_price,
  (select avg(stars) from reviews where product_id = p.id) as avg_rating,
  (select count(*) from reviews where product_id = p.id) as review_count,
  (select count(distinct buyer_id) from orders where product_id = p.id and status = 'paid') as buyer_count
from products p where p.status = 'approved';
revoke all on product_cards from anon, authenticated;
grant select on product_cards to anon, authenticated;
