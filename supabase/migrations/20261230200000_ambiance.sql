-- Je n'ai jamais, Tu préfères et Action ou vérité en salon. Les trois jeux partagent les mêmes tables.
-- Les mêmes règles existent en TypeScript (src/jeux/ambiance/regles.ts) pour jouer sur un seul téléphone.

create table public.phrases (
  id int generated always as identity primary key,
  genre text not null check (genre in ('jamais', 'prefere', 'verite', 'action')),
  niveau text not null check (niveau in ('soft', 'hard')),
  -- {autre} est remplacé par le prénom d'un autre joueur. texte_b : le second choix de Tu préfères.
  texte text not null,
  texte_b text not null default '',
  unique (genre, texte, texte_b)
);
-- Les phrases déjà vues par chacun : elles ne reviennent que quand toutes les autres sont passées.
create table public.phrases_vues (
  profil uuid not null references public.profils (id) on delete cascade,
  phrase int not null references public.phrases (id) on delete cascade,
  le timestamptz not null default clock_timestamp(),
  primary key (profil, phrase)
);
create index phrases_vues_phrase on public.phrases_vues (phrase);

create table public.ambiance (
  salon_id uuid primary key references public.salons (id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  jeu text not null check (jeu in ('jamais', 'preferes', 'action')),
  reglages jsonb not null,
  phase text not null check (phase in ('question', 'resultat', 'choix', 'phrase', 'refus', 'fin')),
  coup int not null default 1,
  numero int not null default 1,
  total int not null,
  -- Phrases dont on a vu les réponses, ou tours joués.
  jouees int not null default 0,
  genre text,
  texte text,
  texte_b text,
  -- Action ou vérité : à qui de jouer, qui la phrase nomme, s'il a déjà changé de phrase, et les tours à venir.
  joueur uuid,
  cite uuid,
  change boolean not null default false,
  file uuid[] not null default '{}',
  fin_le timestamptz,
  duree int not null default 0,
  comptee boolean not null default false
);
create table public.ambiance_joueurs (
  salon_id uuid not null references public.ambiance (salon_id) on delete cascade,
  place uuid not null,
  ordre int not null,
  prenom text not null,
  emoji text not null,
  -- oui, non ou passe dans Je n'ai jamais ; a, b ou passe dans Tu préfères.
  reponse text check (reponse in ('oui', 'non', 'a', 'b', 'passe')),
  -- « Je l'ai fait », fois avec la majorité, ou points d'Action ou vérité.
  score int not null default 0,
  gorgees int not null default 0,
  joues int not null default 0,
  actions int not null default 0,
  verites int not null default 0,
  refus int not null default 0,
  parti boolean not null default false,
  primary key (salon_id, place)
);
alter table public.phrases enable row level security;
alter table public.phrases_vues enable row level security;
alter table public.ambiance enable row level security;
alter table public.ambiance_joueurs enable row level security;
revoke all on public.phrases, public.phrases_vues, public.ambiance, public.ambiance_joueurs from public, anon, authenticated;

-- ------------------------------------------------------------- Règles
create function public._am_nom(p_jeu text) returns text
language sql immutable set search_path = '' as $$
  select case p_jeu when 'jamais' then 'Je n’ai jamais' when 'preferes' then 'Tu préfères' else 'Action ou vérité' end;
$$;

create function public._am_regler(p_jeu text, r jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'niveau', case when r ->> 'niveau' in ('soft', 'hard', 'mixte') then r ->> 'niveau' else 'soft' end,
    'compte', case when r ->> 'compte' = 'gorgees' then 'gorgees' else 'points' end,
    'montrer', p_jeu <> 'jamais' or coalesce((r ->> 'montrer')::boolean, true),
    'n', case when p_jeu = 'action' then least(10, greatest(1, coalesce((r ->> 'n')::int, 3)))
              else 5 * least(6, greatest(1, round(coalesce((r ->> 'n')::numeric, 15) / 5)::int)) end);
$$;

-- Met un prénom à la place de {autre} : « de Léa », mais « d'Inès ».
create function public._am_texte(p_texte text, p_prenom text) returns text
language sql immutable set search_path = '' as $$
  select replace(case when p_prenom ~* '^[aeiouyàâéèêëîïôûh]' then regexp_replace(p_texte, '\mde \{autre\}', 'd’{autre}', 'g') else p_texte end, '{autre}', p_prenom);
$$;

-- Tire une phrase que le groupe n'a pas vue, ou la plus ancienne. p_seul : une phrase qui ne nomme personne.
create function public._am_tirer(p_salon uuid, p_genre text, p_seul boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.ambiance; f public.phrases; c public.ambiance_joueurs;
begin
  select * into u from public.ambiance where salon_id = p_salon;
  select x.* into f from public.phrases x
    where x.genre = p_genre and (u.reglages ->> 'niveau' = 'mixte' or x.niveau = u.reglages ->> 'niveau') and not (p_seul and x.texte like '%{autre}%')
    order by (select max(v.le) from public.phrases_vues v join public.places p on p.tenu_par = v.profil
              where p.salon_id = p_salon and v.phrase = x.id) nulls first, gen_random_uuid() limit 1;
  if not found then raise exception 'pas_de_phrases'; end if;
  insert into public.phrases_vues (profil, phrase) select distinct tenu_par, f.id from public.places where salon_id = p_salon
    on conflict (profil, phrase) do update set le = excluded.le;
  if f.texte like '%{autre}%' then
    select * into c from public.ambiance_joueurs where salon_id = p_salon and not parti and place <> u.joueur order by gen_random_uuid() limit 1;
  end if;
  update public.ambiance set genre = p_genre, texte = public._am_texte(f.texte, coalesce(c.prenom, '')), texte_b = f.texte_b, cite = c.place where salon_id = p_salon;
end $$;

-- Une nouvelle phrase pour tous. Un téléphone qui sert à plusieurs joueurs laisse un peu plus de temps.
create function public._am_demander(p_salon uuid, p_numero int) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.ambiance; d int;
begin
  select * into u from public.ambiance where salon_id = p_salon;
  select 5000 + 15000 * coalesce(max(n), 1) into d from (select count(*) as n from public.ambiance_joueurs j join public.places p on p.id = j.place
    where j.salon_id = p_salon and not j.parti group by p.tenu_par) t;
  update public.ambiance_joueurs set reponse = null where salon_id = p_salon;
  update public.ambiance set phase = 'question', coup = coup + 1, numero = p_numero, duree = d, fin_le = now() + d * interval '1 millisecond' where salon_id = p_salon;
  perform public._am_tirer(p_salon, case u.jeu when 'jamais' then 'jamais' else 'prefere' end);
end $$;

-- Tout le monde découvre les réponses. Sans réponse, on passe.
create function public._am_reveler(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.ambiance; a int; b int; g int;
begin
  update public.ambiance set phase = 'resultat', coup = coup + 1, jouees = jouees + 1, fin_le = null where salon_id = p_salon and phase = 'question' returning * into u;
  if not found then return; end if;
  g := case when u.reglages ->> 'compte' = 'gorgees' then 1 else 0 end;
  update public.ambiance_joueurs set reponse = coalesce(reponse, 'passe'), joues = joues + 1 where salon_id = p_salon and not parti;
  if u.jeu = 'jamais' then
    update public.ambiance_joueurs set score = score + 1, gorgees = gorgees + g where salon_id = p_salon and not parti and reponse = 'oui';
  else
    select count(*) filter (where reponse = 'a'), count(*) filter (where reponse = 'b') into a, b from public.ambiance_joueurs where salon_id = p_salon and not parti;
    if a + b < 2 then return; end if;
    if a <> b then update public.ambiance_joueurs set score = score + 1 where salon_id = p_salon and not parti and reponse = case when a > b then 'a' else 'b' end; end if;
    update public.ambiance_joueurs set gorgees = gorgees + g where salon_id = p_salon and not parti and reponse in ('a', 'b') and (a = b or reponse = case when a < b then 'a' else 'b' end);
  end if;
end $$;

-- Une partie arrêtée compte après 5 phrases, ou quand tous ceux qui restent ont joué une fois.
create function public._am_finir(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.ambiance; tous boolean; m int;
begin
  select bool_and(joues > 0), max(score) into tous, m from public.ambiance_joueurs where salon_id = p_salon and not parti;
  update public.ambiance set phase = 'fin', coup = coup + 1, fin_le = null, comptee = coalesce(tous, false) and (jeu = 'action' or jouees >= 5)
    where salon_id = p_salon and phase <> 'fin' returning * into u;
  if not found then return; end if;
  update public.salons set statut = 'attente' where id = p_salon;
  if not u.comptee then return; end if;
  insert into public.parties (id, jeu, joueurs) values (u.id, public._am_nom(u.jeu), (select count(*) from public.ambiance_joueurs where salon_id = p_salon));
  -- Je n'ai jamais n'a pas de gagnant : mentir ne doit rien rapporter.
  insert into public.parties_joueurs (partie_id, profil, gagne)
    select u.id, p.tenu_par, u.jeu <> 'jamais' and m > 0 and j.score = m
    from public.ambiance_joueurs j join public.places p on p.id = j.place
    where j.salon_id = p_salon and p.avec_telephone and not j.parti;
end $$;

-- Action ou vérité : au joueur suivant, ou la fin.
create function public._am_tourner(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.ambiance;
begin
  select * into u from public.ambiance where salon_id = p_salon;
  if cardinality(u.file) = 0 then perform public._am_finir(p_salon); return; end if;
  update public.ambiance set phase = 'choix', coup = coup + 1, numero = jouees + 1, total = jouees + cardinality(file), joueur = file[1], file = file[2:],
    genre = null, texte = null, texte_b = null, cite = null, change = false, duree = 45000, fin_le = now() + interval '45 seconds' where salon_id = p_salon;
end $$;

create function public._am_depart(p_salon uuid, p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.ambiance;
begin
  select * into u from public.ambiance where salon_id = p_salon;
  if not found or u.phase = 'fin' then return; end if;
  update public.ambiance_joueurs set parti = true, reponse = case when u.phase <> 'question' then reponse end where salon_id = p_salon and place = p_place and not parti;
  if not found then return; end if;
  if u.jeu = 'action' then
    update public.ambiance set file = array_remove(file, p_place) where salon_id = p_salon;
    update public.ambiance set total = numero + cardinality(file) where salon_id = p_salon;
  end if;
  if (select count(*) from public.ambiance_joueurs where salon_id = p_salon and not parti) < 2 then
    perform public._am_finir(p_salon);
  elsif u.jeu = 'action' and u.joueur = p_place then
    perform public._am_tourner(p_salon);
  elsif u.phase = 'phrase' and u.cite = p_place then
    update public.ambiance set coup = coup + 1 where salon_id = p_salon;
    perform public._am_tirer(p_salon, u.genre);
  elsif u.phase = 'question' and not exists (select 1 from public.ambiance_joueurs where salon_id = p_salon and not parti and reponse is null) then
    perform public._am_reveler(p_salon);
  end if;
end $$;

-- ------------------------------------------------------------- Actions
create function public.ambiance_lancer(p_salon uuid, p_jeu text, p_reglages jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r jsonb; tous uuid[] := '{}'; t uuid[]; n int;
begin
  perform public._salon_hote(p_salon);
  if p_jeu not in ('jamais', 'preferes', 'action') then raise exception 'refuse'; end if;
  if exists (select 1 from public.salons where id = p_salon and statut = 'en_cours') then return; end if;
  select count(*) into n from public.places where salon_id = p_salon;
  if n < 3 then raise exception 'pas_assez'; end if;
  r := public._am_regler(p_jeu, p_reglages);
  perform public._effacer_parties(p_salon);
  if p_jeu = 'action' then
    -- Chacun passe une fois par tour, dans le désordre, et jamais deux fois de suite.
    for i in 1 .. (r ->> 'n')::int loop
      select array_agg(id order by gen_random_uuid()) into t from public.places where salon_id = p_salon;
      if t[1] = tous[cardinality(tous)] then t := t[2:] || t[1]; end if;
      tous := tous || t;
    end loop;
  end if;
  insert into public.ambiance (salon_id, jeu, reglages, phase, coup, total, file)
    values (p_salon, p_jeu, r, case when p_jeu = 'action' then 'choix' else 'question' end, 0, case when p_jeu = 'action' then cardinality(tous) else (r ->> 'n')::int end, tous);
  insert into public.ambiance_joueurs (salon_id, place, ordre, prenom, emoji)
    select p_salon, id, row_number() over (order by arrive_le), prenom, emoji from public.places where salon_id = p_salon;
  if p_jeu = 'action' then perform public._am_tourner(p_salon); else perform public._am_demander(p_salon, 1); end if;
  update public.salons set statut = 'en_cours', jeu = public._am_nom(p_jeu) where id = p_salon;
  perform public._prevenir(p_salon);
end $$;

create function public.ambiance_repondre(p_place uuid, p_coup int, p_reponse text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; u public.ambiance;
begin
  select salon_id into s from public.places where id = p_place and tenu_par = public._moi();
  if not found then raise exception 'refuse'; end if;
  perform 1 from public.salons where id = s for update;
  select * into u from public.ambiance where salon_id = s;
  if not found or u.phase <> 'question' or u.coup <> p_coup or p_reponse is null then return; end if;
  if not p_reponse = any (case u.jeu when 'jamais' then array['oui', 'non', 'passe'] else array['a', 'b', 'passe'] end) then return; end if;
  update public.ambiance_joueurs set reponse = p_reponse where salon_id = s and place = p_place and not parti and reponse is null;
  if not found then return; end if;
  if not exists (select 1 from public.ambiance_joueurs where salon_id = s and not parti and reponse is null) then perform public._am_reveler(s); end if;
  perform public._prevenir(s);
end $$;

-- p_action : action, verite, fait, refuse, changer, suite, ou contre pour la personne que la phrase nomme.
create function public.ambiance_jouer(p_place uuid, p_coup int, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; u public.ambiance; b int;
begin
  select salon_id into s from public.places where id = p_place and tenu_par = public._moi();
  if not found then raise exception 'refuse'; end if;
  perform 1 from public.salons where id = s for update;
  select * into u from public.ambiance where salon_id = s;
  if not found or u.jeu <> 'action' or u.coup <> p_coup or p_place is distinct from (case when p_action = 'contre' then u.cite else u.joueur end) then return; end if;
  if u.phase = 'choix' and p_action in ('action', 'verite') then
    -- Un défi prend du temps : l'hôte ne peut passer le tour qu'après trois minutes.
    update public.ambiance set phase = 'phrase', coup = coup + 1, duree = 180000, fin_le = now() + interval '3 minutes' where salon_id = s;
    perform public._am_tirer(s, p_action);
  elsif u.phase = 'phrase' and p_action = 'fait' then
    b := (u.genre = 'action')::int;
    update public.ambiance_joueurs set score = score + 1 + b, joues = joues + 1, actions = actions + b, verites = verites + 1 - b where salon_id = s and place = p_place;
    update public.ambiance set jouees = jouees + 1 where salon_id = s;
    perform public._am_tourner(s);
  elsif u.phase = 'phrase' and p_action = 'refuse' then
    update public.ambiance_joueurs set joues = joues + 1, refus = refus + 1, gorgees = gorgees + (u.reglages ->> 'compte' = 'gorgees')::int where salon_id = s and place = p_place;
    update public.ambiance set phase = 'refus', coup = coup + 1, jouees = jouees + 1, fin_le = null where salon_id = s;
  elsif u.phase = 'phrase' and p_action = 'changer' and not u.change then
    update public.ambiance set change = true, coup = coup + 1 where salon_id = s;
    perform public._am_tirer(s, u.genre);
  elsif u.phase = 'phrase' and p_action = 'contre' then
    update public.ambiance set coup = coup + 1 where salon_id = s;
    perform public._am_tirer(s, u.genre, true);
  elsif u.phase = 'refus' and p_action = 'suite' then
    perform public._am_tourner(s);
  else return;
  end if;
  perform public._prevenir(s);
end $$;

-- L'hôte fait avancer la partie. p_action : voir, suite, changer (la phrase de tous) ou sauter (un joueur qui ne joue pas).
create function public.ambiance_avancer(p_salon uuid, p_coup int, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.ambiance;
begin
  perform public._salon_hote(p_salon);
  perform 1 from public.salons where id = p_salon for update;
  select * into u from public.ambiance where salon_id = p_salon;
  if not found or u.coup <> p_coup then return; end if;
  if u.phase = 'question' and p_action = 'voir' then perform public._am_reveler(p_salon);
  elsif u.phase = 'question' and p_action = 'changer' then perform public._am_demander(p_salon, u.numero);
  elsif u.phase = 'resultat' and p_action = 'suite' then
    if u.numero >= u.total then perform public._am_finir(p_salon); else perform public._am_demander(p_salon, u.numero + 1); end if;
  elsif u.phase = 'refus' and p_action = 'suite' then perform public._am_tourner(p_salon);
  elsif u.phase in ('choix', 'phrase') and p_action = 'sauter' and u.fin_le < now() + interval '1 second' then
    update public.ambiance set jouees = jouees + 1 where salon_id = p_salon;
    perform public._am_tourner(p_salon);
  else return;
  end if;
  perform public._prevenir(p_salon);
end $$;

-- Chaque téléphone le signale à la fin des 20 secondes. Le serveur vérifie l'heure.
create function public.ambiance_temps(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public._est_membre(p_salon) then raise exception 'refuse'; end if;
  perform 1 from public.salons where id = p_salon for update;
  if not exists (select 1 from public.ambiance where salon_id = p_salon and phase = 'question' and fin_le <= now() + interval '400 milliseconds') then return; end if;
  perform public._am_reveler(p_salon);
  perform public._prevenir(p_salon);
end $$;

create function public.ambiance_terminer(p_salon uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._salon_hote(p_salon);
  perform public._am_finir(p_salon);
  perform public._prevenir(p_salon);
end $$;

-- ------------------------------------------------------------- Ce que voient les téléphones
-- Les réponses ne sortent d'ici qu'une fois révélées. Si les prénoms sont cachés, chacun ne reçoit que les siennes.
create function public._am_vue(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id, 'jeu', u.jeu, 'reglages', u.reglages, 'phase', u.phase, 'coup', u.coup, 'numero', u.numero, 'total', u.total, 'jouees', u.jouees,
    'genre', u.genre, 'texte', u.texte, 'texte_b', u.texte_b, 'joueur', u.joueur, 'cite', u.cite, 'change', u.change, 'duree', u.duree, 'comptee', u.comptee,
    'reste', case when u.fin_le is not null then greatest(0, round(extract(epoch from u.fin_le - now()) * 1000))::int end,
    'nombre', case when u.phase = 'resultat' then (select count(*) from public.ambiance_joueurs j where j.salon_id = p_salon and j.reponse = 'oui') end,
    'joueurs', (select jsonb_agg(jsonb_build_object('id', j.place, 'prenom', j.prenom, 'emoji', j.emoji, 'parti', j.parti, 'ici', t.ici,
        'a_repondu', j.reponse is not null,
        'reponse', case when t.ici or (u.phase = 'resultat' and t.montrer) then j.reponse end,
        'score', case when t.ici or t.montrer then j.score end, 'gorgees', case when t.ici or t.montrer then j.gorgees end,
        'actions', j.actions, 'verites', j.verites, 'refus', j.refus) order by j.ordre)
      from public.ambiance_joueurs j left join public.places p on p.id = j.place,
        lateral (select coalesce(p.tenu_par = auth.uid(), false) as ici, (u.reglages ->> 'montrer')::boolean as montrer) t
      where j.salon_id = p_salon))
  from public.ambiance u where u.salon_id = p_salon;
$$;

-- ------------------------------------------------------------- Fonctions communes à tous les jeux
create or replace function public._effacer_parties(p_salon uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.undercover where salon_id = p_salon;
  delete from public.purple where salon_id = p_salon;
  delete from public.ambiance where salon_id = p_salon;
  delete from public.loup where salon_id = p_salon;
$$;

create or replace function public._depart(p_salon uuid, p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._uc_depart(p_salon, p_place);
  perform public._pu_depart(p_salon, p_place);
  perform public._lg_depart(p_salon, p_place);
  perform public._am_depart(p_salon, p_place);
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
    'partie', public._uc_vue(s.id), 'purple', public._pu_vue(s.id), 'loup', public._lg_vue(s.id), 'ambiance', public._am_vue(s.id))
  from public.salons s
  where s.code = upper(trim(p_code)) and public._est_membre(s.id);
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as nom, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like '\_am\_%' or p.proname like 'ambiance\_%' or p.proname in ('_effacer_parties', '_depart'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.nom);
    if left(f.proname, 1) <> '_' then execute format('grant execute on function %s to authenticated', f.nom); end if;
  end loop;
end $$;
