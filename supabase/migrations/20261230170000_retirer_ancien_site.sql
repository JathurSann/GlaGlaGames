-- Retire les tables de l'ancien site et le code qui ne servait qu'à elles. Sans « cascade » : si quelque
-- chose de l'app en dépendait encore, tout serait annulé.
-- Le déclencheur d'abord : il écrivait dans « profiles » à chaque inscription et bloquerait les nouveaux comptes.
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists
  public.handle_new_user(), public._after_elimination(uuid), public._can_act(uuid), public._finish(uuid, text), public._gen_code(),
  public._host_room(uuid), public._norm(text), public._reset_players(uuid), public._resolve(uuid), public._touch(uuid), public._winner(uuid),
  public.add_local_player(uuid, text), public.begin_debate(uuid), public.cast_vote(uuid, uuid), public.create_room(text),
  public.extend_debate(uuid, integer), public.force_resolve(uuid), public.get_my_secret(uuid), public.get_reveal(uuid),
  public.join_room(text, text), public.mark_ready(uuid), public.mrwhite_guess(uuid, text), public.next_round(uuid), public.play_again(uuid),
  public.remove_player(uuid), public.start_game(uuid), public.start_vote(uuid), public.update_settings(uuid, jsonb);
drop table if exists public.votes, public.player_secrets, public.room_secrets, public.room_players, public.rooms, public.word_pairs, public.profiles;
drop function if exists public.is_room_member(uuid), public._uid();
