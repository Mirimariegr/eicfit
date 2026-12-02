-- GirlGym 💖 — La fundadora es amiga de todas las socias automáticamente.
-- 1) Cambia 'tu_usuario' (línea de abajo) por TU @usuario de GirlGym, sin la @.
-- 2) Pégalo entero en Supabase → SQL Editor → Run. Es seguro ejecutarlo varias veces.

create table if not exists public.app_settings (
  key   text primary key,
  value text not null
);
insert into public.app_settings (key, value) values ('founder_username', 'tu_usuario')
on conflict (key) do update set value = excluded.value;

-- Ajustes públicos de la app (solo lectura para las socias, nada secreto aquí)
alter table public.app_settings enable row level security;
drop policy if exists "settings read" on public.app_settings;
create policy "settings read" on public.app_settings for select to authenticated using (true);
revoke insert, update, delete on public.app_settings from anon, authenticated;
grant select on public.app_settings to authenticated;

-- Conecta a una socia con la fundadora (amistad ya aceptada)
create or replace function public.friend_with_founder(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  select fp.user_id into f from friend_profiles fp
    join app_settings s on s.key = 'founder_username' and fp.username = s.value limit 1;
  if f is null or f = p_user then return; end if;
  insert into friendships (requester, addressee, status) values (f, p_user, 'accepted') on conflict do nothing;
  update friendships set status = 'accepted'
    where (requester = f and addressee = p_user) or (requester = p_user and addressee = f);
end $$;
revoke all on function public.friend_with_founder(uuid) from public, anon, authenticated;

-- Cada vez que una socia nueva crea su perfil (o cambia su @usuario), se conecta con la fundadora
create or replace function public.trg_friend_with_founder() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.friend_with_founder(new.user_id);
  -- si quien se registra o cambia el usuario ES la fundadora, conectar con todas
  if new.username = (select value from app_settings where key = 'founder_username') then
    perform public.friend_with_founder(p.user_id) from friend_profiles p where p.user_id <> new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists on_profile_friend_founder on public.friend_profiles;
create trigger on_profile_friend_founder after insert or update of username on public.friend_profiles
  for each row execute function public.trg_friend_with_founder();

-- Socias que ya existían: conectarlas ahora
select public.friend_with_founder(user_id) from public.friend_profiles;

notify pgrst, 'reload schema';
