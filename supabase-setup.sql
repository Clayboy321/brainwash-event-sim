create extension if not exists pgcrypto;

create table if not exists public.brainwash_leaderboard (
  player_id uuid primary key,
  username text not null check (username ~ '^[A-Za-z0-9 _-]{3,16}$'),
  prestige integer not null check (prestige >= 0),
  lifetime_cells numeric not null check (lifetime_cells >= 0),
  updated_at timestamptz not null default now()
);

-- Keep existing rows readable, but new rows are tied to a Supabase Auth user.
alter table public.brainwash_leaderboard drop constraint if exists brainwash_leaderboard_username_check;
alter table public.brainwash_leaderboard add constraint brainwash_leaderboard_username_check
  check (username ~ '^[A-Za-z0-9 _-]{3,16}$');

create unique index if not exists brainwash_leaderboard_username_lower_key
  on public.brainwash_leaderboard (lower(username));

create table if not exists public.brainwash_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.brainwash_leaderboard enable row level security;
alter table public.brainwash_admins enable row level security;

revoke all on public.brainwash_leaderboard from public, anon, authenticated;
revoke all on public.brainwash_admins from public, anon, authenticated;
grant select on public.brainwash_leaderboard to anon, authenticated;
grant insert, update on public.brainwash_leaderboard to authenticated;

drop policy if exists "Public leaderboard read" on public.brainwash_leaderboard;
drop policy if exists "Public leaderboard insert" on public.brainwash_leaderboard;
drop policy if exists "Public leaderboard update" on public.brainwash_leaderboard;
drop policy if exists "Name-only leaderboard insert" on public.brainwash_leaderboard;
drop policy if exists "Name-only leaderboard update" on public.brainwash_leaderboard;
drop policy if exists "Account leaderboard insert" on public.brainwash_leaderboard;
drop policy if exists "Account leaderboard update" on public.brainwash_leaderboard;

create policy "Public leaderboard read"
  on public.brainwash_leaderboard for select to anon, authenticated
  using (true);

create policy "Account leaderboard insert"
  on public.brainwash_leaderboard for insert to authenticated
  with check (auth.uid() = player_id);

create policy "Account leaderboard update"
  on public.brainwash_leaderboard for update to authenticated
  using (auth.uid() = player_id)
  with check (auth.uid() = player_id);

drop function if exists public.is_brainwash_admin();
create or replace function public.is_brainwash_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.brainwash_admins where user_id = auth.uid());
$$;

drop function if exists public.redeem_brainwash_promo(text);
create or replace function public.redeem_brainwash_promo(promo_code text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be logged in.';
  end if;
  -- SHA-256 of swagadmin; the code is never returned to the browser or stored.
  if encode(digest(coalesce(promo_code, ''), 'sha256'), 'hex') <> '2bb029e856316aeef72f607a0dabdf9a48a3f0053405468f916578fbe76e1d2d' then
    raise exception 'That promo code is not valid.';
  end if;
  insert into public.brainwash_admins (user_id)
  values (auth.uid())
  on conflict (user_id) do nothing;
  return true;
end;
$$;

drop function if exists public.set_brainwash_player_prestige(uuid, integer);
create or replace function public.set_brainwash_player_prestige(target_player_id uuid, new_prestige integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_brainwash_admin() then
    raise exception 'Admin access required.';
  end if;
  if new_prestige is null or new_prestige < 0 then
    raise exception 'Prestige must be 0 or higher.';
  end if;
  update public.brainwash_leaderboard
  set prestige = new_prestige, updated_at = now()
  where player_id = target_player_id;
  if not found then
    raise exception 'Player not found.';
  end if;
  return true;
end;
$$;

drop function if exists public.remove_brainwash_leaderboard_player(uuid);
drop function if exists public.remove_brainwash_leaderboard_player(text, text);
create or replace function public.remove_brainwash_leaderboard_player(target_player_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_brainwash_admin() then
    raise exception 'Admin access required.';
  end if;
  delete from public.brainwash_leaderboard where player_id = target_player_id;
  if not found then
    raise exception 'Player not found.';
  end if;
  return true;
end;
$$;

revoke all on function public.is_brainwash_admin() from public;
revoke all on function public.redeem_brainwash_promo(text) from public;
revoke all on function public.set_brainwash_player_prestige(uuid, integer) from public;
revoke all on function public.remove_brainwash_leaderboard_player(uuid) from public;
grant execute on function public.is_brainwash_admin() to authenticated;
grant execute on function public.redeem_brainwash_promo(text) to authenticated;
grant execute on function public.set_brainwash_player_prestige(uuid, integer) to authenticated;
grant execute on function public.remove_brainwash_leaderboard_player(uuid) to authenticated;

drop trigger if exists on_brainwash_account_created on auth.users;
drop function if exists public.register_brainwash_account();
