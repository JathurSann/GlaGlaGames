-- Undercover en salon. Les téléphones n'écrivent dans aucune table : ils appellent les fonctions
-- ci-dessous, puis relisent leur vue avec lire_salon(). Un joueur ne reçoit que ses propres cartes.
-- Les mêmes règles existent en TypeScript (src/jeux/undercover/regles.ts) pour jouer sans réseau.

create table public.mots (
  id int generated always as identity primary key,
  niveau text not null check (niveau in ('soft', 'hard')),
  a text not null,
  b text not null,
  unique (a, b)
);
-- Les paires déjà vues par chacun : elles ne reviennent que quand toutes les autres sont passées.
create table public.mots_vus (
  profil uuid not null references public.profils (id) on delete cascade,
  mot int not null references public.mots (id) on delete cascade,
  le timestamptz not null default clock_timestamp(),
  primary key (profil, mot)
);
create index mots_vus_mot on public.mots_vus (mot);

-- Les points de la soirée, différents de ceux du profil.
alter table public.places add column score int not null default 0;

create table public.undercover (
  salon_id uuid primary key references public.salons (id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  donne int not null default 1,
  tour int not null default 1,
  phase text not null default 'cartes' check (phase in ('cartes', 'commence', 'debat', 'vote', 'devine', 'sortie', 'fin')),
  reglages jsonb not null,
  mot_civil text not null default '',
  mot_under text not null default '',
  fin_le timestamptz,
  commence uuid,
  sorti uuid,
  essai text,
  gagnant text check (gagnant in ('civils', 'infiltres', 'white'))
);
-- Une ligne par joueur. Le prénom est copié pour garder ceux qui s'en vont en cours de partie.
create table public.undercover_cartes (
  salon_id uuid not null references public.undercover (salon_id) on delete cascade,
  place uuid not null,
  ordre int not null,
  prenom text not null,
  emoji text not null,
  role text not null check (role in ('civil', 'under', 'white')),
  vu boolean not null default false,
  demande boolean not null default false,
  a_vote boolean not null default false,
  vote uuid,
  sorti boolean not null default false,
  parti boolean not null default false,
  primary key (salon_id, place)
);

alter table public.mots enable row level security;
alter table public.mots_vus enable row level security;
alter table public.undercover enable row level security;
alter table public.undercover_cartes enable row level security;
revoke all on public.mots, public.mots_vus, public.undercover, public.undercover_cartes from public, anon, authenticated;

-- ------------------------------------------------------------- Règles
-- Ramène les réglages dans ce qui est permis pour n joueurs : jamais plus d'infiltrés que de civils.
create function public._uc_regler(r jsonb, n int) returns jsonb
language sql immutable set search_path = '' as $$
  with w as (select coalesce((r ->> 'white')::boolean, false) and n >= 4 as white)
  select jsonb_build_object(
    'mots', case when r ->> 'mots' in ('soft', 'hard', 'mixte') then r ->> 'mots' else 'soft' end,
    'compte', case when r ->> 'compte' = 'gorgees' then 'gorgees' else 'points' end,
    'minutes', least(10, greatest(1, coalesce((r ->> 'minutes')::int, 3))),
    'white', white,
    'undercovers', least(n / 2 - white::int, greatest(1, coalesce((r ->> 'undercovers')::int, 1))))
  from w;
$$;

create function public._uc_norme(t text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(
    regexp_replace(
      translate(replace(replace(lower(trim(t)), 'œ', 'oe'), 'æ', 'ae'), 'àâäáãåéèêëíîïìóôöòõúûüùçñÿ’', 'aaaaaaeeeeiiiiooooouuuucny'''),
      '^(l''|(le|la|les|un|une|des|du) +)', ''),
    '[^a-z0-9]', '', 'g');
$$;

-- Accents, majuscules et article ignorés. Une faute de frappe passe à partir de 4 lettres.
create function public._uc_trouve(p_essai text, p_mot text, p_autre text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare a text := public._uc_norme(p_essai); b text := public._uc_norme(p_mot); d int := 0; f int := 0; la int; lb int;
begin
  if a = b then return true; end if;
  la := length(a); lb := length(b);
  if lb < 4 or abs(la - lb) > 1 or a = public._uc_norme(p_autre) then return false; end if;
  while d < least(la, lb) and substr(a, d + 1, 1) = substr(b, d + 1, 1) loop d := d + 1; end loop;
  while f < least(la, lb) - d and substr(a, la - f, 1) = substr(b, lb - f, 1) loop f := f + 1; end loop;
  if d + f >= greatest(la, lb) - 1 then return true; end if;
  return la = lb and d + f = la - 2 and substr(a, d + 1, 1) = substr(b, d + 2, 1) and substr(a, d + 2, 1) = substr(b, d + 1, 1);
end $$;

create function public._uc_issue(p_salon uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when count(*) filter (where role <> 'civil') = 0 then 'civils'
              when count(*) filter (where role = 'civil') <= 1 then 'infiltres' end
  from public.undercover_cartes where salon_id = p_salon and not sorti;
$$;

-- Tire les mots, les rôles et celui qui commence, pour tous ceux qui sont dans le salon.
create function public._uc_distribuer(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare n int; r jsonb; m public.mots;
begin
  select count(*) into n from public.places where salon_id = p_salon;
  if n < 3 then raise exception 'pas_assez'; end if;
  update public.undercover set reglages = public._uc_regler(reglages, n) where salon_id = p_salon returning reglages into r;
  select x.* into m from public.mots x
    where r ->> 'mots' = 'mixte' or x.niveau = r ->> 'mots'
    order by (select max(v.le) from public.mots_vus v join public.places p on p.tenu_par = v.profil
              where p.salon_id = p_salon and v.mot = x.id) nulls first, gen_random_uuid() limit 1;
  if not found then raise exception 'pas_de_mots'; end if;
  insert into public.mots_vus (profil, mot) select distinct tenu_par, m.id from public.places where salon_id = p_salon
    on conflict (profil, mot) do update set le = excluded.le;
  if random() < 0.5 then m := row(m.id, m.niveau, m.b, m.a); end if;

  delete from public.undercover_cartes where salon_id = p_salon;
  insert into public.undercover_cartes (salon_id, place, ordre, prenom, emoji, role)
    select p_salon, id, ordre, prenom, emoji,
      case when h <= (r ->> 'undercovers')::int then 'under'
           when h = (r ->> 'undercovers')::int + 1 and (r ->> 'white')::boolean then 'white' else 'civil' end
    from (select p.*, row_number() over (order by p.arrive_le) as ordre, row_number() over (order by gen_random_uuid()) as h
          from public.places p where p.salon_id = p_salon) t;
  update public.undercover set mot_civil = m.a, mot_under = m.b, phase = 'cartes', tour = 1, fin_le = null, sorti = null, essai = null, gagnant = null,
    commence = (select place from public.undercover_cartes where salon_id = p_salon order by gen_random_uuid() limit 1)
    where salon_id = p_salon;
end $$;

create function public._uc_finir(p_salon uuid, p_gagnant text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.undercover;
begin
  update public.undercover set phase = 'fin', gagnant = p_gagnant, fin_le = null where salon_id = p_salon returning * into u;
  update public.salons set statut = 'attente' where id = p_salon;
  if u.reglages ->> 'compte' = 'points' then
    update public.places p set score = p.score + case p_gagnant when 'civils' then 1 when 'infiltres' then 2 else 3 end
      from public.undercover_cartes c where c.salon_id = p_salon and c.place = p.id
      and case p_gagnant when 'civils' then c.role = 'civil' when 'infiltres' then c.role <> 'civil' else c.role = 'white' end;
  end if;
  insert into public.parties (id, jeu, joueurs) values (u.id, 'Undercover', (select count(*) from public.undercover_cartes where salon_id = p_salon));
  insert into public.parties_joueurs (partie_id, profil, gagne)
    select u.id, p.tenu_par, case p_gagnant when 'civils' then c.role = 'civil' when 'infiltres' then c.role <> 'civil' else c.role = 'white' end
    from public.undercover_cartes c join public.places p on p.id = c.place
    where c.salon_id = p_salon and p.avec_telephone and not c.parti;
end $$;

-- Mr. White s'est trompé, n'a rien répondu ou l'hôte a passé son tour.
create function public._uc_rate(p_salon uuid, p_essai text) returns void
language sql security definer set search_path = '' as $$
  update public.undercover set phase = 'sortie', fin_le = null, essai = coalesce(p_essai, ''), gagnant = public._uc_issue(p_salon) where salon_id = p_salon;
$$;

create function public._uc_depouiller(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare elu uuid; voix int; second int; r text; tel boolean;
begin
  select vote, count(*), lead(count(*)) over (order by count(*) desc) into elu, voix, second
    from public.undercover_cartes where salon_id = p_salon and not sorti and vote is not null
    group by vote order by count(*) desc limit 1;
  if elu is null or voix = second then
    update public.undercover set phase = 'sortie', sorti = null, essai = null, fin_le = null where salon_id = p_salon;
    return;
  end if;
  update public.undercover_cartes set sorti = true where salon_id = p_salon and place = elu returning role into r;
  select avec_telephone into tel from public.places where id = elu;
  if r = 'white' then
    update public.undercover set phase = 'devine', sorti = elu, essai = null, fin_le = now() + case when tel then interval '45 seconds' else interval '75 seconds' end where salon_id = p_salon;
  else
    update public.undercover set phase = 'sortie', sorti = elu, essai = null, fin_le = null, gagnant = public._uc_issue(p_salon) where salon_id = p_salon;
  end if;
end $$;

-- Fait avancer la partie quand tout le monde a fini : cartes vues, ou votes reçus.
create function public._uc_suite(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ph text;
begin
  select phase into ph from public.undercover where salon_id = p_salon;
  if ph = 'cartes' and not exists (select 1 from public.undercover_cartes where salon_id = p_salon and not sorti and not vu) then
    update public.undercover set phase = 'commence' where salon_id = p_salon;
  elsif ph = 'vote' and not exists (select 1 from public.undercover_cartes where salon_id = p_salon and not sorti and not a_vote) then
    perform public._uc_depouiller(p_salon);
  end if;
end $$;

-- Quelqu'un quitte le salon en pleine partie : elle continue sans lui, ou s'arrête si elle n'a plus de sens.
create function public._uc_depart(p_salon uuid, p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.undercover; g text;
begin
  select * into u from public.undercover where salon_id = p_salon;
  if not found or u.phase = 'fin' then return; end if;
  update public.undercover_cartes set parti = true, sorti = true, demande = false, vote = null where salon_id = p_salon and place = p_place and not parti;
  if not found then return; end if;
  g := public._uc_issue(p_salon);
  if u.phase = 'cartes' and (g is not null or (select count(*) from public.undercover_cartes where salon_id = p_salon and not sorti) < 3) then
    delete from public.undercover where salon_id = p_salon;
    update public.salons set statut = 'attente' where id = p_salon;
    return;
  end if;
  if u.phase = 'devine' then
    if u.sorti = p_place then perform public._uc_rate(p_salon, null); end if;
    return;
  end if;
  if u.phase = 'sortie' then
    update public.undercover set gagnant = coalesce(gagnant, g) where salon_id = p_salon;
    return;
  end if;
  if g is not null then perform public._uc_finir(p_salon, g); return; end if;
  if u.commence = p_place then
    update public.undercover set commence = (select place from public.undercover_cartes where salon_id = p_salon and not sorti order by gen_random_uuid() limit 1) where salon_id = p_salon;
  end if;
  -- Ceux qui avaient voté contre lui peuvent revoter.
  update public.undercover_cartes set vote = null, a_vote = false where salon_id = p_salon and vote = p_place;
  perform public._uc_suite(p_salon);
end $$;

-- ------------------------------------------------------------- Actions
-- Verrouille le salon et vérifie que ce téléphone tient bien la place.
create function public._uc_ma_place(p_place uuid, p_phase text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  select salon_id into s from public.places where id = p_place and tenu_par = public._moi();
  if not found then raise exception 'refuse'; end if;
  perform 1 from public.salons where id = s for update;
  if not exists (select 1 from public.undercover u join public.undercover_cartes c using (salon_id)
                 where u.salon_id = s and u.phase = p_phase and c.place = p_place and not c.parti) then return null; end if;
  return s;
end $$;

create function public.undercover_lancer(p_salon uuid, p_reglages jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  if exists (select 1 from public.salons where id = p_salon and statut = 'en_cours') then return; end if;
  delete from public.undercover where salon_id = p_salon;
  insert into public.undercover (salon_id, reglages) values (p_salon, p_reglages);
  perform public._uc_distribuer(p_salon);
  update public.salons set statut = 'en_cours', jeu = 'Undercover' where id = p_salon;
  perform public._prevenir(p_salon);
end $$;

create function public.undercover_vu(p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._uc_ma_place(p_place, 'cartes');
begin
  if s is null then return; end if;
  update public.undercover_cartes set vu = true where salon_id = s and place = p_place;
  perform public._uc_suite(s);
  perform public._prevenir(s);
end $$;

-- Un joueur connaît déjà les mots : il demande à l'hôte de les changer.
create function public.undercover_demander(p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._uc_ma_place(p_place, 'cartes');
begin
  if s is null then return; end if;
  update public.undercover_cartes set demande = true where salon_id = s and place = p_place;
  perform public._prevenir(s);
end $$;

create function public.undercover_garder(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  update public.undercover_cartes set demande = false where salon_id = p_salon and demande;
  perform public._prevenir(p_salon);
end $$;

-- p_donne évite de changer deux fois si l'hôte touche deux fois le bouton.
create function public.undercover_changer(p_salon uuid, p_donne int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  update public.undercover set donne = donne + 1 where salon_id = p_salon and phase = 'cartes' and donne = p_donne;
  if not found then return; end if;
  perform public._uc_distribuer(p_salon);
  perform public._prevenir(p_salon);
end $$;

-- Les boutons de l'hôte. Une étape déjà passée ne fait rien.
create function public.undercover_avancer(p_salon uuid, p_vers text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.undercover;
begin
  perform public._salon_hote(p_salon);
  select * into u from public.undercover where salon_id = p_salon;
  if not found then return; end if;
  if p_vers = 'commence' and u.phase = 'cartes' then
    update public.undercover set phase = 'commence' where salon_id = p_salon;
  elsif p_vers = 'debat' and (u.phase = 'commence' or (u.phase = 'sortie' and u.gagnant is null)) then
    update public.undercover set phase = 'debat', tour = tour + (u.phase = 'sortie')::int, sorti = null, essai = null,
      fin_le = now() + make_interval(mins => (reglages ->> 'minutes')::int) where salon_id = p_salon;
  elsif p_vers = 'vote' and u.phase = 'debat' then
    update public.undercover_cartes set vote = null, a_vote = false where salon_id = p_salon;
    -- 30 secondes de plus par joueur sans téléphone, le temps de se passer celui de l'hôte.
    update public.undercover set phase = 'vote', fin_le = now() + interval '60 seconds' + interval '30 seconds' * (
      select count(*) from public.undercover_cartes c join public.places p on p.id = c.place
      where c.salon_id = p_salon and not c.sorti and not p.avec_telephone) where salon_id = p_salon;
  elsif p_vers = 'depouiller' and u.phase = 'vote' then perform public._uc_depouiller(p_salon);
  elsif p_vers = 'passer' and u.phase = 'devine' then perform public._uc_rate(p_salon, null);
  elsif p_vers = 'fin' and u.phase = 'sortie' and u.gagnant is not null then perform public._uc_finir(p_salon, u.gagnant);
  else return;
  end if;
  perform public._prevenir(p_salon);
end $$;

create function public.undercover_minute(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  update public.undercover set fin_le = greatest(fin_le, now()) + interval '1 minute'
    where salon_id = p_salon and phase = 'debat' and fin_le < now() + interval '30 minutes';
  if found then perform public._prevenir(p_salon); end if;
end $$;

create function public.undercover_voter(p_place uuid, p_cible uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._uc_ma_place(p_place, 'vote');
begin
  if s is null then return; end if;
  if p_cible = p_place or not exists (select 1 from public.undercover_cartes where salon_id = s and place = p_cible and not sorti) then raise exception 'refuse'; end if;
  update public.undercover_cartes set vote = p_cible, a_vote = true where salon_id = s and place = p_place and not sorti and not a_vote;
  if not found then return; end if;
  perform public._uc_suite(s);
  perform public._prevenir(s);
end $$;

create function public.undercover_deviner(p_place uuid, p_mot text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._uc_ma_place(p_place, 'devine'); u public.undercover;
begin
  if s is null then return; end if;
  select * into u from public.undercover where salon_id = s;
  if u.sorti <> p_place then raise exception 'refuse'; end if;
  if public._uc_trouve(p_mot, u.mot_civil, u.mot_under) then
    update public.undercover set essai = left(trim(p_mot), 40) where salon_id = s;
    perform public._uc_finir(s, 'white');
  else
    perform public._uc_rate(s, left(trim(p_mot), 40));
  end if;
  perform public._prevenir(s);
end $$;

-- Le temps est écoulé : n'importe quel téléphone du salon peut le signaler, le serveur vérifie.
create function public.undercover_temps(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.undercover;
begin
  if not public._est_membre(p_salon) then raise exception 'refuse'; end if;
  perform 1 from public.salons where id = p_salon for update;
  select * into u from public.undercover where salon_id = p_salon and fin_le <= now();
  if not found then return; end if;
  if u.phase = 'vote' then perform public._uc_depouiller(p_salon);
  elsif u.phase = 'devine' then perform public._uc_rate(p_salon, null);
  else return;
  end if;
  perform public._prevenir(p_salon);
end $$;

-- ------------------------------------------------------------- Ce que voit ce téléphone
-- Un rôle n'est montré que si le joueur est sorti ou parti, ou à la fin. La carte d'un undercover ne le prévient pas.
create function public._uc_vue(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id, 'donne', u.donne, 'tour', u.tour, 'phase', u.phase, 'reglages', u.reglages,
    'reste', case when u.fin_le is not null then greatest(0, round(extract(epoch from u.fin_le - now()) * 1000))::int end,
    'commence', u.commence, 'sorti', u.sorti, 'essai', u.essai, 'gagnant', u.gagnant,
    'infiltres', case when u.phase = 'sortie' then (select count(*) from public.undercover_cartes where salon_id = p_salon and role <> 'civil' and not sorti) end,
    'egaux', case when u.phase = 'sortie' and u.sorti is null then (select jsonb_agg(vote) from (
        select vote, count(*) as n, max(count(*)) over () as m from public.undercover_cartes where salon_id = p_salon and vote is not null group by vote) t where n = m) end,
    'mots', case when u.phase = 'fin' then jsonb_build_array(u.mot_civil, u.mot_under) end,
    'joueurs', (select jsonb_agg(jsonb_build_object(
        'id', c.place, 'prenom', c.prenom, 'emoji', c.emoji, 'vu', c.vu, 'a_vote', c.a_vote, 'sorti', c.sorti, 'parti', c.parti,
        'demande', c.demande and s.hote = auth.uid(),
        'score', coalesce(p.score, 0),
        'role', case when u.phase = 'fin' or c.sorti then c.role end) order by c.ordre)
      from public.undercover_cartes c left join public.places p on p.id = c.place where c.salon_id = p_salon),
    'cartes', (select coalesce(jsonb_agg(jsonb_build_object(
        'place', c.place, 'white', c.role = 'white', 'mot', case c.role when 'civil' then u.mot_civil when 'under' then u.mot_under end,
        'demande', c.demande) order by p.avec_telephone desc, c.ordre), '[]'::jsonb)
      from public.undercover_cartes c join public.places p on p.id = c.place
      where c.salon_id = p_salon and p.tenu_par = auth.uid()))
  from public.undercover u join public.salons s on s.id = u.salon_id where u.salon_id = p_salon;
$$;

create or replace function public.lire_salon(p_code text) returns jsonb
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
      from public.places p join public.profils f on f.id = p.tenu_par where p.salon_id = s.id),
    'partie', public._uc_vue(s.id))
  from public.salons s
  where s.code = upper(trim(p_code)) and public._est_membre(s.id);
$$;

-- Les deux façons de sortir d'un salon préviennent aussi la partie.
create or replace function public._partir(p_salon uuid, p_profil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare suivant uuid; etait_hote boolean; p uuid;
begin
  select hote is not distinct from p_profil into etait_hote from public.salons where id = p_salon for update;
  if etait_hote then
    select tenu_par into suivant from public.places
      where salon_id = p_salon and avec_telephone and tenu_par <> p_profil
      order by (vu_le < now() - interval '60 seconds'), arrive_le limit 1;
    if suivant is null then
      delete from public.undercover where salon_id = p_salon;
      delete from public.places where salon_id = p_salon;
      update public.salons set statut = 'ferme', hote = null where id = p_salon;
    else
      perform public._nommer_hote(p_salon, suivant);
    end if;
  end if;
  for p in delete from public.places where salon_id = p_salon and tenu_par = p_profil returning id loop
    perform public._uc_depart(p_salon, p);
  end loop;
  perform public._prevenir(p_salon);
end $$;

create or replace function public.retirer_place(p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  select salon_id into s from public.places where id = p_place;
  perform public._salon_hote(s);
  delete from public.places where id = p_place and not (avec_telephone and tenu_par = public._moi());
  if found then perform public._uc_depart(s, p_place); end if;
  perform public._prevenir(s);
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as nom, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like '\_uc\_%' or p.proname like 'undercover\_%')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.nom);
    if left(f.proname, 1) <> '_' then execute format('grant execute on function %s to authenticated', f.nom); end if;
  end loop;
end $$;
