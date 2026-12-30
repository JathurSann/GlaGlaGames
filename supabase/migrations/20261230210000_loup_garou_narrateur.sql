-- Loup-Garou : un narrateur qui lit la nuit, la petite fille, le voleur et le maire. Et 18 joueurs par salon.
-- Avec un narrateur, la phase « recit » remplace « nuit » et « nuit2 » : tout le monde ferme les yeux, `moment` dit quel rôle est appelé.
-- Sans narrateur, rien ne change : tout le monde répond en même temps sur son écran.

alter table public.loup drop constraint loup_phase_check, add constraint loup_phase_check
  check (phase in ('cartes', 'nuit', 'nuit2', 'recit', 'matin', 'chasse', 'tir', 'election', 'mairie', 'debat', 'vote', 'resultat', 'tranche', 'sortie', 'succession', 'fin'));
alter table public.loup
  -- Celui qui raconte. Il est dans le salon, mais pas dans loup_joueurs.
  add column narrateur uuid,
  add column moment text,
  -- 0 : le rôle appelé joue. 1 : il a fini, il se rendort.
  add column pas int not null default 0,
  -- Les deux cartes que le voleur n'a pas prises.
  add column milieu text[] not null default '{}',
  -- Un maire sorti garde sa place ici jusqu'à ce qu'il ait choisi la suite.
  add column maire uuid;
alter table public.loup_joueurs drop constraint loup_joueurs_role_check, add constraint loup_joueurs_role_check
  check (role in ('loup', 'village', 'voyante', 'sorciere', 'chasseur', 'cupidon', 'fille', 'voleur'));
-- Ce que la petite fille a vu cette nuit : deux joueurs, ou rien si les loups l'ont trouvée.
alter table public.loup_joueurs add column epie uuid[];

create or replace function public._lg_regler(r jsonb, n int) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; loups int := least(n / 3, greatest(1, coalesce((r ->> 'loups')::int, 1))); place int; x jsonb;
begin
  x := jsonb_build_object('loups', loups, 'maire', coalesce((r ->> 'maire')::boolean, false), 'voleur', coalesce((r ->> 'voleur')::boolean, false),
    'minutes', least(10, greatest(1, coalesce((r ->> 'minutes')::int, 4))),
    'compte', case when r ->> 'compte' = 'gorgees' then 'gorgees' else 'points' end);
  -- Pas plus de pouvoirs que de cartes. Le voleur en ajoute deux, au milieu.
  place := n - loups + case when (x ->> 'voleur')::boolean then 1 else 0 end;
  foreach k in array array['voyante', 'sorciere', 'chasseur', 'cupidon', 'fille'] loop
    x := x || jsonb_build_object(k, place > 0 and coalesce((r ->> k)::boolean, k <> 'fille'));
    if (x ->> k)::boolean then place := place - 1; end if;
  end loop;
  return x;
end $$;

create or replace function public._lg_issue(p_salon uuid) returns text
language sql stable security definer set search_path = '' as $$
  with j as (select place, role = 'loup' as loup from public.loup_joueurs where salon_id = p_salon and not sorti),
    n as (select count(*) as tous, count(*) filter (where loup) as loups from j),
    c as (select count(*) = 2 and count(*) filter (where loup) = 1 as mixte from j
          where place = any ((select amour from public.loup where salon_id = p_salon)::uuid[]))
  select case when exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'voleur' and not sorti) then null
              when tous = 0 then 'personne' when mixte and tous = 2 then 'amoureux' when mixte then null
              when loups = 0 then 'village' when loups >= tous - loups then 'loups' end from n, c;
$$;

create or replace function public._lg_finir(p_salon uuid, p_gagnant text) returns void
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
    where j.salon_id = p_salon and p.avec_telephone and not j.parti
    union all select u.id, p.tenu_par, false from public.places p where p.id = u.narrateur;
end $$;

-- ------------------------------------------------------------- Le voleur
-- p_carte : 1 ou 2, ou null pour garder sa carte. Il doit prendre un loup si les deux en sont, ou s'il n'y en a aucun autre en jeu.
create function public._lg_voler(p_salon uuid, p_carte int) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; v uuid; oblige boolean; r text;
begin
  select * into u from public.loup where salon_id = p_salon;
  select place into v from public.loup_joueurs where salon_id = p_salon and role = 'voleur' and not sorti;
  if v is null then return; end if;
  oblige := public._lg_oblige(p_salon);
  if p_carte is null and oblige then p_carte := array_position(u.milieu, 'loup'); end if;
  if p_carte is null then r := 'village';
  else
    if p_carte not in (1, 2) or (oblige and u.milieu[p_carte] <> 'loup') then raise exception 'refuse'; end if;
    r := u.milieu[p_carte];
    u.milieu[p_carte] := 'voleur';
    update public.loup set milieu = u.milieu where salon_id = p_salon;
  end if;
  update public.loup_joueurs set role = r where salon_id = p_salon and place = v;
end $$;
create function public._lg_oblige(p_salon uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select 'loup' = any (milieu) and (milieu = array['loup', 'loup'] or not exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'loup' and not sorti))
  from public.loup where salon_id = p_salon;
$$;

create or replace function public._lg_nuit(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Sans narrateur, le voleur choisit en découvrant sa carte. S'il n'a rien fait, il la garde.
  if not exists (select 1 from public.loup where salon_id = p_salon and narrateur is not null) then perform public._lg_voler(p_salon, null); end if;
  update public.loup_joueurs set cible = null, fait = false, epie = null where salon_id = p_salon;
  update public.loup set phase = case when narrateur is null then 'nuit' else 'recit' end, moment = case when narrateur is not null then 'fermer' end, pas = 1, tour = tour + 1, jour = false, victime = null, sortis = '{}', tireur = null, elu = null, egaux = null, revote = false,
    fin_le = case when narrateur is null then public._lg_delai(p_salon, 45) end where salon_id = p_salon;
end $$;

create function public._lg_victime(p_salon uuid) returns void
language sql security definer set search_path = '' as $$
  -- La petite fille prise sur le fait est dévorée à la place de la victime.
  update public.loup set victime = coalesce(
    (select place from public.loup_joueurs where salon_id = p_salon and not sorti and epie = '{}'),
    (select cible from public.loup_joueurs where salon_id = p_salon and role = 'loup' and not sorti and cible is not null
      group by cible order by count(*) desc, gen_random_uuid() limit 1)) where salon_id = p_salon;
$$;
-- Le narrateur appelle le rôle suivant. Un rôle resté au milieu est appelé quand même : sinon on saurait qu'il manque.
create function public._lg_moment(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; ordre text[] := array['fermer', 'voleur', 'cupidon', 'amoureux', 'voyante', 'loup', 'sorciere']; m text; roles text[];
begin
  select * into u from public.loup where salon_id = p_salon;
  select u.milieu || array_agg(role) into roles from public.loup_joueurs where salon_id = p_salon and not sorti;
  if u.moment = 'loup' then perform public._lg_victime(p_salon); end if;
  foreach m in array ordre[array_position(ordre, u.moment) + 1 :] loop
    if (case m when 'voleur' then u.tour = 1 and not 'voleur' = any (u.milieu) and m = any (roles) when 'cupidon' then u.tour = 1 and m = any (roles)
         when 'amoureux' then u.tour = 1 and 'cupidon' = any (roles) else m = any (roles) end) then
      update public.loup set moment = m, pas = 0 where salon_id = p_salon;
      return;
    end if;
  end loop;
  perform public._lg_matin(p_salon, (select cible from public.loup_joueurs where salon_id = p_salon and role = 'sorciere' and not sorti));
end $$;

create or replace function public._lg_apres_loups(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  perform public._lg_victime(p_salon);
  select * into u from public.loup where salon_id = p_salon;
  -- Le second temps a lieu tant que la sorcière est là, même sans potion : sinon on saurait qu'elle n'en a plus.
  if exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'sorciere' and not sorti) or 'sorciere' = any (u.milieu)
    or (u.tour = 1 and (u.amour is not null or 'cupidon' = any (u.milieu))) then
    update public.loup_joueurs set cible = null, fait = false where salon_id = p_salon;
    update public.loup set phase = 'nuit2', fin_le = public._lg_delai(p_salon, 30) where salon_id = p_salon;
  else perform public._lg_matin(p_salon, null);
  end if;
end $$;

create or replace function public._lg_depouiller(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare tetes uuid[];
begin
  -- La voix du maire compte double.
  select array_agg(cible) into tetes from (
    select cible, sum(voix) as n, max(sum(voix)) over () as m from (
      select j.*, case when j.place = u.maire then 2 else 1 end as voix from public.loup_joueurs j join public.loup u using (salon_id)) j where salon_id = p_salon and not sorti and fait and cible is not null group by cible) t where n = m;
  update public.loup set phase = 'resultat', fin_le = null,
    elu = case when cardinality(tetes) = 1 then tetes[1] end, egaux = case when cardinality(tetes) > 1 then tetes end where salon_id = p_salon;
end $$;

-- Le chasseur sorti seul tire aussitôt. Avec un narrateur, le village apprend d'abord qui sort.
create or replace function public._lg_sortir(p_salon uuid, p_qui uuid[], p_phase text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; morts uuid[]; t uuid;
begin
  select * into u from public.loup where salon_id = p_salon;
  if u.amour && p_qui then p_qui := p_qui || u.amour; end if;
  with s as (update public.loup_joueurs set sorti = true where salon_id = p_salon and place = any (p_qui) and not sorti returning place, ordre, role)
    select coalesce(array_agg(place order by array_position(p_qui, place)), '{}'), (array_agg(place) filter (where role = 'chasseur'))[1] into morts, t from s;
  if not exists (select 1 from public.loup_joueurs where salon_id = p_salon and not sorti) then t := null; end if;
  update public.loup set sortis = morts, tireur = t,
    phase = case when t is not null and cardinality(morts) = 1 and u.narrateur is null then 'chasse' else p_phase end,
    fin_le = case when t is not null and cardinality(morts) = 1 and u.narrateur is null then public._lg_delai_tir(t) end,
    gagnant = case when t is null then public._lg_issue(p_salon) end
    where salon_id = p_salon;
end $$;
-- ------------------------------------------------------------- Le maire
create function public._lg_elire(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.loup set phase = 'mairie', fin_le = null, maire = coalesce(
    (select cible from public.loup_joueurs where salon_id = p_salon and not sorti and fait and cible is not null group by cible order by count(*) desc, gen_random_uuid() limit 1),
    (select place from public.loup_joueurs where salon_id = p_salon and not sorti order by gen_random_uuid() limit 1)) where salon_id = p_salon;
end $$;
-- Après une sortie, une fois le chasseur et le maire servis : l'élection, le débat ou la nuit.
create function public._lg_continuer(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  select * into u from public.loup where salon_id = p_salon;
  if exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = u.maire and sorti) then
    update public.loup set phase = 'succession', fin_le = public._lg_delai_tir(u.maire) where salon_id = p_salon;
  elsif not u.jour then perform public._lg_nuit(p_salon);
  elsif (u.reglages ->> 'maire')::boolean and u.maire is null then
    update public.loup_joueurs set cible = null, fait = false where salon_id = p_salon;
    update public.loup set phase = 'election', sortis = '{}', fin_le = public._lg_delai(p_salon, 60) where salon_id = p_salon;
  else
    update public.loup set phase = 'debat', jour = false, sortis = '{}', fin_le = now() + make_interval(mins => (reglages ->> 'minutes')::int) where salon_id = p_salon;
  end if;
end $$;
-- p_cible null : le maire n'a pas choisi, le village en élira un autre le lendemain.
create function public._lg_succeder(p_salon uuid, p_cible uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.loup set maire = p_cible where salon_id = p_salon;
  perform public._lg_continuer(p_salon);
end $$;

create or replace function public._lg_suite(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ph text;
begin
  select phase into ph from public.loup where salon_id = p_salon;
  if ph = 'cartes' then
    if not exists (select 1 from public.loup_joueurs where salon_id = p_salon and not sorti and not vu) then perform public._lg_nuit(p_salon); end if;
  elsif ph in ('nuit', 'nuit2', 'vote', 'election') and not exists (select 1 from public.loup_joueurs where salon_id = p_salon and not sorti and not fait) then
    if ph = 'nuit' then perform public._lg_apres_loups(p_salon);
    elsif ph = 'nuit2' then perform public._lg_matin(p_salon, (select cible from public.loup_joueurs where salon_id = p_salon and role = 'sorciere' and not sorti));
    elsif ph = 'election' then perform public._lg_elire(p_salon);
    else perform public._lg_depouiller(p_salon);
    end if;
  end if;
end $$;

-- Le narrateur est parti : la partie continue sans lui. La nuit en cours recommence, chacun sur son écran.
create function public._lg_sans_narrateur(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  update public.loup set narrateur = null where salon_id = p_salon returning * into u;
  if u.phase = 'recit' then
    update public.loup set tour = tour - 1 where salon_id = p_salon;
    perform public._lg_nuit(p_salon);
  end if;
end $$;

create or replace function public._lg_depart(p_salon uuid, p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; g text;
begin
  select * into u from public.loup where salon_id = p_salon;
  if not found or u.phase = 'fin' then return; end if;
  if u.narrateur = p_place then perform public._lg_sans_narrateur(p_salon); return; end if;
  update public.loup_joueurs set parti = true, sorti = true, cible = null where salon_id = p_salon and place = p_place and not parti;
  if not found then return; end if;
  if u.phase = 'cartes' and ((select count(*) from public.loup_joueurs where salon_id = p_salon and not sorti) < 5 or public._lg_issue(p_salon) is not null) then
    delete from public.loup where salon_id = p_salon;
    update public.salons set statut = 'attente' where id = p_salon;
    return;
  end if;
  if not p_place = any (u.sortis) and p_place = any (u.amour) then u.amour := null; end if;
  update public.loup set amour = u.amour, victime = nullif(victime, p_place), elu = nullif(elu, p_place) where salon_id = p_salon;
  -- Le maire s'en va sans choisir la suite : on en élira un autre.
  if u.maire = p_place then update public.loup set maire = null where salon_id = p_salon; end if;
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
  if u.phase = 'succession' and u.maire = p_place then perform public._lg_continuer(p_salon); return;
  elsif u.phase = 'mairie' and u.maire = p_place then update public.loup set jour = true where salon_id = p_salon; perform public._lg_continuer(p_salon); return;
  elsif u.phase = 'tranche' and u.maire = p_place then perform public._lg_nuit(p_salon); return;
  end if;
  if p_place = any (u.egaux) then
    -- Il ne reste plus d'égalité à départager : on revote entre tous.
    update public.loup set egaux = null, revote = false where salon_id = p_salon;
    if u.phase in ('vote', 'tranche') then perform public._lg_voter(p_salon); return; end if;
  end if;
  -- Ceux qui l'avaient choisi peuvent choisir quelqu'un d'autre.
  update public.loup_joueurs set cible = null, fait = false where salon_id = p_salon and cible = p_place and not sorti;
  -- C'était à son tour d'agir : le narrateur peut continuer.
  if u.phase = 'recit' and u.pas = 0 and exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = p_place and role = u.moment)
    and not exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = u.moment and not sorti and not fait) then
    update public.loup set pas = 1 where salon_id = p_salon;
  end if;
  perform public._lg_suite(p_salon);
end $$;

-- ------------------------------------------------------------- Actions
-- Celui qui fait avancer la partie : l'hôte, ou le narrateur.
create function public._lg_meneur(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.salons where id = p_salon and statut <> 'ferme' for update;
  if not exists (select 1 from public.salons where id = p_salon and hote = public._moi() and statut <> 'ferme')
    and not exists (select 1 from public.loup u join public.places p on p.id = u.narrateur where u.salon_id = p_salon and p.tenu_par = public._moi()) then raise exception 'pas_hote'; end if;
end $$;
-- La nuit, le narrateur peut répondre à la place de n'importe qui : un joueur sans téléphone lui montre du doigt.
create or replace function public._lg_ma_place(p_place uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  select salon_id into s from public.places where id = p_place and tenu_par = public._moi();
  if s is null then
    select u.salon_id into s from public.loup_joueurs j join public.loup u using (salon_id) join public.places p on p.id = u.narrateur
      where j.place = p_place and u.phase = 'recit' and p.tenu_par = public._moi();
  end if;
  if s is null then raise exception 'refuse'; end if;
  perform 1 from public.salons where id = s for update;
  return s;
end $$;

create or replace function public.loup_lancer(p_salon uuid, p_reglages jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare n int; r jsonb; roles text[]; conteur uuid; k int;
begin
  perform public._salon_hote(p_salon);
  if exists (select 1 from public.salons where id = p_salon and statut = 'en_cours') then return; end if;
  select id into conteur from public.places where salon_id = p_salon and avec_telephone and id::text = p_reglages ->> 'narrateur';
  select count(*) into n from public.places where salon_id = p_salon and id is distinct from conteur;
  if n < 5 then raise exception 'pas_assez'; end if;
  r := public._lg_regler(p_reglages, n);
  roles := array_fill('loup'::text, array[(r ->> 'loups')::int]);
  select roles || coalesce(array_agg(x), '{}') into roles from unnest(array['voyante', 'sorciere', 'chasseur', 'cupidon', 'fille']) x where (r ->> x)::boolean;
  if (r ->> 'voleur')::boolean then
    -- Le voleur est toujours en jeu. Le reste est mélangé, et deux cartes restent au milieu.
    k := n + 1 - cardinality(roles);
    if k > 0 then roles := roles || array_fill('village'::text, array[k]); end if;
    select array_agg(x order by gen_random_uuid()) into roles from unnest(roles) x;
  end if;
  perform public._effacer_parties(p_salon);
  insert into public.loup (salon_id, reglages, narrateur, milieu)
    values (p_salon, r, conteur, case when (r ->> 'voleur')::boolean then roles[1:2] else '{}' end);
  if (r ->> 'voleur')::boolean then roles := array['voleur'] || roles[3:]; end if;
  insert into public.loup_joueurs (salon_id, place, ordre, prenom, emoji, role)
    select p_salon, id, ordre, prenom, emoji, coalesce(roles[h], 'village')
    from (select p.*, row_number() over (order by p.arrive_le) as ordre, row_number() over (order by gen_random_uuid()) as h from public.places p
      where p.salon_id = p_salon and p.id is distinct from conteur) t;
  update public.salons set statut = 'en_cours', jeu = 'Loup-Garou' where id = p_salon;
  perform public._prevenir(p_salon);
end $$;

-- Le voleur prend une des deux cartes (1 ou 2), ou garde la sienne (null). Sans narrateur, en découvrant sa carte ; avec, quand on l'appelle.
create function public.loup_voler(p_place uuid, p_carte int) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._lg_ma_place(p_place); u public.loup;
begin
  select * into u from public.loup where salon_id = s;
  if not exists (select 1 from public.loup_joueurs where salon_id = s and place = p_place and role = 'voleur' and not sorti)
    or not ((u.phase = 'cartes' and u.narrateur is null) or (u.phase = 'recit' and u.moment = 'voleur' and u.pas = 0)) then return; end if;
  if p_carte is null and public._lg_oblige(s) then raise exception 'refuse'; end if;
  perform public._lg_voler(s, p_carte);
  if u.phase = 'recit' then update public.loup set pas = 1 where salon_id = s; end if;
  perform public._prevenir(s);
end $$;

create or replace function public.loup_vu(p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._lg_ma_place(p_place);
begin
  update public.loup_joueurs j set vu = true from public.loup u where u.salon_id = s and u.phase = 'cartes' and j.salon_id = s and j.place = p_place and not j.sorti
    and (j.role <> 'voleur' or u.narrateur is not null);
  if not found then return; end if;
  perform public._lg_suite(s);
  perform public._prevenir(s);
end $$;

create or replace function public.loup_agir(p_place uuid, p_tour int, p_action text, p_a uuid default null, p_b uuid default null, p_vie boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._lg_ma_place(p_place); u public.loup; j public.loup_joueurs; c public.loup_joueurs; recit boolean := false;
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
  if p_action = 'succeder' then
    if u.phase <> 'succession' or u.maire <> p_place then return; end if;
    if p_a is null then raise exception 'refuse'; end if;
    perform public._lg_succeder(s, p_a);
    perform public._prevenir(s);
    return;
  end if;
  if j.sorti or j.fait then return; end if;
  if p_action = 'trancher' then
    if u.phase <> 'tranche' or u.maire <> p_place then return; end if;
    if p_a is null or not p_a = any (u.egaux) then raise exception 'refuse'; end if;
    perform public._lg_sortir(s, array[p_a], 'sortie');
    perform public._prevenir(s);
    return;
  end if;
  -- La nuit racontée : seul le rôle appelé joue.
  if u.phase = 'recit' then
    if u.pas <> 0 or j.role <> u.moment then return; end if;
    u.phase := case when u.moment = 'sorciere' then 'nuit2' else 'nuit' end;
    recit := true;
  end if;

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
      if recit then perform public._prevenir(s); end if;
      return;
    end if;
    update public.loup_joueurs set cible = p_a, fait = p_action = 'choisir' where salon_id = s and place = p_place;
  elsif u.phase = 'nuit' and p_action = 'espionner' and j.role = 'fille' then
    -- Deux joueurs, dont un loup. Une fois sur trois, les loups la trouvent.
    if j.epie is not null then return; end if;
    update public.loup_joueurs set epie = case when random() < 1.0 / 3 then '{}'::uuid[] else (select array_agg(place order by gen_random_uuid()) from (
        (select place from public.loup_joueurs where salon_id = s and not sorti and role = 'loup' order by gen_random_uuid() limit 1)
        union all (select place from public.loup_joueurs where salon_id = s and not sorti and role <> 'loup' and place <> p_place order by gen_random_uuid() limit 1)) x) end
      where salon_id = s and place = p_place;
    return;
  elsif u.phase = 'nuit' and p_action = 'dormir' and (j.role = 'voyante' and j.cible is not null or j.role = 'fille' and j.epie is not null) then
    update public.loup_joueurs set fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'nuit2' and p_action = 'dormir' and j.role <> 'sorciere' then
    update public.loup_joueurs set fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'nuit2' and p_action = 'potions' and j.role = 'sorciere' then
    if p_a is not null and not u.mort then raise exception 'refuse'; end if;
    if p_vie and u.vie and u.victime is not null then update public.loup set vie = false, victime = null where salon_id = s; end if;
    if p_a is not null then update public.loup set mort = false where salon_id = s; end if;
    update public.loup_joueurs set cible = p_a, fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'vote' and p_action = 'voter' then
    -- Les amoureux ne votent pas l'un contre l'autre. Si c'est leur seul choix, ils s'abstiennent.
    if p_a is null then
      if exists (select 1 from public.loup_joueurs o where o.salon_id = s and not o.sorti and o.place <> p_place and (not u.revote or o.place = any (u.egaux))
        and not coalesce(p_place = any (u.amour) and o.place = any (u.amour), false)) then raise exception 'refuse'; end if;
    elsif p_a = p_place or (u.revote and not p_a = any (u.egaux)) or (p_place = any (u.amour) and p_a = any (u.amour)) then raise exception 'refuse'; end if;
    update public.loup_joueurs set cible = p_a, fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'election' and p_action = 'elire' then
    if p_a is null then raise exception 'refuse'; end if;
    update public.loup_joueurs set cible = p_a, fait = true where salon_id = s and place = p_place;
  else return;
  end if;
  if recit and not exists (select 1 from public.loup_joueurs where salon_id = s and role = u.moment and not sorti and not fait) then
    update public.loup set pas = 1 where salon_id = s;
  end if;
  perform public._lg_suite(s);
  perform public._prevenir(s);
end $$;

create or replace function public.loup_avancer(p_salon uuid, p_tour int, p_de text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  perform public._lg_meneur(p_salon);
  select * into u from public.loup where salon_id = p_salon and tour = p_tour and phase = p_de;
  if not found then return; end if;
  if u.phase = 'cartes' then perform public._lg_nuit(p_salon);
  elsif u.phase = 'recit' then
    if u.pas = 0 then
      -- Personne n'a cette carte, ou le narrateur passe son tour.
      if u.moment = 'voleur' then perform public._lg_voler(p_salon, null); end if;
      update public.loup set pas = 1 where salon_id = p_salon;
    else perform public._lg_moment(p_salon);
    end if;
  elsif u.phase in ('matin', 'tir', 'sortie') then
    if u.gagnant is not null then perform public._lg_finir(p_salon, u.gagnant);
    elsif u.tireur is not null then update public.loup set phase = 'chasse', fin_le = public._lg_delai_tir(u.tireur) where salon_id = p_salon;
    else perform public._lg_continuer(p_salon);
    end if;
  elsif u.phase = 'election' then perform public._lg_elire(p_salon);
  elsif u.phase = 'mairie' then
    update public.loup set jour = true where salon_id = p_salon;
    perform public._lg_continuer(p_salon);
  elsif u.phase = 'debat' then
    update public.loup set egaux = null, revote = false where salon_id = p_salon;
    perform public._lg_voter(p_salon);
  elsif u.phase = 'vote' then perform public._lg_depouiller(p_salon);
  elsif u.phase = 'resultat' then
    if u.elu is not null then perform public._lg_sortir(p_salon, array[u.elu], 'sortie');
    elsif u.egaux is not null and u.maire is not null then
      update public.loup_joueurs set fait = false where salon_id = p_salon;
      update public.loup set phase = 'tranche', fin_le = public._lg_delai_tir(u.maire) where salon_id = p_salon;
    elsif u.egaux is not null and not u.revote then
      update public.loup set revote = true where salon_id = p_salon;
      perform public._lg_voter(p_salon);
    else perform public._lg_nuit(p_salon);
    end if;
  else return;
  end if;
  perform public._prevenir(p_salon);
end $$;

create or replace function public.loup_minute(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._lg_meneur(p_salon);
  update public.loup set fin_le = greatest(fin_le, now()) + interval '1 minute' where salon_id = p_salon and phase = 'debat' and fin_le < now() + interval '30 minutes';
  if found then perform public._prevenir(p_salon); end if;
end $$;

create or replace function public.loup_temps(p_salon uuid) returns void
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
  elsif u.phase = 'election' then perform public._lg_elire(p_salon);
  elsif u.phase = 'succession' then perform public._lg_succeder(p_salon, null);
  elsif u.phase = 'tranche' then perform public._lg_nuit(p_salon);
  else return;
  end if;
  perform public._prevenir(p_salon);
end $$;

-- ------------------------------------------------------------- Ce que voit ce téléphone
-- Le narrateur voit tout : les cartes, le milieu et ce que chacun choisit pendant la nuit.
create or replace function public._lg_vue(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id, 'reglages', u.reglages, 'phase', u.phase, 'tour', u.tour, 'jour', u.jour,
    'reste', case when u.fin_le is not null then greatest(0, round(extract(epoch from u.fin_le - now()) * 1000))::int end,
    'sortis', to_jsonb(u.sortis), 'tireur', u.tireur, 'elu', u.elu, 'egaux', to_jsonb(u.egaux), 'revote', u.revote, 'gagnant', u.gagnant,
    'narrateur', u.narrateur, 'conteur', v.conteur, 'maire', u.maire,
    'moment', u.moment, 'pas', u.pas, 'milieu', case when v.tout or u.phase = 'fin' then to_jsonb(u.milieu) end, 'potions', case when v.conteur then jsonb_build_object('vie', u.vie, 'mort', u.mort, 'victime', u.victime) end,
    -- Avec le voleur, personne ne sait combien de loups sont en jeu.
    'loups', case when not (u.reglages ->> 'voleur')::boolean or v.tout or u.phase = 'fin' then (select count(*) from public.loup_joueurs where salon_id = p_salon and role = 'loup' and not sorti) end,
    'amour', case when u.phase = 'fin' or v.tout or not exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = any (u.amour) and not sorti) then to_jsonb(u.amour) end,
    'voix', case when u.phase in ('resultat', 'mairie') then (select coalesce(jsonb_agg(jsonb_build_object('de', place, 'pour', cible) order by ordre), '[]'::jsonb)
      from public.loup_joueurs where salon_id = p_salon and fait and cible is not null and not sorti) end,
    'joueurs', (select jsonb_agg(jsonb_build_object('id', j.place, 'prenom', j.prenom, 'emoji', j.emoji, 'vu', j.vu,
        'a_vote', j.fait and (u.phase in ('vote', 'election') or v.conteur), 'cible', case when v.conteur and u.phase = 'recit' then j.cible end, 'sorti', j.sorti, 'parti', j.parti, 'score', coalesce(p.score, 0),
        'role', case when u.phase = 'fin' or j.sorti or v.tout then j.role end) order by j.ordre)
      from public.loup_joueurs j left join public.places p on p.id = j.place where j.salon_id = p_salon),
    'cartes', (select coalesce(jsonb_agg(jsonb_build_object('place', j.place, 'role', j.role, 'cible', j.cible, 'fait', j.fait,
        'meute', case when j.role = 'loup' then (select coalesce(jsonb_agg(jsonb_build_object('id', m.place, 'cible', case when u.phase = 'nuit' or (u.phase = 'recit' and u.moment = 'loup') then m.cible end) order by m.ordre), '[]'::jsonb)
          from public.loup_joueurs m where m.salon_id = p_salon and m.role = 'loup' and m.place <> j.place and not m.sorti) end,
        'vus', (select coalesce(jsonb_agg(jsonb_build_object('id', x.place, 'role', x.role) order by array_position(j.vus, x.place)), '[]'::jsonb)
          from public.loup_joueurs x where x.salon_id = p_salon and x.place = any (j.vus)),
        'epie', to_jsonb(j.epie), 'milieu', case when j.role = 'voleur' and (u.phase = 'cartes' and u.narrateur is null or u.phase = 'recit' and u.moment = 'voleur') then to_jsonb(u.milieu) end,
        'oblige', j.role = 'voleur' and public._lg_oblige(p_salon),
        'amour', case when (u.phase not in ('nuit', 'recit') or u.tour > 1 or u.phase = 'recit' and u.moment not in ('fermer', 'voleur', 'cupidon')) and j.place = any (u.amour) then (array_remove(u.amour, j.place))[1] end,
        'vie', j.role = 'sorciere' and u.vie, 'mort', j.role = 'sorciere' and u.mort,
        'victime', case when j.role = 'sorciere' and (u.phase = 'nuit2' or u.phase = 'recit' and u.moment = 'sorciere') and u.vie and not j.fait then u.victime end) order by p.avec_telephone desc, j.ordre), '[]'::jsonb)
      from public.loup_joueurs j join public.places p on p.id = j.place where j.salon_id = p_salon and p.tenu_par = auth.uid()))
  from public.loup u, lateral (select exists (select 1 from public.places p where p.id = u.narrateur and p.tenu_par = auth.uid()) as conteur) c,
    lateral (select c.conteur, c.conteur or not exists (select 1 from public.loup_joueurs j join public.places p on p.id = j.place
      where j.salon_id = p_salon and p.tenu_par = auth.uid() and (not j.sorti or j.place = u.tireur or j.place = u.maire)) as tout) v
  where u.salon_id = p_salon;
$$;

-- ------------------------------------------------------------- 18 joueurs par salon
create or replace function public.rejoindre_salon(p_code text, p_prenom text, p_emoji text, p_confirme boolean default false) returns text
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
  if n >= 18 then return 'plein'; end if;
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

create or replace function public.ajouter_place(p_salon uuid, p_prenom text, p_emoji text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  if (select count(*) from public.places where salon_id = p_salon) >= 18 then return 'plein'; end if;
  if exists (select 1 from public.places where salon_id = p_salon and lower(prenom) = lower(trim(p_prenom))) then
    return 'meme_prenom';
  end if;
  insert into public.places (salon_id, tenu_par, prenom, emoji, avec_telephone)
    values (p_salon, public._moi(), trim(p_prenom), p_emoji, false);
  perform public._prevenir(p_salon);
  return 'ok';
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as nom, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like '\_lg\_%' or p.proname like 'loup\_%')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.nom);
    if left(f.proname, 1) <> '_' then execute format('grant execute on function %s to authenticated', f.nom); end if;
  end loop;
end $$;
