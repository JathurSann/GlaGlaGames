-- Loup-Garou en salon. Le serveur garde les rôles et les choix de la nuit : chaque téléphone ne reçoit que ce qu'il a le droit de savoir.
-- Les mêmes règles existent en TypeScript (src/jeux/loupgarou/regles.ts) pour jouer sur un seul téléphone.

create table public.loup (
  salon_id uuid primary key references public.salons (id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  reglages jsonb not null,
  phase text not null default 'cartes' check (phase in ('cartes', 'nuit', 'nuit2', 'matin', 'chasse', 'tir', 'debat', 'vote', 'resultat', 'sortie', 'fin')),
  tour int not null default 0,
  -- Vrai du matin au débat, faux après le vote : dit ce qui suit une sortie.
  jour boolean not null default false,
  fin_le timestamptz,
  amour uuid[],
  victime uuid,
  vie boolean not null default true,
  mort boolean not null default true,
  -- Ceux qui viennent de sortir, et le chasseur qui n'a pas encore tiré.
  sortis uuid[] not null default '{}',
  tireur uuid,
  elu uuid,
  -- Les ex æquo du premier vote. `revote` : on est au second.
  egaux uuid[],
  revote boolean not null default false,
  gagnant text check (gagnant in ('village', 'loups', 'amoureux', 'personne'))
);
create table public.loup_joueurs (
  salon_id uuid not null references public.loup (salon_id) on delete cascade,
  place uuid not null,
  ordre int not null,
  prenom text not null,
  emoji text not null,
  role text not null check (role in ('loup', 'village', 'voyante', 'sorciere', 'chasseur', 'cupidon')),
  vu boolean not null default false,
  -- Le choix de l'étape en cours (nuit ou vote), et s'il est validé.
  cible uuid,
  fait boolean not null default false,
  -- Les cartes que la voyante a regardées.
  vus uuid[] not null default '{}',
  sorti boolean not null default false,
  parti boolean not null default false,
  primary key (salon_id, place)
);
alter table public.loup enable row level security;
alter table public.loup_joueurs enable row level security;
revoke all on public.loup, public.loup_joueurs from public, anon, authenticated;

-- ------------------------------------------------------------- Règles
create function public._lg_regler(r jsonb, n int) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'loups', least(n / 3, greatest(1, coalesce((r ->> 'loups')::int, 1))),
    'voyante', coalesce((r ->> 'voyante')::boolean, true),
    'sorciere', coalesce((r ->> 'sorciere')::boolean, true),
    'chasseur', coalesce((r ->> 'chasseur')::boolean, true),
    'cupidon', coalesce((r ->> 'cupidon')::boolean, true),
    'minutes', least(10, greatest(1, coalesce((r ->> 'minutes')::int, 4))),
    'compte', case when r ->> 'compte' = 'gorgees' then 'gorgees' else 'points' end);
$$;

-- Un loup et un villageois amoureux ne gagnent qu'à deux, et tant qu'ils sont là personne d'autre ne gagne.
create function public._lg_issue(p_salon uuid) returns text
language sql stable security definer set search_path = '' as $$
  with j as (select place, role = 'loup' as loup from public.loup_joueurs where salon_id = p_salon and not sorti),
    n as (select count(*) as tous, count(*) filter (where loup) as loups from j),
    c as (select count(*) = 2 and count(*) filter (where loup) = 1 as mixte from j
          where place = any ((select amour from public.loup where salon_id = p_salon)::uuid[]))
  select case when tous = 0 then 'personne' when mixte and tous = 2 then 'amoureux' when mixte then null
              when loups = 0 then 'village' when loups >= tous - loups then 'loups' end from n, c;
$$;

create function public._lg_gagne(p_salon uuid, p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case u.gagnant when 'loups' then j.role = 'loup' when 'village' then j.role <> 'loup' when 'amoureux' then j.place = any (u.amour) else false end
  from public.loup u join public.loup_joueurs j using (salon_id) where u.salon_id = p_salon and j.place = p_place;
$$;

-- 30 secondes de plus par joueur sans téléphone, le temps de se passer celui de l'hôte.
create function public._lg_delai(p_salon uuid, p_secondes int) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select now() + make_interval(secs => p_secondes + 30 * (select count(*) from public.loup_joueurs j join public.places p on p.id = j.place
    where j.salon_id = p_salon and not j.sorti and not p.avec_telephone));
$$;

create function public._lg_finir(p_salon uuid, p_gagnant text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  update public.loup set phase = 'fin', gagnant = p_gagnant, fin_le = null where salon_id = p_salon and phase <> 'fin' returning * into u;
  if not found then return; end if;
  update public.salons set statut = 'attente' where id = p_salon;
  if u.reglages ->> 'compte' = 'points' then
    update public.places p set score = p.score + case p_gagnant when 'village' then 1 when 'loups' then 2 else 3 end
      from public.loup_joueurs j where j.salon_id = p_salon and j.place = p.id and public._lg_gagne(p_salon, j.place);
  end if;
  insert into public.parties (id, jeu, joueurs) values (u.id, 'Loup-Garou', (select count(*) from public.loup_joueurs where salon_id = p_salon));
  insert into public.parties_joueurs (partie_id, profil, gagne)
    select u.id, p.tenu_par, public._lg_gagne(p_salon, j.place)
    from public.loup_joueurs j join public.places p on p.id = j.place
    where j.salon_id = p_salon and p.avec_telephone and not j.parti;
end $$;

create function public._lg_nuit(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.loup_joueurs set cible = null, fait = false where salon_id = p_salon;
  update public.loup set phase = 'nuit', tour = tour + 1, jour = false, victime = null, sortis = '{}', tireur = null, elu = null, egaux = null, revote = false,
    fin_le = public._lg_delai(p_salon, 45) where salon_id = p_salon;
end $$;

-- Fait sortir des joueurs, et leur amoureux avec eux. Si le chasseur en fait partie, il tire avant qu'on compte les camps.
create function public._lg_sortir(p_salon uuid, p_qui uuid[], p_phase text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; morts uuid[]; t uuid;
begin
  select * into u from public.loup where salon_id = p_salon;
  if u.amour && p_qui then p_qui := p_qui || u.amour; end if;
  with s as (update public.loup_joueurs set sorti = true where salon_id = p_salon and place = any (p_qui) and not sorti returning place, ordre, role)
    select coalesce(array_agg(place order by array_position(p_qui, place)), '{}'), (array_agg(place) filter (where role = 'chasseur'))[1] into morts, t from s;
  if not exists (select 1 from public.loup_joueurs where salon_id = p_salon and not sorti) then t := null; end if;
  update public.loup set sortis = morts, tireur = t,
    phase = case when t is not null and cardinality(morts) = 1 then 'chasse' else p_phase end,
    fin_le = case when t is not null and cardinality(morts) = 1 then public._lg_delai_tir(t) end,
    gagnant = case when t is null then public._lg_issue(p_salon) end
    where salon_id = p_salon;
end $$;
create function public._lg_delai_tir(p_place uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select now() + case when (select avec_telephone from public.places where id = p_place) then interval '30 seconds' else interval '60 seconds' end;
$$;

create function public._lg_matin(p_salon uuid, p_empoisonne uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.loup set jour = true where salon_id = p_salon;
  perform public._lg_sortir(p_salon, array_remove(array[(select victime from public.loup where salon_id = p_salon), p_empoisonne], null), 'matin');
end $$;

-- Fin du premier temps de la nuit. Les loups dévorent celui qu'ils ont le plus désigné, au hasard en cas de désaccord.
create function public._lg_apres_loups(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  update public.loup set victime = (select cible from public.loup_joueurs where salon_id = p_salon and role = 'loup' and not sorti and cible is not null
      group by cible order by count(*) desc, gen_random_uuid() limit 1) where salon_id = p_salon returning * into u;
  -- Le second temps a lieu tant que la sorcière est là, même sans potion : sinon on saurait qu'elle n'en a plus.
  if exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'sorciere' and not sorti) or (u.tour = 1 and u.amour is not null) then
    update public.loup_joueurs set cible = null, fait = false where salon_id = p_salon;
    update public.loup set phase = 'nuit2', fin_le = public._lg_delai(p_salon, 30) where salon_id = p_salon;
  else perform public._lg_matin(p_salon, null);
  end if;
end $$;

create function public._lg_voter(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.loup_joueurs set cible = null, fait = false where salon_id = p_salon;
  update public.loup set phase = 'vote', elu = null, fin_le = public._lg_delai(p_salon, 60) where salon_id = p_salon;
end $$;

create function public._lg_depouiller(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare tetes uuid[];
begin
  select array_agg(cible) into tetes from (
    select cible, count(*) as n, max(count(*)) over () as m from public.loup_joueurs where salon_id = p_salon and not sorti and fait and cible is not null group by cible) t where n = m;
  update public.loup set phase = 'resultat', fin_le = null,
    elu = case when cardinality(tetes) = 1 then tetes[1] end, egaux = case when cardinality(tetes) > 1 then tetes end where salon_id = p_salon;
end $$;

-- Le chasseur a tiré, ou laissé passer son temps (p_cible null).
create function public._lg_tirer(p_salon uuid, p_cible uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._lg_sortir(p_salon, case when p_cible is null then '{}'::uuid[] else array[p_cible] end, 'tir');
end $$;

-- Fait avancer la partie quand tout le monde a répondu.
create function public._lg_suite(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ph text;
begin
  select phase into ph from public.loup where salon_id = p_salon;
  if ph = 'cartes' then
    if not exists (select 1 from public.loup_joueurs where salon_id = p_salon and not sorti and not vu) then perform public._lg_nuit(p_salon); end if;
  elsif ph in ('nuit', 'nuit2', 'vote') and not exists (select 1 from public.loup_joueurs where salon_id = p_salon and not sorti and not fait) then
    if ph = 'nuit' then perform public._lg_apres_loups(p_salon);
    elsif ph = 'nuit2' then perform public._lg_matin(p_salon, (select cible from public.loup_joueurs where salon_id = p_salon and role = 'sorciere' and not sorti));
    else perform public._lg_depouiller(p_salon);
    end if;
  end if;
end $$;

-- Quelqu'un quitte le salon en pleine partie. Son amoureux reste, et un chasseur qui s'en va ne tire pas.
create function public._lg_depart(p_salon uuid, p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; g text;
begin
  select * into u from public.loup where salon_id = p_salon;
  if not found or u.phase = 'fin' then return; end if;
  update public.loup_joueurs set parti = true, sorti = true, cible = null where salon_id = p_salon and place = p_place and not parti;
  if not found then return; end if;
  if u.phase = 'cartes' and ((select count(*) from public.loup_joueurs where salon_id = p_salon and not sorti) < 5 or public._lg_issue(p_salon) is not null) then
    delete from public.loup where salon_id = p_salon;
    update public.salons set statut = 'attente' where id = p_salon;
    return;
  end if;
  if not p_place = any (u.sortis) and p_place = any (u.amour) then u.amour := null; end if;
  update public.loup set amour = u.amour, victime = nullif(victime, p_place), elu = nullif(elu, p_place) where salon_id = p_salon;
  if u.tireur = p_place then
    if u.phase = 'chasse' then perform public._lg_tirer(p_salon, null);
    else update public.loup set tireur = null, gagnant = public._lg_issue(p_salon) where salon_id = p_salon;
    end if;
    return;
  end if;
  g := public._lg_issue(p_salon);
  if u.phase in ('matin', 'tir', 'sortie') then
    update public.loup set gagnant = coalesce(gagnant, g) where salon_id = p_salon and tireur is null;
    return;
  elsif u.phase = 'chasse' then
    if not exists (select 1 from public.loup_joueurs where salon_id = p_salon and not sorti) then perform public._lg_tirer(p_salon, null); end if;
    return;
  end if;
  if g is not null then perform public._lg_finir(p_salon, g); return; end if;
  if p_place = any (u.egaux) then
    -- Il ne reste plus d'égalité à départager : on revote entre tous.
    update public.loup set egaux = null, revote = false where salon_id = p_salon;
    if u.phase = 'vote' then perform public._lg_voter(p_salon); return; end if;
  end if;
  -- Ceux qui l'avaient choisi peuvent choisir quelqu'un d'autre.
  update public.loup_joueurs set cible = null, fait = false where salon_id = p_salon and cible = p_place and not sorti;
  perform public._lg_suite(p_salon);
end $$;

-- ------------------------------------------------------------- Actions
create function public._lg_ma_place(p_place uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  select salon_id into s from public.places where id = p_place and tenu_par = public._moi();
  if not found then raise exception 'refuse'; end if;
  perform 1 from public.salons where id = s for update;
  return s;
end $$;

create function public.loup_lancer(p_salon uuid, p_reglages jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare n int; r jsonb; roles text[];
begin
  perform public._salon_hote(p_salon);
  if exists (select 1 from public.salons where id = p_salon and statut = 'en_cours') then return; end if;
  select count(*) into n from public.places where salon_id = p_salon;
  if n < 5 then raise exception 'pas_assez'; end if;
  r := public._lg_regler(p_reglages, n);
  roles := array_fill('loup'::text, array[(r ->> 'loups')::int]);
  select roles || coalesce(array_agg(x), '{}') into roles from unnest(array['voyante', 'sorciere', 'chasseur', 'cupidon']) x where (r ->> x)::boolean;
  perform public._effacer_parties(p_salon);
  insert into public.loup (salon_id, reglages) values (p_salon, r);
  insert into public.loup_joueurs (salon_id, place, ordre, prenom, emoji, role)
    select p_salon, id, ordre, prenom, emoji, coalesce(roles[h], 'village')
    from (select p.*, row_number() over (order by p.arrive_le) as ordre, row_number() over (order by gen_random_uuid()) as h from public.places p where p.salon_id = p_salon) t;
  update public.salons set statut = 'en_cours', jeu = 'Loup-Garou' where id = p_salon;
  perform public._prevenir(p_salon);
end $$;

create function public.loup_vu(p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._lg_ma_place(p_place);
begin
  update public.loup_joueurs j set vu = true from public.loup u where u.salon_id = s and u.phase = 'cartes' and j.salon_id = s and j.place = p_place and not j.sorti;
  if not found then return; end if;
  perform public._lg_suite(s);
  perform public._prevenir(s);
end $$;

-- p_action, la nuit : viser (un loup montre son choix aux autres), choisir (p_a, et p_b pour Cupidon), dormir, potions (p_vie, et p_a pour le poison).
-- Quand le chasseur sort : tirer. Au vote : voter. p_tour évite qu'un choix en retard compte pour la nuit suivante.
create function public.loup_agir(p_place uuid, p_tour int, p_action text, p_a uuid default null, p_b uuid default null, p_vie boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._lg_ma_place(p_place); u public.loup; j public.loup_joueurs; c public.loup_joueurs;
begin
  select * into u from public.loup where salon_id = s and tour = p_tour;
  if not found then return; end if;
  select * into j from public.loup_joueurs where salon_id = s and place = p_place and not parti;
  if not found then return; end if;

  if p_a is not null then
    select * into c from public.loup_joueurs where salon_id = s and place = p_a and not sorti;
    if not found then raise exception 'refuse'; end if;
  end if;

  if p_action = 'tirer' then
    if u.phase <> 'chasse' or u.tireur <> p_place then return; end if;
    if p_a is null then raise exception 'refuse'; end if;
    perform public._lg_tirer(s, p_a);
    perform public._prevenir(s);
    return;
  end if;
  if j.sorti or j.fait then return; end if;

  if u.phase = 'nuit' and p_action in ('viser', 'choisir') then
    if p_a is null or (p_action = 'viser' and j.role <> 'loup') or (j.role = 'loup' and c.role = 'loup') then raise exception 'refuse'; end if;
    if j.role = 'cupidon' and u.tour = 1 then
      if p_b is null or p_b = p_a or not exists (select 1 from public.loup_joueurs where salon_id = s and place = p_b and not sorti) then raise exception 'refuse'; end if;
      update public.loup set amour = array[p_a, p_b] where salon_id = s;
    elsif p_a = p_place then raise exception 'refuse';
    elsif j.role = 'voyante' then
      -- Elle regarde une carte, puis se rendort : la nuit attend qu'elle l'ait vue.
      if j.cible is not null then return; end if;
      update public.loup_joueurs set cible = p_a, vus = array_append(array_remove(vus, p_a), p_a) where salon_id = s and place = p_place;
      return;
    end if;
    update public.loup_joueurs set cible = p_a, fait = p_action = 'choisir' where salon_id = s and place = p_place;
  elsif u.phase = 'nuit' and p_action = 'dormir' and j.role = 'voyante' and j.cible is not null then
    update public.loup_joueurs set fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'nuit2' and p_action = 'dormir' and j.role <> 'sorciere' then
    update public.loup_joueurs set fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'nuit2' and p_action = 'potions' and j.role = 'sorciere' then
    if p_a is not null and not u.mort then raise exception 'refuse'; end if;
    if p_vie and u.vie and u.victime is not null then update public.loup set vie = false, victime = null where salon_id = s; end if;
    if p_a is not null then update public.loup set mort = false where salon_id = s; end if;
    update public.loup_joueurs set cible = p_a, fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'vote' and p_action = 'voter' then
    if p_a is null or p_a = p_place or (u.revote and not p_a = any (u.egaux)) then raise exception 'refuse'; end if;
    update public.loup_joueurs set cible = p_a, fait = true where salon_id = s and place = p_place;
  else return;
  end if;
  perform public._lg_suite(s);
  perform public._prevenir(s);
end $$;

-- Les boutons de l'hôte. p_de est l'étape affichée sur son écran : si elle est déjà passée, rien ne se fait.
create function public.loup_avancer(p_salon uuid, p_tour int, p_de text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  perform public._salon_hote(p_salon);
  select * into u from public.loup where salon_id = p_salon and tour = p_tour and phase = p_de;
  if not found then return; end if;
  if u.phase = 'cartes' then perform public._lg_nuit(p_salon);
  elsif u.phase in ('matin', 'tir', 'sortie') then
    if u.gagnant is not null then perform public._lg_finir(p_salon, u.gagnant);
    elsif u.tireur is not null then update public.loup set phase = 'chasse', fin_le = public._lg_delai_tir(u.tireur) where salon_id = p_salon;
    elsif u.jour then
      update public.loup set phase = 'debat', jour = false, sortis = '{}', fin_le = now() + make_interval(mins => (reglages ->> 'minutes')::int) where salon_id = p_salon;
    else perform public._lg_nuit(p_salon);
    end if;
  elsif u.phase = 'debat' then
    update public.loup set egaux = null, revote = false where salon_id = p_salon;
    perform public._lg_voter(p_salon);
  elsif u.phase = 'vote' then perform public._lg_depouiller(p_salon);
  elsif u.phase = 'resultat' then
    if u.elu is not null then perform public._lg_sortir(p_salon, array[u.elu], 'sortie');
    elsif u.egaux is not null and not u.revote then
      update public.loup set revote = true where salon_id = p_salon;
      perform public._lg_voter(p_salon);
    else perform public._lg_nuit(p_salon);
    end if;
  else return;
  end if;
  perform public._prevenir(p_salon);
end $$;

create function public.loup_minute(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  update public.loup set fin_le = greatest(fin_le, now()) + interval '1 minute' where salon_id = p_salon and phase = 'debat' and fin_le < now() + interval '30 minutes';
  if found then perform public._prevenir(p_salon); end if;
end $$;

-- Le temps est écoulé : n'importe quel téléphone du salon peut le signaler, le serveur vérifie.
create function public.loup_temps(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  if not public._est_membre(p_salon) then raise exception 'refuse'; end if;
  perform 1 from public.salons where id = p_salon for update;
  select * into u from public.loup where salon_id = p_salon and fin_le <= now();
  if not found then return; end if;
  if u.phase = 'nuit' then perform public._lg_apres_loups(p_salon);
  elsif u.phase = 'nuit2' then perform public._lg_matin(p_salon, null);
  elsif u.phase = 'vote' then perform public._lg_depouiller(p_salon);
  elsif u.phase = 'chasse' then perform public._lg_tirer(p_salon, null);
  else return;
  end if;
  perform public._prevenir(p_salon);
end $$;

-- ------------------------------------------------------------- Ce que voit ce téléphone
-- Un rôle n'est montré que si le joueur est sorti, à la fin, ou à quelqu'un dont tous les joueurs sont hors jeu.
-- Personne ne sait qui a déjà répondu la nuit. Le chasseur ne voit rien de plus avant d'avoir tiré.
create function public._lg_vue(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id, 'reglages', u.reglages, 'phase', u.phase, 'tour', u.tour, 'jour', u.jour,
    'reste', case when u.fin_le is not null then greatest(0, round(extract(epoch from u.fin_le - now()) * 1000))::int end,
    'sortis', to_jsonb(u.sortis), 'tireur', u.tireur, 'elu', u.elu, 'egaux', to_jsonb(u.egaux), 'revote', u.revote, 'gagnant', u.gagnant,
    'loups', (select count(*) from public.loup_joueurs where salon_id = p_salon and role = 'loup' and not sorti),
    'amour', case when u.phase = 'fin' or v.tout or not exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = any (u.amour) and not sorti) then to_jsonb(u.amour) end,
    'voix', case when u.phase = 'resultat' then (select coalesce(jsonb_agg(jsonb_build_object('de', place, 'pour', cible) order by ordre), '[]'::jsonb)
      from public.loup_joueurs where salon_id = p_salon and fait and cible is not null and not sorti) end,
    'joueurs', (select jsonb_agg(jsonb_build_object('id', j.place, 'prenom', j.prenom, 'emoji', j.emoji, 'vu', j.vu,
        'a_vote', u.phase = 'vote' and j.fait, 'sorti', j.sorti, 'parti', j.parti, 'score', coalesce(p.score, 0),
        'role', case when u.phase = 'fin' or j.sorti or v.tout then j.role end) order by j.ordre)
      from public.loup_joueurs j left join public.places p on p.id = j.place where j.salon_id = p_salon),
    'cartes', (select coalesce(jsonb_agg(jsonb_build_object('place', j.place, 'role', j.role, 'cible', j.cible, 'fait', j.fait,
        'meute', case when j.role = 'loup' then (select coalesce(jsonb_agg(jsonb_build_object('id', m.place, 'cible', case when u.phase = 'nuit' then m.cible end) order by m.ordre), '[]'::jsonb)
          from public.loup_joueurs m where m.salon_id = p_salon and m.role = 'loup' and m.place <> j.place and not m.sorti) end,
        'vus', (select coalesce(jsonb_agg(jsonb_build_object('id', x.place, 'role', x.role) order by array_position(j.vus, x.place)), '[]'::jsonb)
          from public.loup_joueurs x where x.salon_id = p_salon and x.place = any (j.vus)),
        'amour', case when (u.phase <> 'nuit' or u.tour > 1) and j.place = any (u.amour) then (array_remove(u.amour, j.place))[1] end,
        'vie', j.role = 'sorciere' and u.vie, 'mort', j.role = 'sorciere' and u.mort,
        'victime', case when j.role = 'sorciere' and u.phase = 'nuit2' and u.vie and not j.fait then u.victime end) order by p.avec_telephone desc, j.ordre), '[]'::jsonb)
      from public.loup_joueurs j join public.places p on p.id = j.place where j.salon_id = p_salon and p.tenu_par = auth.uid()))
  from public.loup u, lateral (select not exists (select 1 from public.loup_joueurs j join public.places p on p.id = j.place
      where j.salon_id = p_salon and p.tenu_par = auth.uid() and (not j.sorti or j.place = u.tireur)) as tout) v
  where u.salon_id = p_salon;
$$;

-- ------------------------------------------------------------- Fonctions communes à tous les jeux
create function public._effacer_parties(p_salon uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.undercover where salon_id = p_salon;
  delete from public.purple where salon_id = p_salon;
  delete from public.loup where salon_id = p_salon;
$$;
-- Un joueur s'en va : seul le jeu en cours le remarque.
create function public._depart(p_salon uuid, p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._uc_depart(p_salon, p_place);
  perform public._pu_depart(p_salon, p_place);
  perform public._lg_depart(p_salon, p_place);
end $$;

create or replace function public.undercover_lancer(p_salon uuid, p_reglages jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  if exists (select 1 from public.salons where id = p_salon and statut = 'en_cours') then return; end if;
  perform public._effacer_parties(p_salon);
  insert into public.undercover (salon_id, reglages) values (p_salon, p_reglages);
  perform public._uc_distribuer(p_salon);
  update public.salons set statut = 'en_cours', jeu = 'Undercover' where id = p_salon;
  perform public._prevenir(p_salon);
end $$;

create or replace function public.purple_lancer(p_salon uuid, p_reglages jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare premier uuid;
begin
  perform public._salon_hote(p_salon);
  if exists (select 1 from public.salons where id = p_salon and statut = 'en_cours') then return; end if;
  if (select count(*) from public.places where salon_id = p_salon) < 2 then raise exception 'pas_assez'; end if;
  perform public._effacer_parties(p_salon);
  select id into premier from public.places where salon_id = p_salon order by gen_random_uuid() limit 1;
  insert into public.purple (salon_id, reglages, joueur, paquet)
    values (p_salon, public._pu_regler(p_reglages), premier, (select array_agg(c order by gen_random_uuid()) from generate_series(0, 51) c));
  insert into public.purple_joueurs (salon_id, place, ordre, prenom, emoji)
    select p_salon, id, row_number() over (order by arrive_le), prenom, emoji from public.places where salon_id = p_salon;
  update public.salons set statut = 'en_cours', jeu = 'Purple' where id = p_salon;
  perform public._prevenir(p_salon);
end $$;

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
    'partie', public._uc_vue(s.id), 'purple', public._pu_vue(s.id), 'loup', public._lg_vue(s.id))
  from public.salons s
  where s.code = upper(trim(p_code)) and public._est_membre(s.id);
$$;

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
      perform public._effacer_parties(p_salon);
      delete from public.places where salon_id = p_salon;
      update public.salons set statut = 'ferme', hote = null where id = p_salon;
    else
      perform public._nommer_hote(p_salon, suivant);
    end if;
  end if;
  for p in delete from public.places where salon_id = p_salon and tenu_par = p_profil returning id loop
    perform public._depart(p_salon, p);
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
  if found then
    perform public._depart(s, p_place);
  end if;
  perform public._prevenir(s);
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as nom, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like '\_lg\_%' or p.proname like 'loup\_%' or p.proname in ('_effacer_parties', '_depart'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.nom);
    if left(f.proname, 1) <> '_' then execute format('grant execute on function %s to authenticated', f.nom); end if;
  end loop;
end $$;
