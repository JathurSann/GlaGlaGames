-- Purple en salon. Le paquet reste ici : les téléphones ne reçoivent que les cartes déjà retournées.
-- Les mêmes règles existent en TypeScript (src/jeux/purple/regles.ts) pour jouer sans réseau.

create table public.purple (
  salon_id uuid primary key references public.salons (id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  reglages jsonb not null,
  phase text not null default 'jeu' check (phase in ('jeu', 'rate', 'fin')),
  coup int not null default 1,
  joueur uuid not null,
  serie int not null default 0,
  -- Cartes de 0 à 51 : cœur, carreau, pique, trèfle, chacun du 2 à l'as.
  pile int[] not null default '{}',
  paquet int[] not null,
  dernieres int not null default 0,
  evenement text check (evenement in ('bien', 'passe', 'absent', 'depart')),
  auteur uuid,
  annonce text,
  peine int not null default 0,
  doublee boolean not null default false,
  comptee boolean not null default false,
  joue_le timestamptz not null default now()
);
create table public.purple_joueurs (
  salon_id uuid not null references public.purple (salon_id) on delete cascade,
  place uuid not null,
  ordre int not null,
  prenom text not null,
  emoji text not null,
  trouvees int not null default 0,
  gorgees int not null default 0,
  joue boolean not null default false,
  parti boolean not null default false,
  primary key (salon_id, place)
);
alter table public.purple enable row level security;
alter table public.purple_joueurs enable row level security;
revoke all on public.purple, public.purple_joueurs from public, anon, authenticated;

create function public._pu_regler(r jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'seuil', least(5, greatest(2, coalesce((r ->> 'seuil')::int, 3))),
    'max', 5 * least(4, greatest(1, round(coalesce((r ->> 'max')::numeric, 10) / 5)::int)),
    'double', coalesce((r ->> 'double')::boolean, true),
    'compte', case when r ->> 'compte' = 'gorgees' then 'gorgees' else 'points' end);
$$;

-- Le joueur qui vient après, parmi ceux qui sont encore là.
create function public._pu_suivant(p_salon uuid, p_de uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select j.place from public.purple_joueurs j, (select ordre from public.purple_joueurs where salon_id = p_salon and place = p_de) d
  where j.salon_id = p_salon and not j.parti order by (j.ordre <= d.ordre), j.ordre limit 1;
$$;

-- Une partie compte pour le profil quand les 52 cartes sont sorties. Arrêtée avant, elle compte si tous ceux qui restent ont joué.
create function public._pu_finir(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.purple; tous boolean; m int;
begin
  select bool_and(joue), max(trouvees) into tous, m from public.purple_joueurs where salon_id = p_salon and not parti;
  update public.purple set phase = 'fin', coup = coup + 1, comptee = cardinality(paquet) = 0 or coalesce(tous, false) where salon_id = p_salon and phase <> 'fin' returning * into u;
  if not found then return; end if;
  update public.salons set statut = 'attente' where id = p_salon;
  if not u.comptee then return; end if;
  insert into public.parties (id, jeu, joueurs) values (u.id, 'Purple', (select count(*) from public.purple_joueurs where salon_id = p_salon));
  insert into public.parties_joueurs (partie_id, profil, gagne)
    select u.id, p.tenu_par, m > 0 and j.trouvees = m
    from public.purple_joueurs j join public.places p on p.id = j.place
    where j.salon_id = p_salon and p.avec_telephone and not j.parti;
end $$;

-- Donne la main au joueur suivant. Après une erreur, la table se vide.
create function public._pu_tourner(p_salon uuid, p_evenement text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.purple; vide boolean;
begin
  select * into u from public.purple where salon_id = p_salon;
  vide := u.phase = 'rate';
  if vide and cardinality(u.paquet) = 0 then perform public._pu_finir(p_salon); return; end if;
  update public.purple set phase = 'jeu', coup = coup + 1, joueur = public._pu_suivant(p_salon, u.joueur), serie = 0, joue_le = now(),
    pile = case when vide then '{}' else pile end, dernieres = 0, annonce = null, peine = 0, doublee = false,
    evenement = p_evenement, auteur = case when p_evenement is not null then u.joueur end
    where salon_id = p_salon;
end $$;

create function public._pu_depart(p_salon uuid, p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.purple;
begin
  select * into u from public.purple where salon_id = p_salon;
  if not found or u.phase = 'fin' then return; end if;
  update public.purple_joueurs set parti = true where salon_id = p_salon and place = p_place and not parti;
  if not found then return; end if;
  if (select count(*) from public.purple_joueurs where salon_id = p_salon and not parti) < 2 then
    perform public._pu_finir(p_salon);
  elsif u.joueur = p_place then
    perform public._pu_tourner(p_salon, 'depart');
  end if;
end $$;

-- ------------------------------------------------------------- Actions
create function public.purple_lancer(p_salon uuid, p_reglages jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare premier uuid;
begin
  perform public._salon_hote(p_salon);
  if exists (select 1 from public.salons where id = p_salon and statut = 'en_cours') then return; end if;
  if (select count(*) from public.places where salon_id = p_salon) < 2 then raise exception 'pas_assez'; end if;
  delete from public.undercover where salon_id = p_salon;
  delete from public.purple where salon_id = p_salon;
  select id into premier from public.places where salon_id = p_salon order by gen_random_uuid() limit 1;
  insert into public.purple (salon_id, reglages, joueur, paquet)
    values (p_salon, public._pu_regler(p_reglages), premier, (select array_agg(c order by gen_random_uuid()) from generate_series(0, 51) c));
  insert into public.purple_joueurs (salon_id, place, ordre, prenom, emoji)
    select p_salon, id, row_number() over (order by arrive_le), prenom, emoji from public.places where salon_id = p_salon;
  update public.salons set statut = 'en_cours', jeu = 'Purple' where id = p_salon;
  perform public._prevenir(p_salon);
end $$;

-- p_action : rouge, noir, purple, plus, moins, passer ou continuer. p_coup évite de jouer deux fois en touchant deux fois.
create function public.purple_jouer(p_place uuid, p_coup int, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; u public.purple; n int; c1 int; c2 int; ecart int := 0; juste boolean; double_ boolean; cout int; tas int[];
begin
  select salon_id into s from public.places where id = p_place and tenu_par = public._moi();
  if not found then raise exception 'refuse'; end if;
  perform 1 from public.salons where id = s for update;
  select * into u from public.purple where salon_id = s;
  if not found or u.joueur <> p_place or u.coup <> p_coup or u.phase = 'fin' then return; end if;

  if u.phase = 'rate' then
    if p_action <> 'continuer' then return; end if;
    perform public._pu_tourner(s, null);
  elsif p_action = 'passer' then
    if u.serie < (u.reglages ->> 'seuil')::int then return; end if;
    perform public._pu_tourner(s, 'passe');
  elsif p_action in ('rouge', 'noir', 'purple', 'plus', 'moins') then
    n := case when p_action = 'purple' then 2 else 1 end;
    if cardinality(u.paquet) < n or (p_action in ('plus', 'moins') and cardinality(u.pile) = 0) then return; end if;
    c1 := u.paquet[1]; c2 := u.paquet[2];
    if cardinality(u.pile) > 0 then ecart := c1 % 13 - u.pile[cardinality(u.pile)] % 13; end if;
    juste := case p_action when 'rouge' then c1 < 26 when 'noir' then c1 >= 26 when 'purple' then (c1 < 26) <> (c2 < 26)
                           when 'plus' then ecart > 0 else ecart < 0 end;
    tas := u.pile || u.paquet[1:n];
    double_ := not juste and p_action in ('plus', 'moins') and ecart = 0 and (u.reglages ->> 'double')::boolean;
    cout := case when juste then 0 else least((u.reglages ->> 'max')::int, cardinality(tas) * case when double_ then 2 else 1 end) end;
    update public.purple set pile = tas, paquet = u.paquet[n + 1:], dernieres = n, annonce = p_action, auteur = p_place, coup = coup + 1, joue_le = now(),
      serie = serie + juste::int, phase = case when juste then 'jeu' else 'rate' end, evenement = case when juste then 'bien' end, peine = cout, doublee = double_
      where salon_id = s;
    update public.purple_joueurs set joue = true,
      gorgees = gorgees + case when u.reglages ->> 'compte' = 'gorgees' then cout else 0 end,
      trouvees = greatest(0, trouvees + case when juste then n when u.reglages ->> 'compte' = 'points' then -cout else 0 end)
      where salon_id = s and place = p_place;
    if juste and cardinality(u.paquet) = n then perform public._pu_finir(s); end if;
  else return;
  end if;
  perform public._prevenir(s);
end $$;

-- L'hôte passe le tour de quelqu'un qui ne joue pas depuis 45 secondes. La pile va au suivant.
create function public.purple_sauter(p_salon uuid, p_coup int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  if not exists (select 1 from public.purple where salon_id = p_salon and phase <> 'fin' and coup = p_coup and joue_le < now() - interval '44 seconds') then return; end if;
  perform public._pu_tourner(p_salon, 'absent');
  perform public._prevenir(p_salon);
end $$;

create function public.purple_terminer(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  perform public._pu_finir(p_salon);
  perform public._prevenir(p_salon);
end $$;

-- ------------------------------------------------------------- Ce que voient les téléphones : la même table pour tous
create function public._pu_vue(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id, 'reglages', u.reglages, 'phase', u.phase, 'coup', u.coup, 'joueur', u.joueur, 'serie', u.serie, 'pile', to_jsonb(u.pile),
    'reste_cartes', cardinality(u.paquet), 'dernieres', u.dernieres, 'evenement', u.evenement, 'auteur', u.auteur, 'annonce', u.annonce,
    'peine', u.peine, 'doublee', u.doublee, 'comptee', u.comptee,
    -- Millisecondes avant que l'hôte puisse passer le tour.
    'reste', case when u.phase <> 'fin' then greatest(0, round(extract(epoch from u.joue_le + interval '45 seconds' - now()) * 1000))::int end,
    'joueurs', (select jsonb_agg(jsonb_build_object('id', j.place, 'prenom', j.prenom, 'emoji', j.emoji, 'trouvees', j.trouvees, 'gorgees', j.gorgees,
        'joue', j.joue, 'parti', j.parti, 'ici', coalesce(p.tenu_par = auth.uid(), false)) order by j.ordre)
      from public.purple_joueurs j left join public.places p on p.id = j.place where j.salon_id = p_salon))
  from public.purple u where u.salon_id = p_salon;
$$;

-- ------------------------------------------------------------- Fonctions communes aux deux jeux
create or replace function public.undercover_lancer(p_salon uuid, p_reglages jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  if exists (select 1 from public.salons where id = p_salon and statut = 'en_cours') then return; end if;
  delete from public.undercover where salon_id = p_salon;
  delete from public.purple where salon_id = p_salon;
  insert into public.undercover (salon_id, reglages) values (p_salon, p_reglages);
  perform public._uc_distribuer(p_salon);
  update public.salons set statut = 'en_cours', jeu = 'Undercover' where id = p_salon;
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
    'partie', public._uc_vue(s.id), 'purple', public._pu_vue(s.id))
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
      delete from public.undercover where salon_id = p_salon;
      delete from public.purple where salon_id = p_salon;
      delete from public.places where salon_id = p_salon;
      update public.salons set statut = 'ferme', hote = null where id = p_salon;
    else
      perform public._nommer_hote(p_salon, suivant);
    end if;
  end if;
  for p in delete from public.places where salon_id = p_salon and tenu_par = p_profil returning id loop
    perform public._uc_depart(p_salon, p);
    perform public._pu_depart(p_salon, p);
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
    perform public._uc_depart(s, p_place);
    perform public._pu_depart(s, p_place);
  end if;
  perform public._prevenir(s);
end $$;

-- Les salons qui avaient choisi « Cartes à boire », remplacé par Purple.
update public.salons set jeu = 'Purple' where jeu = 'Cartes à boire';

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as nom, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like '\_pu\_%' or p.proname like 'purple\_%')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.nom);
    if left(f.proname, 1) <> '_' then execute format('grant execute on function %s to authenticated', f.nom); end if;
  end loop;
end $$;
