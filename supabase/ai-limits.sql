-- GirlGym 💖 — Planes y límite de uso del coach (IA) por usuaria.
-- Pégalo entero en Supabase → SQL Editor → Run. Es seguro ejecutarlo varias veces.
-- Para cambiar lo que incluye cada plan, edita la tabla "plans" en el Table Editor.

-- 1) Planes: cuánto coach incluye cada uno (en dólares de coste de IA al mes) y máximo de preguntas al día
create table if not exists public.plans (
  id              text primary key,
  name            text not null,
  monthly_ai_usd  numeric(8,4) not null,
  daily_messages  int not null
);
insert into public.plans (id, name, monthly_ai_usd, daily_messages) values
  ('trial',   'Prueba gratis', 0.50, 30),
  ('premium', 'Premium',       0.40, 40),
  ('free',    'Gratis',        0.05, 5)
on conflict (id) do nothing;

-- 2) Plan de cada usuaria. Al registrarse empieza con 30 días de prueba.
create table if not exists public.user_plans (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  plan           text not null default 'trial' references public.plans(id),
  trial_ends_at  timestamptz not null default now() + interval '30 days',
  premium_until  timestamptz,           -- vacío = premium sin fecha de fin
  note           text,                  -- para ti: "amiga beta", "código AMIGA30"...
  updated_at     timestamptz not null default now()
);
create or replace function public.handle_new_user_plan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_plans (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_plan on auth.users;
create trigger on_auth_user_plan after insert on auth.users for each row execute function public.handle_new_user_plan();
insert into public.user_plans (user_id) select id from auth.users on conflict do nothing;  -- usuarias que ya existían

-- 3) Registro de uso del coach (lo escribe SOLO el servidor)
create table if not exists public.ai_usage (
  id             bigserial primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  created_at     timestamptz not null default now(),
  model          text,
  input_tokens   int not null default 0,
  output_tokens  int not null default 0,
  cost_usd       numeric(10,6) not null default 0
);
create index if not exists ai_usage_user_time on public.ai_usage (user_id, created_at);

-- 4) Seguridad: las usuarias pueden VER su plan y su consumo, pero no modificarlos
alter table public.plans      enable row level security;
alter table public.user_plans enable row level security;
alter table public.ai_usage   enable row level security;
drop policy if exists "plans read" on public.plans;
drop policy if exists "own plan read" on public.user_plans;
drop policy if exists "own usage read" on public.ai_usage;
create policy "plans read"     on public.plans      for select to authenticated using (true);
create policy "own plan read"  on public.user_plans for select to authenticated using (user_id = auth.uid());
create policy "own usage read" on public.ai_usage   for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.plans, public.user_plans, public.ai_usage from anon, authenticated;
grant select on public.plans, public.user_plans, public.ai_usage to authenticated;

-- 5) Estado del coach de la usuaria: plan efectivo, gasto del mes y preguntas de hoy
create or replace function public.my_ai_status()
returns table (plan text, plan_name text, trial_ends_at timestamptz, premium_until timestamptz,
               used_usd numeric, limit_usd numeric, messages_today int, daily_messages int)
language sql stable security definer set search_path = public as $$
  with up as (
    select * from user_plans where user_id = auth.uid()
  ), eff as (
    select case
      when up.plan = 'trial'   and up.trial_ends_at <= now() then 'free'
      when up.plan = 'premium' and up.premium_until is not null and up.premium_until <= now() then 'free'
      else up.plan end as plan,
      up.trial_ends_at, up.premium_until
    from up
  )
  select e.plan, p.name, e.trial_ends_at, e.premium_until,
    coalesce((select sum(cost_usd) from ai_usage a where a.user_id = auth.uid() and a.created_at >= date_trunc('month', now())), 0),
    p.monthly_ai_usd,
    (select count(*)::int from ai_usage a where a.user_id = auth.uid() and a.created_at > now() - interval '24 hours'),
    p.daily_messages
  from eff e join plans p on p.id = e.plan;
$$;
revoke all on function public.my_ai_status() from public, anon;
grant execute on function public.my_ai_status() to authenticated;

notify pgrst, 'reload schema';
