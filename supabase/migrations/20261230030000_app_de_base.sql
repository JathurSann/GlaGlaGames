-- GlaGlaGames : l'app de base (salons, comptes, groupes, signalements, messages).
-- Les téléphones n'écrivent dans aucune table de salon : tout passe par les fonctions ci-dessous.
-- Les tables ont des noms français pour ne pas toucher à celles de l'ancienne version du site.

create table public.profils (
  id uuid primary key references auth.users (id) on delete cascade,
  prenom text not null check (char_length(prenom) between 1 and 20),
  emoji text not null check (char_length(emoji) between 1 and 8),
  photo text,
  essais int not null default 0,
  essais_depuis timestamptz not null default now(),
  cree_le timestamptz not null default now(),
  vu_le timestamptz not null default now()
);

create table public.salons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  hote uuid references public.profils (id) on delete set null,
  jeu text not null,
  statut text not null default 'attente' check (statut in ('attente', 'en_cours', 'ferme')),
  version int not null default 1,
  cree_le timestamptz not null default now(),
  actif_le timestamptz not null default now()
);

-- Une place = un joueur autour de la table. Un téléphone peut en tenir plusieurs.
create table public.places (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  tenu_par uuid not null references public.profils (id) on delete cascade,
  prenom text not null check (char_length(prenom) between 1 and 20),
  emoji text not null check (char_length(emoji) between 1 and 8),
  avec_telephone boolean not null default true,
  photo_masquee boolean not null default false,
  arrive_le timestamptz not null default clock_timestamp(),
  vu_le timestamptz not null default now()
);
create unique index places_prenom on public.places (salon_id, lower(prenom), emoji);
create unique index places_telephone on public.places (salon_id, tenu_par) where avec_telephone;
create index places_tenu_par on public.places (tenu_par);
create index salons_hote on public.salons (hote);

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  jeu text not null,
  joueurs int not null,
  finie_le timestamptz not null default now()
);
create table public.parties_joueurs (
  partie_id uuid not null references public.parties (id) on delete cascade,
  profil uuid not null references public.profils (id) on delete cascade,
  gagne boolean not null default false,
  -- Règle décidée : 5 points par partie finie, 15 de plus pour une victoire.
  points int generated always as (5 + case when gagne then 15 else 0 end) stored,
  primary key (partie_id, profil)
);
create index parties_joueurs_profil on public.parties_joueurs (profil);

create table public.groupes (
  id uuid primary key,
  profil uuid not null default auth.uid() references public.profils (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 30),
  membres jsonb not null check (jsonb_typeof(membres) = 'array' and pg_column_size(membres) < 4000),
  maj_le timestamptz not null default now()
);
create index groupes_profil on public.groupes (profil);

create table public.signalements (
  id bigint generated always as identity primary key,
  auteur uuid references public.profils (id) on delete set null,
  vise uuid references public.profils (id) on delete cascade,
  prenom text not null,
  photo text,
  motif text not null,
  cree_le timestamptz not null default now()
);
create index signalements_auteur on public.signalements (auteur);
create index signalements_vise on public.signalements (vise);

create table public.messages_recus (
  id bigint generated always as identity primary key,
  auteur uuid references public.profils (id) on delete set null,
  genre text not null check (genre in ('bug', 'idee', 'autre')),
  message text not null check (char_length(message) between 1 and 2000),
  email text check (char_length(email) <= 200),
  cree_le timestamptz not null default now()
);
create index messages_recus_auteur on public.messages_recus (auteur);

alter table public.profils enable row level security;
alter table public.salons enable row level security;
alter table public.places enable row level security;
alter table public.parties enable row level security;
alter table public.parties_joueurs enable row level security;
alter table public.groupes enable row level security;
alter table public.signalements enable row level security;
alter table public.messages_recus enable row level security;

revoke all on public.profils, public.salons, public.places, public.parties, public.parties_joueurs,
  public.groupes, public.signalements, public.messages_recus from public, anon, authenticated;
grant select, insert, update, delete on public.groupes to authenticated;
create policy groupes_a_soi on public.groupes for all to authenticated
  using (profil = (select auth.uid())) with check (profil = (select auth.uid()));

-- ---------------------------------------------------------------- Outils internes

create function public._moi() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'non_connecte'; end if;
  return auth.uid();
end $$;

create function public._est_membre(p_salon uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.places where salon_id = p_salon and tenu_par = auth.uid());
$$;

-- Le canal temps réel d'un salon s'appelle « salon:<id> ». Réservé à ses membres.
create function public._membre_du_canal(p_canal text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_canal !~ '^salon:[0-9a-f-]{36}$' then return false; end if;
  return public._est_membre(substr(p_canal, 7)::uuid);
end $$;

create function public._peut_voir_photo(p_chemin text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profils p where p.photo = p_chemin and (
      p.id = auth.uid()
      or exists (select 1 from public.places a join public.places b using (salon_id)
                 where a.tenu_par = auth.uid() and b.tenu_par = p.id and not b.photo_masquee)
      or exists (select 1 from public.parties_joueurs a join public.parties_joueurs b using (partie_id)
                 where a.profil = auth.uid() and b.profil = p.id)));
$$;

-- Prévient les téléphones du salon. Seul un numéro de version circule, jamais une information de jeu.
create function public._prevenir(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  update public.salons set version = version + 1, actif_le = now() where id = p_salon returning version into v;
  perform realtime.send(jsonb_build_object('version', v), 'maj', 'salon:' || p_salon, true);
end $$;

-- Verrouille le salon et vérifie que l'appelant en est l'hôte.
create function public._salon_hote(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.salons where id = p_salon and hote = public._moi() and statut <> 'ferme' for update;
  if not found then raise exception 'pas_hote'; end if;
end $$;

create function public._nommer_hote(p_salon uuid, p_profil uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.salons set hote = p_profil where id = p_salon;
  -- Les joueurs sans téléphone suivent l'hôte : c'est lui qui passe le sien.
  update public.places set tenu_par = p_profil where salon_id = p_salon and not avec_telephone;
end $$;

create function public._profil(p_prenom text, p_emoji text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi uuid := public._moi();
begin
  insert into public.profils (id, prenom, emoji) values (moi, trim(p_prenom), p_emoji)
  on conflict (id) do update set vu_le = now();
  return moi;
end $$;

create function public._menage() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.salons where actif_le < now() - interval '24 hours';
  -- Invités de cette app inactifs depuis 30 jours. Les comptes ne sont jamais concernés.
  delete from auth.users u using public.profils p
    where p.id = u.id and u.is_anonymous and p.vu_le < now() - interval '30 days';
end $$;

-- Un invité qui s'en va (ou dont le compte est supprimé) laisse le salon en ordre.
create function public._partir(p_salon uuid, p_profil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare suivant uuid; etait_hote boolean;
begin
  select hote is not distinct from p_profil into etait_hote from public.salons where id = p_salon for update;
  if etait_hote then
    select tenu_par into suivant from public.places
      where salon_id = p_salon and avec_telephone and tenu_par <> p_profil
      order by (vu_le < now() - interval '60 seconds'), arrive_le limit 1;
    if suivant is null then
      delete from public.places where salon_id = p_salon;
      update public.salons set statut = 'ferme', hote = null where id = p_salon;
    else
      perform public._nommer_hote(p_salon, suivant);
    end if;
  end if;
  delete from public.places where salon_id = p_salon and tenu_par = p_profil;
  perform public._prevenir(p_salon);
end $$;

-- ---------------------------------------------------------------- Salons

create function public.creer_salon(p_prenom text, p_emoji text, p_jeu text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := public._profil(p_prenom, p_emoji);
  lettres constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text; s uuid; ancien uuid;
begin
  perform public._menage();
  -- On ne tient qu'un salon à la fois.
  for ancien in select distinct salon_id from public.places where tenu_par = moi loop
    perform public._partir(ancien, moi);
  end loop;
  loop
    select string_agg(substr(lettres, 1 + floor(random() * 31)::int, 1), '') into c from generate_series(1, 4);
    insert into public.salons (code, hote, jeu) values (c, moi, left(p_jeu, 30))
      on conflict (code) do nothing returning id into s;
    exit when s is not null;
  end loop;
  insert into public.places (salon_id, tenu_par, prenom, emoji) values (s, moi, trim(p_prenom), p_emoji);
  return c;
end $$;

-- Répond : ok, introuvable, ferme, plein, en_cours, trop_essais, ou « meme_prenom:<emoji de l'autre> ».
-- p_confirme : la personne garde ce prénom exprès, avec un autre emoji.
create function public.rejoindre_salon(p_code text, p_prenom text, p_emoji text, p_confirme boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare moi uuid := public._profil(p_prenom, p_emoji); s public.salons; n int; autre uuid; pris text;
begin
  update public.profils set essais = 0, essais_depuis = now()
    where id = moi and essais_depuis < now() - interval '10 minutes';
  if (select essais from public.profils where id = moi) >= 20 then return 'trop_essais'; end if;

  select * into s from public.salons where code = upper(trim(p_code)) for update;
  if not found or s.actif_le < now() - interval '24 hours' then
    update public.profils set essais = essais + 1 where id = moi;
    return 'introuvable';
  end if;
  if s.statut = 'ferme' then return 'ferme'; end if;
  if exists (select 1 from public.places where salon_id = s.id and tenu_par = moi and avec_telephone) then
    return 'ok';
  end if;
  if s.statut = 'en_cours' then return 'en_cours'; end if;
  select count(*) into n from public.places where salon_id = s.id;
  if n >= 12 then return 'plein'; end if;
  select emoji into pris from public.places
    where salon_id = s.id and lower(prenom) = lower(trim(p_prenom)) and (not p_confirme or emoji = p_emoji)
    order by emoji = p_emoji desc limit 1;
  if found then return 'meme_prenom:' || pris; end if;
  for autre in select distinct salon_id from public.places where tenu_par = moi and salon_id <> s.id loop
    perform public._partir(autre, moi);
  end loop;
  insert into public.places (salon_id, tenu_par, prenom, emoji) values (s.id, moi, trim(p_prenom), p_emoji);
  perform public._prevenir(s.id);
  return 'ok';
end $$;

-- Ce que ce téléphone a le droit de voir du salon. Null s'il n'en fait pas (ou plus) partie.
create function public.lire_salon(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'code', s.code, 'jeu', s.jeu, 'statut', s.statut, 'version', s.version,
    'je_suis_hote', s.hote = auth.uid(),
    'hote_absent', not exists (select 1 from public.places h where h.salon_id = s.id and h.tenu_par = s.hote
                               and h.avec_telephone and h.vu_le > now() - interval '60 seconds'),
    'places', (select jsonb_agg(jsonb_build_object(
        'id', p.id, 'prenom', p.prenom, 'emoji', p.emoji,
        'photo', case when p.avec_telephone and not p.photo_masquee then f.photo end,
        'photo_masquee', p.photo_masquee,
        'avec_telephone', p.avec_telephone,
        'hote', p.avec_telephone and p.tenu_par = s.hote,
        'moi', p.avec_telephone and p.tenu_par = auth.uid())
        order by (p.avec_telephone and p.tenu_par = s.hote) desc, p.arrive_le)
      from public.places p join public.profils f on f.id = p.tenu_par where p.salon_id = s.id))
  from public.salons s
  where s.code = upper(trim(p_code)) and public._est_membre(s.id);
$$;

create function public.signe_de_vie(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.places set vu_le = now() where salon_id = p_salon and tenu_par = public._moi();
  if found then
    update public.salons set actif_le = now() where id = p_salon;
    update public.profils set vu_le = now() where id = auth.uid();
  end if;
end $$;

create function public.quitter_salon(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public._est_membre(p_salon) then perform public._partir(p_salon, public._moi()); end if;
end $$;

create function public.choisir_jeu(p_salon uuid, p_jeu text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  update public.salons set jeu = left(p_jeu, 30) where id = p_salon;
  perform public._prevenir(p_salon);
end $$;

-- Répond : ok, plein ou meme_prenom.
create function public.ajouter_place(p_salon uuid, p_prenom text, p_emoji text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  if (select count(*) from public.places where salon_id = p_salon) >= 12 then return 'plein'; end if;
  if exists (select 1 from public.places where salon_id = p_salon and lower(prenom) = lower(trim(p_prenom))) then
    return 'meme_prenom';
  end if;
  insert into public.places (salon_id, tenu_par, prenom, emoji, avec_telephone)
    values (p_salon, public._moi(), trim(p_prenom), p_emoji, false);
  perform public._prevenir(p_salon);
  return 'ok';
end $$;

create function public.retirer_place(p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  select salon_id into s from public.places where id = p_place;
  perform public._salon_hote(s);
  delete from public.places where id = p_place and not (avec_telephone and tenu_par = public._moi());
  perform public._prevenir(s);
end $$;

create function public.donner_hote(p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; futur uuid;
begin
  select salon_id, tenu_par into s, futur from public.places where id = p_place and avec_telephone;
  perform public._salon_hote(s);
  perform public._nommer_hote(s, futur);
  perform public._prevenir(s);
end $$;

-- N'importe quel membre reprend le rôle si l'hôte ne répond plus depuis une minute.
create function public.reprendre_hote(p_salon uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.salons where id = p_salon and statut <> 'ferme' for update;
  if not found or not exists (select 1 from public.places where salon_id = p_salon and avec_telephone and tenu_par = public._moi())
    or exists (select 1 from public.places h join public.salons s on s.id = h.salon_id and s.hote = h.tenu_par
               where s.id = p_salon and h.avec_telephone and h.vu_le > now() - interval '60 seconds')
  then return false; end if;
  perform public._nommer_hote(p_salon, auth.uid());
  perform public._prevenir(p_salon);
  return true;
end $$;

create function public.masquer_photo(p_place uuid, p_masquee boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  select salon_id into s from public.places where id = p_place;
  perform public._salon_hote(s);
  update public.places set photo_masquee = p_masquee where id = p_place;
  perform public._prevenir(s);
end $$;

create function public.signaler(p_place uuid, p_motif text) returns void
language plpgsql security definer set search_path = '' as $$
declare moi uuid := public._moi(); c record;
begin
  select p.salon_id, p.tenu_par, p.prenom, f.photo into c
    from public.places p join public.profils f on f.id = p.tenu_par where p.id = p_place;
  if not found or not public._est_membre(c.salon_id) or c.tenu_par = moi then raise exception 'refuse'; end if;
  if (select count(*) from public.signalements where auteur = moi and cree_le > now() - interval '1 day') >= 20 then
    raise exception 'trop_essais';
  end if;
  insert into public.signalements (auteur, vise, prenom, photo, motif)
    values (moi, c.tenu_par, c.prenom, c.photo, left(p_motif, 80));
end $$;

-- ---------------------------------------------------------------- Compte

create function public.enregistrer_profil(p_prenom text, p_emoji text) returns void
language plpgsql security definer set search_path = '' as $$
declare moi uuid := public._profil(p_prenom, p_emoji);
begin
  update public.profils set prenom = trim(p_prenom), emoji = p_emoji where id = moi;
end $$;

create function public.enregistrer_photo(p_chemin text) returns void
language plpgsql security definer set search_path = '' as $$
declare moi uuid := public._moi(); s uuid;
begin
  if p_chemin is not null and p_chemin not like moi || '/%' then raise exception 'refuse'; end if;
  update public.profils set photo = p_chemin where id = moi;
  for s in select salon_id from public.places where tenu_par = moi and avec_telephone loop
    perform public._prevenir(s);
  end loop;
end $$;

create function public.mon_profil() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('prenom', p.prenom, 'emoji', p.emoji, 'photo', p.photo,
    'points', coalesce(sum(j.points), 0), 'parties', count(j.partie_id),
    'victoires', count(*) filter (where j.gagne), 'jeux', count(distinct g.jeu))
  from public.profils p
  left join public.parties_joueurs j on j.profil = p.id
  left join public.parties g on g.id = j.partie_id
  where p.id = auth.uid() group by p.id;
$$;

create function public.mes_parties() returns table (id uuid, jeu text, joueurs int, finie_le timestamptz, gagne boolean, points int)
language sql stable security definer set search_path = '' as $$
  select g.id, g.jeu, g.joueurs, g.finie_le, j.gagne, j.points
  from public.parties_joueurs j join public.parties g on g.id = j.partie_id
  where j.profil = auth.uid() order by g.finie_le desc limit 100;
$$;

-- Moi et les gens avec qui j'ai fini au moins une partie.
create function public.classement() returns table (prenom text, emoji text, photo text, points int, moi boolean)
language sql stable security definer set search_path = '' as $$
  with connus as (
    select auth.uid() as id
    union
    select b.profil from public.parties_joueurs a join public.parties_joueurs b using (partie_id) where a.profil = auth.uid()
  )
  select p.prenom, p.emoji, p.photo, coalesce(sum(j.points), 0)::int, p.id = auth.uid()
  from connus c join public.profils p on p.id = c.id left join public.parties_joueurs j on j.profil = p.id
  group by p.id order by 4 desc, p.cree_le limit 100;
$$;

create function public.supprimer_compte() returns void
language plpgsql security definer set search_path = '' as $$
declare moi uuid := public._moi(); s uuid;
begin
  for s in select distinct salon_id from public.places where tenu_par = moi loop
    perform public._partir(s, moi);
  end loop;
  delete from public.messages_recus where auteur = moi;
  delete from auth.users where id = moi;
end $$;

create function public.nous_ecrire(p_prenom text, p_emoji text, p_genre text, p_message text, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare moi uuid := public._profil(p_prenom, p_emoji);
begin
  if (select count(*) from public.messages_recus where auteur = moi and cree_le > now() - interval '1 day') >= 10 then
    raise exception 'trop_essais';
  end if;
  insert into public.messages_recus (auteur, genre, message, email)
    values (moi, p_genre, trim(p_message), nullif(trim(p_email), ''));
end $$;

-- ---------------------------------------------------------------- Droits

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as nom, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('_moi','_est_membre','_membre_du_canal','_peut_voir_photo','_prevenir','_salon_hote','_nommer_hote',
      '_profil','_menage','_partir','creer_salon','rejoindre_salon','lire_salon','signe_de_vie','quitter_salon','choisir_jeu',
      'ajouter_place','retirer_place','donner_hote','reprendre_hote','masquer_photo','signaler','enregistrer_profil',
      'enregistrer_photo','mon_profil','mes_parties','classement','supprimer_compte','nous_ecrire')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.nom);
    -- Les fonctions en « _ » restent internes, sauf les deux dont les règles d'accès ont besoin.
    if left(f.proname, 1) <> '_' or f.proname in ('_membre_du_canal', '_peut_voir_photo') then
      execute format('grant execute on function %s to authenticated', f.nom);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- Temps réel et photos

create policy salon_ecouter on realtime.messages for select to authenticated
  using (extension in ('broadcast', 'presence') and public._membre_du_canal((select realtime.topic())));
create policy salon_parler on realtime.messages for insert to authenticated
  with check (extension in ('broadcast', 'presence') and public._membre_du_canal((select realtime.topic())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', false, 400000, array['image/jpeg']) on conflict (id) do nothing;

create policy photos_voir on storage.objects for select to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public._peut_voir_photo(name)));
create policy photos_ajouter on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);
create policy photos_retirer on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
