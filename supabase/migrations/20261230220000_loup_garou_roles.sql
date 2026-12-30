-- Loup-Garou : onze rôles de plus, éteints au départ. Salvateur, ancien, idiot du village, bouc émissaire, joueur de flûte, corbeau, renard, enfant sauvage, loup blanc, colosse, singe savant.
-- Les mêmes règles existent en TypeScript (src/jeux/loupgarou/regles.ts) pour jouer sur un seul téléphone.

alter table public.loup drop constraint loup_phase_check, add constraint loup_phase_check
  check (phase in ('cartes', 'nuit', 'nuit2', 'recit', 'matin', 'chasse', 'tir', 'election', 'mairie', 'corbeau', 'debat', 'vote', 'resultat', 'tranche', 'sortie', 'succession', 'bouc', 'fin'));
alter table public.loup drop constraint loup_gagnant_check, add constraint loup_gagnant_check check (gagnant in ('village', 'loups', 'amoureux', 'flute', 'blanc', 'personne'));
alter table public.loup
  -- Cette nuit : le protégé du salvateur, le loup que le loup blanc écarte, le singe savant tombé sur un loup, l'ancien qui a tenu bon.
  add column protege uuid,
  add column blanc uuid,
  add column pris uuid,
  add column tenu uuid,
  -- Celui que le corbeau désigne : deux voix d'avance au prochain vote.
  add column corbeau uuid,
  -- Ceux que la flûte tient, et ceux de cette nuit.
  add column charmes uuid[] not null default '{}',
  add column neufs uuid[] not null default '{}',
  -- Le village a fait sortir son ancien : ses rôles n'ont plus de pouvoir.
  add column perdu boolean not null default false,
  -- Le bouc émissaire qui doit encore choisir qui vote demain, puis son choix et le jour où il compte.
  add column bouc uuid,
  add column votants uuid[],
  add column votants_tour int,
  -- Ce que tout le monde apprend avec la dernière sortie : {colosse, idiot, bouc, memoire}.
  add column dit jsonb not null default '{}';
alter table public.loup_joueurs drop constraint loup_joueurs_role_check, add constraint loup_joueurs_role_check
  check (role in ('loup', 'village', 'voyante', 'sorciere', 'chasseur', 'cupidon', 'fille', 'voleur', 'salvateur', 'ancien', 'idiot', 'bouc', 'flute', 'corbeau', 'renard', 'sauvage', 'blanc', 'colosse', 'singe'));
alter table public.loup_joueurs
  -- Faux : le renard n'a plus de flair, l'ancien a déjà été attaqué, l'idiot a été gracié, le singe savant a joué.
  add column pouvoir boolean not null default true,
  -- Le dernier protégé du salvateur, ou le modèle de l'enfant sauvage.
  add column lien uuid,
  -- Le renard a senti un loup parmi les trois joueurs de `epie`.
  add column flair boolean,
  -- Le tour où l'enfant sauvage est devenu loup : son téléphone le lui dit la nuit suivante.
  add column mue int;

create function public._lg_loup(p_role text) returns boolean
language sql immutable set search_path = '' as $$ select p_role in ('loup', 'blanc') $$;
-- Le loup blanc est appelé avec les loups, puis seul une nuit sur deux.
create function public._lg_joue(p_role text, p_moment text) returns boolean
language sql immutable set search_path = '' as $$ select case when p_moment = 'loup' then public._lg_loup(p_role) else p_role = p_moment end $$;

create or replace function public._lg_regler(r jsonb, n int) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; loups int := least(n / 3, greatest(1, coalesce((r ->> 'loups')::int, 1))); place int; x jsonb;
begin
  x := jsonb_build_object('loups', loups, 'maire', coalesce((r ->> 'maire')::boolean, false), 'voleur', coalesce((r ->> 'voleur')::boolean, false),
    -- Le loup blanc remplace un loup : il lui faut une meute.
    'blanc', loups > 1 and coalesce((r ->> 'blanc')::boolean, false),
    'minutes', least(10, greatest(1, coalesce((r ->> 'minutes')::int, 4))),
    'compte', case when r ->> 'compte' = 'gorgees' then 'gorgees' else 'points' end);
  -- Pas plus de pouvoirs que de cartes. Le voleur en ajoute deux, au milieu.
  place := n - loups + case when (x ->> 'voleur')::boolean then 1 else 0 end;
  foreach k in array public._lg_pouvoirs() loop
    x := x || jsonb_build_object(k, place > 0 and coalesce((r ->> k)::boolean, k in ('voyante', 'sorciere', 'chasseur', 'cupidon')));
    if (x ->> k)::boolean then place := place - 1; end if;
  end loop;
  return x;
end $$;
-- Dans l'ordre où ils gardent leur place quand il manque des cartes. Le voleur et le loup blanc se comptent à part.
create function public._lg_pouvoirs() returns text[]
language sql immutable set search_path = '' as $$
  select array['voyante', 'sorciere', 'chasseur', 'cupidon', 'fille', 'salvateur', 'renard', 'corbeau', 'singe', 'ancien', 'colosse', 'idiot', 'bouc', 'sauvage', 'flute'];
$$;

-- Dans l'ordre : la flûte gagne si tous les autres sont charmés, le couple mixte bloque les autres camps, le loup blanc gagne dans les deux derniers.
-- Tant que le loup blanc est là, la meute ne gagne pas au nombre, sauf s'il ne reste que des loups.
create or replace function public._lg_issue(p_salon uuid) returns text
language sql stable security definer set search_path = '' as $$
  with u as (select amour, charmes from public.loup where salon_id = p_salon),
    j as (select place, role, public._lg_loup(role) as loup from public.loup_joueurs where salon_id = p_salon and not sorti),
    n as (select count(*) as tous, count(*) filter (where loup) as loups, coalesce(bool_or(role = 'blanc'), false) as blanc,
      coalesce(bool_or(role = 'flute'), false) and coalesce(bool_and(role = 'flute' or place = any (u.charmes)), false) as flute from j, u),
    c as (select count(*) = 2 and count(*) filter (where loup) = 1 as mixte from j, u where place = any (u.amour))
  select case when exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'voleur' and not sorti) then null
              when tous = 0 then 'personne' when flute then 'flute' when mixte and tous = 2 then 'amoureux' when mixte then null
              when blanc and tous <= 2 then 'blanc' when loups = 0 then 'village' when loups = tous or (not blanc and loups >= tous - loups) then 'loups' end from n, c;
$$;
create or replace function public._lg_gagne(p_salon uuid, p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case u.gagnant when 'loups' then j.role = 'loup' when 'village' then j.role not in ('loup', 'blanc', 'flute') when 'amoureux' then j.place = any (u.amour)
    when 'flute' then j.role = 'flute' when 'blanc' then j.role = 'blanc' else false end
  from public.loup u join public.loup_joueurs j using (salon_id) where u.salon_id = p_salon and j.place = p_place;
$$;

create or replace function public._lg_voler(p_salon uuid, p_carte int) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; v uuid; oblige boolean; r text;
begin
  select * into u from public.loup where salon_id = p_salon;
  select place into v from public.loup_joueurs where salon_id = p_salon and role = 'voleur' and not sorti;
  if v is null then return; end if;
  oblige := public._lg_oblige(p_salon);
  if p_carte is null and oblige then select min(i) into p_carte from generate_subscripts(u.milieu, 1) i where public._lg_loup(u.milieu[i]); end if;
  if p_carte is null then r := 'village';
  else
    if p_carte not in (1, 2) or (oblige and not public._lg_loup(u.milieu[p_carte])) then raise exception 'refuse'; end if;
    r := u.milieu[p_carte];
    u.milieu[p_carte] := 'voleur';
    update public.loup set milieu = u.milieu where salon_id = p_salon;
  end if;
  update public.loup_joueurs set role = r where salon_id = p_salon and place = v;
end $$;

create or replace function public._lg_oblige(p_salon uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select milieu && array['loup', 'blanc'] and (milieu <@ array['loup', 'blanc'] or not exists (select 1 from public.loup_joueurs where salon_id = p_salon and public._lg_loup(role) and not sorti))
  from public.loup where salon_id = p_salon;
$$;

create or replace function public._lg_nuit(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Sans narrateur, le voleur choisit en découvrant sa carte. S'il n'a rien fait, il la garde.
  if not exists (select 1 from public.loup where salon_id = p_salon and narrateur is not null) then perform public._lg_voler(p_salon, null); end if;
  update public.loup_joueurs j set cible = null, fait = false, epie = null, flair = null, pouvoir = pouvoir and not (role = 'singe' and vus <> '{}'),
    lien = case when role = 'salvateur' then u.protege else lien end from public.loup u where u.salon_id = p_salon and j.salon_id = p_salon;
  update public.loup set phase = case when narrateur is null then 'nuit' else 'recit' end, moment = case when narrateur is not null then 'fermer' end, pas = 1, tour = tour + 1, jour = false, victime = null, sortis = '{}', tireur = null, elu = null, egaux = null, revote = false,
    protege = null, blanc = null, pris = null, tenu = null, corbeau = null, neufs = '{}', bouc = null, dit = '{}',
    fin_le = case when narrateur is null then public._lg_delai(p_salon, 45) end where salon_id = p_salon;
end $$;

create or replace function public._lg_victime(p_salon uuid) returns void
language sql security definer set search_path = '' as $$
  -- La petite fille prise sur le fait est dévorée à la place de la victime.
  update public.loup set victime = coalesce(
    (select place from public.loup_joueurs where salon_id = p_salon and not sorti and epie = '{}'),
    (select cible from public.loup_joueurs where salon_id = p_salon and public._lg_loup(role) and not sorti and cible is not null
      group by cible order by count(*) desc, gen_random_uuid() limit 1)) where salon_id = p_salon;
$$;

create or replace function public._lg_moment(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; m text; roles text[]; la text[];
  ordre text[] := array['fermer', 'voleur', 'cupidon', 'amoureux', 'sauvage', 'voyante', 'renard', 'salvateur', 'loup', 'blanc', 'sorciere', 'flute', 'charmes', 'corbeau', 'singe'];
begin
  select * into u from public.loup where salon_id = p_salon;
  select array_agg(role) into la from public.loup_joueurs where salon_id = p_salon and not sorti;
  roles := u.milieu || la;
  if u.moment = 'loup' then perform public._lg_victime(p_salon); end if;
  foreach m in array ordre[array_position(ordre, u.moment) + 1 :] loop
    -- Sans l'ancien, les pouvoirs du village se taisent.
    if u.perdu and m in ('voyante', 'renard', 'salvateur', 'sorciere', 'corbeau', 'singe') then continue; end if;
    if (case m when 'voleur' then u.tour = 1 and not 'voleur' = any (u.milieu) and m = any (roles) when 'cupidon' then u.tour = 1 and m = any (roles)
         when 'amoureux' then u.tour = 1 and 'cupidon' = any (roles) when 'sauvage' then u.tour = 1 and m = any (roles)
         when 'loup' then la && array['loup', 'blanc'] when 'blanc' then u.tour % 2 = 0 and m = any (roles) when 'charmes' then 'flute' = any (roles)
         when 'singe' then m = any (roles) and not exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'singe' and not pouvoir)
         else m = any (roles) end) then
      -- Le loup blanc a déjà joué avec la meute.
      if m = 'blanc' then update public.loup_joueurs set cible = null, fait = false where salon_id = p_salon and role = 'blanc'; end if;
      update public.loup set moment = m, pas = 0 where salon_id = p_salon;
      return;
    end if;
  end loop;
  perform public._lg_matin(p_salon, (select cible from public.loup_joueurs where salon_id = p_salon and role = 'sorciere' and not sorti and not u.perdu));
end $$;

create or replace function public._lg_apres_loups(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  perform public._lg_victime(p_salon);
  select * into u from public.loup where salon_id = p_salon;
  -- Le second temps a lieu tant que la sorcière est là, même sans potion : sinon on saurait qu'elle n'en a plus.
  if (not u.perdu and (exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'sorciere' and not sorti) or 'sorciere' = any (u.milieu)))
    or (u.tour % 2 = 0 and (exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'blanc' and not sorti) or 'blanc' = any (u.milieu)))
    or (u.tour = 1 and (u.amour is not null or 'cupidon' = any (u.milieu))) then
    update public.loup_joueurs set cible = null, fait = false where salon_id = p_salon;
    update public.loup set phase = 'nuit2', fin_le = public._lg_delai(p_salon, 30) where salon_id = p_salon;
  else perform public._lg_matin(p_salon, null);
  end if;
end $$;

-- Ce que la nuit a décidé, tous rôles confondus.
create or replace function public._lg_matin(p_salon uuid, p_empoisonne uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; c public.loup_joueurs; v uuid; w uuid; d jsonb := '{}';
begin
  update public.loup set jour = true where salon_id = p_salon returning * into u;
  v := u.victime;
  if v is not null then
    select * into c from public.loup_joueurs where salon_id = p_salon and place = v;
    -- La protection du salvateur ne vaut pas pour la petite fille.
    if v = u.protege and c.role <> 'fille' then v := null;
    elsif c.role = 'ancien' and c.pouvoir and not u.perdu then
      update public.loup_joueurs set pouvoir = false where salon_id = p_salon and place = v;
      if v is distinct from p_empoisonne then update public.loup set tenu = v where salon_id = p_salon; end if;
      v := null;
    elsif c.role = 'colosse' and not u.perdu then
      select place into w from public.loup_joueurs where salon_id = p_salon and not sorti and public._lg_loup(role) order by gen_random_uuid() limit 1;
      if w is not null then d := jsonb_build_object('colosse', w); end if;
    end if;
  end if;
  if not u.perdu and exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = p_empoisonne and role = 'ancien') then
    update public.loup set perdu = true where salon_id = p_salon;
    d := d || '{"memoire": true}';
  end if;
  perform public._lg_sortir(p_salon, array_remove(array[v, w, u.blanc, p_empoisonne, u.pris], null), 'matin', d);
end $$;

-- Le modèle de l'enfant sauvage n'est plus là : il rejoint les loups.
create function public._lg_muer(p_salon uuid) returns void
language sql security definer set search_path = '' as $$
  update public.loup_joueurs s set role = 'loup', mue = (select tour from public.loup where salon_id = p_salon) where s.salon_id = p_salon and s.role = 'sauvage' and not s.sorti
    and exists (select 1 from public.loup_joueurs m where m.salon_id = p_salon and m.place = s.lien and m.sorti);
$$;
drop function public._lg_sortir(uuid, uuid[], text);
create function public._lg_sortir(p_salon uuid, p_qui uuid[], p_phase text, p_dit jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; morts uuid[]; t uuid; seul boolean;
begin
  select * into u from public.loup where salon_id = p_salon;
  -- L'ancien sort par la main du village (le matin, le poison est déjà compté).
  if p_phase <> 'matin' and not u.perdu and exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = any (p_qui) and role = 'ancien' and not sorti) then
    u.perdu := true;
    p_dit := p_dit || '{"memoire": true}';
  end if;
  if u.amour && p_qui then p_qui := p_qui || u.amour; end if;
  with s as (update public.loup_joueurs set sorti = true where salon_id = p_salon and place = any (p_qui) and not sorti returning place, ordre, role)
    select coalesce(array_agg(place order by array_position(p_qui, place)), '{}'), (array_agg(place) filter (where role = 'chasseur'))[1] into morts, t from s;
  perform public._lg_muer(p_salon);
  if u.perdu or not exists (select 1 from public.loup_joueurs where salon_id = p_salon and not sorti) then t := null; end if;
  -- Le chasseur sorti seul tire aussitôt. Avec un narrateur, le village apprend d'abord qui sort.
  seul := t is not null and cardinality(morts) = 1 and u.narrateur is null;
  update public.loup set sortis = morts, tireur = t, perdu = u.perdu, dit = p_dit,
    phase = case when seul then 'chasse' else p_phase end, fin_le = case when seul then public._lg_delai_tir(t) end,
    gagnant = case when t is null then public._lg_issue(p_salon) end
    where salon_id = p_salon;
end $$;
-- Le village a choisi. L'idiot est gracié une fois : il reste, mais ne vote plus.
create function public._lg_condamner(p_salon uuid, p_qui uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.loup_joueurs j set pouvoir = false from public.loup u where u.salon_id = p_salon and not u.perdu and j.salon_id = p_salon and j.place = p_qui and j.role = 'idiot' and j.pouvoir;
  if found then
    update public.loup set phase = 'sortie', sortis = '{}', tireur = null, gagnant = null, fin_le = null, maire = nullif(maire, p_qui), dit = jsonb_build_object('idiot', p_qui) where salon_id = p_salon;
  else perform public._lg_sortir(p_salon, array[p_qui], 'sortie');
  end if;
end $$;

-- ------------------------------------------------------------- Le vote
create function public._lg_gracie(j public.loup_joueurs) returns boolean
language sql immutable set search_path = '' as $$ select j.role = 'idiot' and not j.pouvoir $$;
create function public._lg_peut_voter(u public.loup, j public.loup_joueurs) returns boolean
language sql immutable set search_path = '' as $$
  select not j.sorti and not public._lg_gracie(j) and (u.votants is null or u.votants_tour is distinct from u.tour or j.place = any (u.votants));
$$;
-- Chacun repart de zéro. Ceux qui ne votent pas ont déjà fini.
create function public._lg_urne(p_salon uuid) returns void
language sql security definer set search_path = '' as $$
  update public.loup_joueurs j set cible = null, fait = not public._lg_peut_voter(u, j) from public.loup u where u.salon_id = p_salon and j.salon_id = p_salon;
$$;
create or replace function public._lg_voter(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._lg_urne(p_salon);
  update public.loup set phase = 'vote', elu = null, fin_le = public._lg_delai(p_salon, 60) where salon_id = p_salon;
  -- Tous ceux que le bouc émissaire avait choisis sont sortis cette nuit.
  perform public._lg_suite(p_salon);
end $$;
create or replace function public._lg_depouiller(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare tetes uuid[];
begin
  -- La voix du maire compte double. Le corbeau en a déjà posé deux, au premier vote.
  select array_agg(cible) into tetes from (
    select cible, sum(voix) as n, max(sum(voix)) over () as m from (
      select j.cible, case when j.place = u.maire then 2 else 1 end as voix from public.loup_joueurs j join public.loup u using (salon_id) where j.salon_id = p_salon and not j.sorti and j.fait and j.cible is not null
      union all select u.corbeau, 2 from public.loup u join public.loup_joueurs j on j.salon_id = u.salon_id and j.place = u.corbeau and not j.sorti where u.salon_id = p_salon and not u.revote) v
    group by cible) t where n = m;
  update public.loup set phase = 'resultat', fin_le = null,
    elu = case when cardinality(tetes) = 1 then tetes[1] end, egaux = case when cardinality(tetes) > 1 then tetes end where salon_id = p_salon;
end $$;

create or replace function public._lg_continuer(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  select * into u from public.loup where salon_id = p_salon;
  if exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = u.maire and sorti) then
    update public.loup set phase = 'succession', fin_le = public._lg_delai_tir(u.maire) where salon_id = p_salon;
  elsif u.bouc is not null then
    update public.loup set phase = 'bouc', fin_le = public._lg_delai_tir(u.bouc) + interval '15 seconds' where salon_id = p_salon;
  elsif not u.jour then perform public._lg_nuit(p_salon);
  elsif (u.reglages ->> 'maire')::boolean and u.maire is null then
    perform public._lg_urne(p_salon);
    update public.loup set phase = 'election', sortis = '{}', fin_le = public._lg_delai(p_salon, 60) where salon_id = p_salon;
  elsif u.phase <> 'corbeau' and exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = u.corbeau and not sorti) then
    update public.loup set phase = 'corbeau', fin_le = null where salon_id = p_salon;
  else
    update public.loup set phase = 'debat', jour = false, sortis = '{}', fin_le = now() + make_interval(mins => (reglages ->> 'minutes')::int) where salon_id = p_salon;
  end if;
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
    elsif ph = 'nuit2' then perform public._lg_matin(p_salon, (select cible from public.loup_joueurs where salon_id = p_salon and role = 'sorciere' and not sorti and not (select perdu from public.loup where salon_id = p_salon)));
    elsif ph = 'election' then perform public._lg_elire(p_salon);
    else perform public._lg_depouiller(p_salon);
    end if;
  end if;
end $$;

create or replace function public._lg_sans_narrateur(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup;
begin
  update public.loup set narrateur = null where salon_id = p_salon returning * into u;
  if u.phase = 'recit' then
    update public.loup set tour = tour - 1, protege = (select lien from public.loup_joueurs where salon_id = p_salon and role = 'salvateur' and not sorti limit 1) where salon_id = p_salon;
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
  update public.loup set amour = u.amour, victime = nullif(victime, p_place), elu = nullif(elu, p_place), corbeau = nullif(corbeau, p_place), blanc = nullif(blanc, p_place), pris = nullif(pris, p_place), bouc = nullif(bouc, p_place) where salon_id = p_salon;
  -- Le maire s'en va sans choisir la suite : on en élira un autre.
  if u.maire = p_place then update public.loup set maire = null where salon_id = p_salon; end if;
  if u.tireur = p_place then
    if u.phase = 'chasse' then perform public._lg_tirer(p_salon, null);
    else update public.loup set tireur = null, gagnant = public._lg_issue(p_salon) where salon_id = p_salon;
    end if;
    return;
  end if;
  perform public._lg_muer(p_salon);
  g := public._lg_issue(p_salon);
  if u.phase in ('matin', 'tir', 'sortie') then
    update public.loup set gagnant = coalesce(gagnant, g) where salon_id = p_salon and tireur is null;
    return;
  elsif u.phase = 'chasse' then
    if not exists (select 1 from public.loup_joueurs where salon_id = p_salon and not sorti) then perform public._lg_tirer(p_salon, null); end if;
    return;
  end if;
  if g is not null then perform public._lg_finir(p_salon, g); return; end if;
  if (u.phase = 'succession' and u.maire = p_place) or (u.phase = 'bouc' and u.bouc = p_place) or (u.phase = 'corbeau' and u.corbeau = p_place) then perform public._lg_continuer(p_salon); return;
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
  if u.phase = 'recit' and u.pas = 0 and exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = p_place and public._lg_joue(role, u.moment))
    and not exists (select 1 from public.loup_joueurs where salon_id = p_salon and public._lg_joue(role, u.moment) and not sorti and not fait) then
    update public.loup set pas = 1 where salon_id = p_salon;
  end if;
  perform public._lg_suite(p_salon);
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
  if (r ->> 'blanc')::boolean then roles[1] := 'blanc'; end if;
  select roles || coalesce(array_agg(x), '{}') into roles from unnest(public._lg_pouvoirs()) x where (r ->> x)::boolean;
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

-- Un rôle a fini de répondre : la nuit racontée attend le narrateur, sinon la partie avance quand tout le monde a répondu.
create function public._lg_repondu(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.loup u set pas = 1 where u.salon_id = p_salon and u.phase = 'recit' and u.pas = 0
    and not exists (select 1 from public.loup_joueurs where salon_id = p_salon and public._lg_joue(role, u.moment) and not sorti and not fait);
  perform public._lg_suite(p_salon);
  perform public._prevenir(p_salon);
end $$;
-- Un choix de plusieurs joueurs : flairer (le renard, trois), charmer (le joueur de flûte, deux), votants (le bouc émissaire, autant qu'il veut).
create function public.loup_groupe(p_place uuid, p_tour int, p_action text, p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public._lg_ma_place(p_place); u public.loup; j public.loup_joueurs; n int; reste int;
begin
  select * into u from public.loup where salon_id = s and tour = p_tour;
  if not found then return; end if;
  select * into j from public.loup_joueurs where salon_id = s and place = p_place and not parti;
  if not found then return; end if;
  select array_agg(distinct x) into p_ids from unnest(p_ids) x;
  n := coalesce(cardinality(p_ids), 0);
  if n = 0 or n <> (select count(*) from public.loup_joueurs where salon_id = s and place = any (p_ids) and not sorti) then raise exception 'refuse'; end if;
  if p_action = 'votants' then
    if u.phase <> 'bouc' or u.bouc <> p_place then return; end if;
    if exists (select 1 from public.loup_joueurs x where x.salon_id = s and x.place = any (p_ids) and public._lg_gracie(x)) then raise exception 'refuse'; end if;
    update public.loup set votants = p_ids, votants_tour = tour + 1, bouc = null where salon_id = s;
    perform public._lg_continuer(s);
    perform public._prevenir(s);
    return;
  end if;
  if j.sorti or j.fait or p_place = any (p_ids) or not (u.phase = 'nuit' or (u.phase = 'recit' and u.pas = 0 and u.moment = j.role)) then return; end if;
  if p_action = 'flairer' and j.role = 'renard' then
    if j.epie is not null or not j.pouvoir or u.perdu then return; end if;
    select least(3, count(*)) into reste from public.loup_joueurs where salon_id = s and not sorti and place <> p_place;
    if n <> reste then raise exception 'refuse'; end if;
    -- S'il n'y a aucun loup parmi eux, il perd son flair. Il lit la réponse, puis se rendort.
    update public.loup_joueurs set epie = p_ids, flair = x.oui, pouvoir = x.oui
      from (select bool_or(public._lg_loup(role)) as oui from public.loup_joueurs where salon_id = s and place = any (p_ids)) x where salon_id = s and place = p_place;
    if u.phase = 'recit' then perform public._prevenir(s); end if;
  elsif p_action = 'charmer' and j.role = 'flute' then
    select least(2, count(*)) into reste from public.loup_joueurs where salon_id = s and not sorti and place <> p_place and not place = any (u.charmes);
    if n <> reste or p_ids && u.charmes then raise exception 'refuse'; end if;
    update public.loup set charmes = charmes || p_ids, neufs = p_ids where salon_id = s;
    update public.loup_joueurs set fait = true where salon_id = s and place = p_place;
    perform public._lg_repondu(s);
  end if;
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
    perform public._lg_condamner(s, p_a);
    perform public._prevenir(s);
    return;
  end if;
  -- La nuit racontée : seul le rôle appelé joue.
  if u.phase = 'recit' then
    if u.pas <> 0 or not public._lg_joue(j.role, u.moment) then return; end if;
    u.phase := case when u.moment in ('sorciere', 'blanc') then 'nuit2' else 'nuit' end;
    recit := true;
  end if;

  if u.phase = 'nuit' and p_action in ('viser', 'choisir') then
    if p_a is null or (p_action = 'viser' and not public._lg_loup(j.role)) or (public._lg_loup(j.role) and public._lg_loup(c.role)) then raise exception 'refuse'; end if;
    if j.role = 'cupidon' and u.tour = 1 then
      if p_b is null or p_b = p_a or not exists (select 1 from public.loup_joueurs where salon_id = s and place = p_b and not sorti) then raise exception 'refuse'; end if;
      update public.loup set amour = array[p_a, p_b] where salon_id = s;
    elsif j.role = 'salvateur' and not u.perdu then
      -- Lui compris, mais jamais le même deux nuits de suite.
      if p_a = j.lien then raise exception 'refuse'; end if;
      update public.loup set protege = p_a where salon_id = s;
    elsif p_a = p_place then raise exception 'refuse';
    elsif j.role = 'sauvage' and u.tour = 1 then update public.loup_joueurs set lien = p_a where salon_id = s and place = p_place;
    elsif j.role = 'corbeau' and not u.perdu then
      if public._lg_gracie(c) then raise exception 'refuse'; end if;
      update public.loup set corbeau = p_a where salon_id = s;
    elsif j.role = 'voyante' and not u.perdu then
      -- Elle regarde une carte, puis se rendort : la nuit attend qu'elle l'ait vue.
      if j.cible is not null then return; end if;
      update public.loup_joueurs set cible = p_a, vus = array_append(array_remove(vus, p_a), p_a) where salon_id = s and place = p_place;
      if recit then perform public._prevenir(s); end if;
      return;
    end if;
    update public.loup_joueurs set cible = p_a, fait = p_action = 'choisir' where salon_id = s and place = p_place;
  elsif u.phase = 'nuit' and p_action = 'retourner' and j.role = 'singe' then
    -- Il retourne les cartes une à une. Un loup l'arrête, et il sort au matin.
    if u.perdu or not j.pouvoir or p_a = any (j.vus) then return; end if;
    if p_a is null or p_a = p_place then raise exception 'refuse'; end if;
    update public.loup_joueurs set vus = array_append(vus, p_a), fait = public._lg_loup(c.role), pouvoir = not public._lg_loup(c.role) where salon_id = s and place = p_place;
    if not public._lg_loup(c.role) then
      if recit then perform public._prevenir(s); end if;
      return;
    end if;
    update public.loup set pris = p_place where salon_id = s;
  elsif u.phase = 'nuit' and p_action = 'espionner' and j.role = 'fille' and not u.perdu then
    -- Deux joueurs, dont un loup. Une fois sur trois, les loups la trouvent.
    if j.epie is not null then return; end if;
    update public.loup_joueurs set epie = case when random() < 1.0 / 3 then '{}'::uuid[] else (select array_agg(place order by gen_random_uuid()) from (
        (select place from public.loup_joueurs where salon_id = s and not sorti and public._lg_loup(role) order by gen_random_uuid() limit 1)
        union all (select place from public.loup_joueurs where salon_id = s and not sorti and not public._lg_loup(role) and place <> p_place order by gen_random_uuid() limit 1)) x) end
      where salon_id = s and place = p_place;
    return;
  elsif u.phase = 'nuit' and p_action = 'dormir' and (j.role = 'voyante' and j.cible is not null or j.role = 'fille' and j.epie is not null or j.role in ('renard', 'corbeau', 'singe')
    or j.role = 'flute' and not exists (select 1 from public.loup_joueurs o where o.salon_id = s and not o.sorti and o.place <> p_place and not o.place = any (u.charmes))) then
    update public.loup_joueurs set fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'nuit2' and p_action = 'choisir' and j.role = 'blanc' and u.tour % 2 = 0 then
    if p_a is null or p_a = p_place or not public._lg_loup(c.role) then raise exception 'refuse'; end if;
    update public.loup set blanc = p_a where salon_id = s;
    update public.loup_joueurs set cible = p_a, fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'nuit2' and p_action = 'dormir' and (j.role <> 'sorciere' or u.perdu) then
    update public.loup_joueurs set fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'nuit2' and p_action = 'potions' and j.role = 'sorciere' and not u.perdu then
    if p_a is not null and not u.mort then raise exception 'refuse'; end if;
    if p_vie and u.vie and u.victime is not null then update public.loup set vie = false, victime = null where salon_id = s; end if;
    if p_a is not null then update public.loup set mort = false where salon_id = s; end if;
    update public.loup_joueurs set cible = p_a, fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'vote' and p_action = 'voter' then
    -- Les amoureux ne votent pas l'un contre l'autre. Si c'est leur seul choix, ils s'abstiennent.
    if p_a is null then
      if exists (select 1 from public.loup_joueurs o where o.salon_id = s and not o.sorti and o.place <> p_place and not public._lg_gracie(o) and (not u.revote or o.place = any (u.egaux))
        and not coalesce(p_place = any (u.amour) and o.place = any (u.amour), false)) then raise exception 'refuse'; end if;
    elsif p_a = p_place or public._lg_gracie(c) or (u.revote and not p_a = any (u.egaux)) or (p_place = any (u.amour) and p_a = any (u.amour)) then raise exception 'refuse'; end if;
    update public.loup_joueurs set cible = p_a, fait = true where salon_id = s and place = p_place;
  elsif u.phase = 'election' and p_action = 'elire' then
    if p_a is null then raise exception 'refuse'; end if;
    update public.loup_joueurs set cible = p_a, fait = true where salon_id = s and place = p_place;
  else return;
  end if;
  perform public._lg_repondu(s);
end $$;

create or replace function public.loup_avancer(p_salon uuid, p_tour int, p_de text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.loup; b uuid;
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
  elsif u.phase = 'corbeau' then perform public._lg_continuer(p_salon);
  elsif u.phase = 'debat' then
    update public.loup set egaux = null, revote = false where salon_id = p_salon;
    perform public._lg_voter(p_salon);
  elsif u.phase = 'vote' then perform public._lg_depouiller(p_salon);
  elsif u.phase = 'resultat' then
    if u.elu is not null then perform public._lg_condamner(p_salon, u.elu);
    elsif u.egaux is not null and not u.perdu and exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'bouc' and not sorti) then
      -- Le bouc émissaire paie pour les ex æquo, avant même que le maire tranche.
      select place into b from public.loup_joueurs where salon_id = p_salon and role = 'bouc' and not sorti limit 1;
      update public.loup set bouc = b where salon_id = p_salon;
      perform public._lg_sortir(p_salon, array[b], 'sortie', jsonb_build_object('bouc', b));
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
  elsif u.phase = 'bouc' then
    update public.loup set bouc = null where salon_id = p_salon;
    perform public._lg_continuer(p_salon);
  elsif u.phase = 'tranche' then perform public._lg_nuit(p_salon);
  else return;
  end if;
  perform public._prevenir(p_salon);
end $$;

-- ------------------------------------------------------------- Ce que voit ce téléphone
create or replace function public._lg_vue(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id, 'reglages', u.reglages, 'phase', u.phase, 'tour', u.tour, 'jour', u.jour,
    'reste', case when u.fin_le is not null then greatest(0, round(extract(epoch from u.fin_le - now()) * 1000))::int end,
    'sortis', to_jsonb(u.sortis), 'tireur', u.tireur, 'elu', u.elu, 'egaux', to_jsonb(u.egaux), 'revote', u.revote, 'gagnant', u.gagnant,
    'narrateur', u.narrateur, 'conteur', v.conteur, 'maire', u.maire,
    'moment', u.moment, 'pas', u.pas, 'milieu', case when v.tout or u.phase = 'fin' then to_jsonb(u.milieu) end, 'potions', case when v.conteur then jsonb_build_object('vie', u.vie, 'mort', u.mort, 'victime', u.victime) end,
    'dit', u.dit, 'perdu', u.perdu,
    -- Égalité, et le bouc émissaire est encore là.
    'paie', u.phase = 'resultat' and u.egaux is not null and not u.perdu and exists (select 1 from public.loup_joueurs where salon_id = p_salon and role = 'bouc' and not sorti), 'bouc', u.bouc, 'corbeau', case when v.conteur or u.phase in ('corbeau', 'debat', 'vote', 'resultat', 'tranche') then u.corbeau end,
    'nuit', case when v.conteur then jsonb_build_object('protege', u.protege, 'blanc', u.blanc, 'pris', u.pris, 'tenu', u.tenu, 'charmes', to_jsonb(u.charmes), 'neufs', to_jsonb(u.neufs)) end,
    -- Avec le voleur ou l'enfant sauvage, personne ne sait combien de loups sont en jeu.
    'loups', case when not (coalesce((u.reglages ->> 'voleur')::boolean, false) or coalesce((u.reglages ->> 'sauvage')::boolean, false)) or v.tout or u.phase = 'fin' then (select count(*) from public.loup_joueurs where salon_id = p_salon and public._lg_loup(role) and not sorti) end,
    'amour', case when u.phase = 'fin' or v.tout or not exists (select 1 from public.loup_joueurs where salon_id = p_salon and place = any (u.amour) and not sorti) then to_jsonb(u.amour) end,
    'voix', case when u.phase in ('resultat', 'mairie') then (select coalesce(jsonb_agg(jsonb_build_object('de', place, 'pour', cible) order by ordre), '[]'::jsonb)
      from public.loup_joueurs where salon_id = p_salon and fait and cible is not null and not sorti) end,
    'joueurs', (select jsonb_agg(jsonb_build_object('id', j.place, 'prenom', j.prenom, 'emoji', j.emoji, 'vu', j.vu,
        'a_vote', j.fait and (v.conteur or u.phase in ('vote', 'election')) and (u.phase not in ('vote', 'election') or public._lg_peut_voter(u, j)), 'cible', case when v.conteur and u.phase = 'recit' then j.cible end, 'vote', public._lg_peut_voter(u, j), 'sorti', j.sorti, 'parti', j.parti, 'score', coalesce(p.score, 0),
        'lien', case when v.conteur then j.lien end, 'trio', case when v.conteur and j.role = 'renard' then to_jsonb(j.epie) end, 'flair', case when v.conteur then j.flair end, 'vus', case when v.conteur and j.role = 'singe' then to_jsonb(j.vus) end, 'pouvoir', case when v.conteur then j.pouvoir end,
        'role', case when u.phase = 'fin' or j.sorti or v.tout or public._lg_gracie(j) then j.role end) order by j.ordre)
      from public.loup_joueurs j left join public.places p on p.id = j.place where j.salon_id = p_salon),
    'cartes', (select coalesce(jsonb_agg(jsonb_build_object('place', j.place, 'role', j.role, 'cible', j.cible, 'fait', j.fait,
        'meute', case when public._lg_loup(j.role) then (select coalesce(jsonb_agg(jsonb_build_object('id', m.place, 'cible', case when u.phase = 'nuit' or (u.phase = 'recit' and u.moment = 'loup') then m.cible end) order by m.ordre), '[]'::jsonb)
          from public.loup_joueurs m where m.salon_id = p_salon and public._lg_loup(m.role) and m.place <> j.place and not m.sorti) end,
        'vus', (select coalesce(jsonb_agg(jsonb_build_object('id', x.place, 'role', x.role) order by array_position(j.vus, x.place)), '[]'::jsonb)
          from public.loup_joueurs x where x.salon_id = p_salon and x.place = any (j.vus)),
        'epie', to_jsonb(j.epie), 'flair', j.flair, 'pouvoir', j.pouvoir and not (u.perdu and j.role not in ('loup', 'blanc', 'flute', 'sauvage', 'village')), 'lien', j.lien, 'mue', coalesce(j.mue = u.tour - 1, false),
        'tenu', coalesce(u.phase = 'matin' and u.tenu = j.place, false), 'charmes', case when j.role = 'flute' then to_jsonb(u.charmes) end,
        -- Ceux qui sont sous le charme se connaissent, une fois la nuit passée.
        'charme', case when j.place = any (u.charmes) and (u.phase not in ('nuit', 'nuit2', 'recit') or u.phase = 'recit' and u.moment = 'charmes') then
          (select coalesce(jsonb_agg(x.place order by x.ordre), '[]'::jsonb) from public.loup_joueurs x where x.salon_id = p_salon and x.place = any (u.charmes) and x.place <> j.place and not x.sorti) end,
        'neuf', j.place = any (u.neufs), 'milieu', case when j.role = 'voleur' and (u.phase = 'cartes' and u.narrateur is null or u.phase = 'recit' and u.moment = 'voleur') then to_jsonb(u.milieu) end,
        'oblige', j.role = 'voleur' and public._lg_oblige(p_salon),
        'amour', case when (u.phase not in ('nuit', 'recit') or u.tour > 1 or u.phase = 'recit' and u.moment not in ('fermer', 'voleur', 'cupidon')) and j.place = any (u.amour) then (array_remove(u.amour, j.place))[1] end,
        'vie', j.role = 'sorciere' and u.vie, 'mort', j.role = 'sorciere' and u.mort,
        'victime', case when j.role = 'sorciere' and (u.phase = 'nuit2' or u.phase = 'recit' and u.moment = 'sorciere') and u.vie and not u.perdu and not j.fait then u.victime end) order by p.avec_telephone desc, j.ordre), '[]'::jsonb)
      from public.loup_joueurs j join public.places p on p.id = j.place where j.salon_id = p_salon and p.tenu_par = auth.uid()))
  from public.loup u, lateral (select exists (select 1 from public.places p where p.id = u.narrateur and p.tenu_par = auth.uid()) as conteur) c,
    lateral (select c.conteur, c.conteur or not exists (select 1 from public.loup_joueurs j join public.places p on p.id = j.place
      where j.salon_id = p_salon and p.tenu_par = auth.uid() and (not j.sorti or j.place = u.tireur or j.place = u.maire or j.place = u.bouc)) as tout) v
  where u.salon_id = p_salon;
$$;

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
