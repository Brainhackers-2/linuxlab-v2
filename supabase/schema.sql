-- ============================================================================
-- LINUXLAB · Schéma complet Supabase (PostgreSQL + Auth + RLS + RPC + Realtime)
-- Inclut : Accès membres validés, demandes d'adhésion, WhatsApp, Admin,
-- classement automatique, notifications, rapports PDF/WhatsApp & duels.
-- ============================================================================

-- 1. Trigger utilitaire updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Profils membres & rôles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '' check (char_length(first_name) <= 60),
  last_name text not null default '' check (char_length(last_name) <= 60),
  display_name text not null default 'Etudiant' check (char_length(display_name) between 1 and 100),
  email text,
  whatsapp_number text not null default '' check (char_length(whatsapp_number) <= 24),
  role text not null default 'member' check (role in ('member', 'admin')),
  membership_status text not null default 'pending' check (membership_status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  theme text not null default 'dark' check (theme in ('light', 'dark')),
  vim_mode boolean not null default false,
  sound_enabled boolean not null default true,
  ubuntu_prefs jsonb not null default '{}'::jsonb,
  favorite_commands text[] not null default '{}',
  daily_usage_date text not null default '',
  daily_usage_seconds integer not null default 0 check (daily_usage_seconds >= 0),
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists daily_usage_date text not null default '';
alter table public.profiles add column if not exists daily_usage_seconds integer not null default 0;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 3. Demandes d'adhésion envoyées à l'administrateur
create table if not exists public.membership_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references auth.users(id) on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text not null check (char_length(last_name) between 1 and 60),
  email text not null check (char_length(email) between 3 and 200),
  whatsapp_number text not null check (char_length(whatsapp_number) between 6 and 24),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_membership_requests_updated_at on public.membership_requests;
create trigger trg_membership_requests_updated_at
  before update on public.membership_requests
  for each row execute function public.set_updated_at();

create index if not exists idx_membership_requests_status
  on public.membership_requests (status, created_at desc);

-- 4. Notifications utilisateur & administrateur
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null default 'info' check (
    type in ('membership_submitted', 'membership_approved', 'membership_rejected', 'report_sent', 'info')
  ),
  title text not null check (char_length(title) between 1 and 140),
  message text not null check (char_length(message) between 1 and 1000),
  is_read boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

-- 5. Progression pédagogique & VFS Linux
create table if not exists public.user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  solved_step_ids text[] not null default '{}',
  explored_module_ids text[] not null default '{}',
  completed_modules text[] not null default '{}',
  has_used_root boolean not null default false,
  last_daily_solved_date text,
  vfs_snapshot jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_progress_updated_at on public.user_progress;
create trigger trg_user_progress_updated_at
  before update on public.user_progress
  for each row execute function public.set_updated_at();

-- 6. Statistiques d'activité Terminal
create table if not exists public.user_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_terminal_seconds integer not null default 0 check (total_terminal_seconds >= 0),
  successful_commands_count integer not null default 0 check (successful_commands_count >= 0),
  daily_commands jsonb not null default '{}'::jsonb,
  command_counts jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_stats_updated_at on public.user_stats;
create trigger trg_user_stats_updated_at
  before update on public.user_stats
  for each row execute function public.set_updated_at();

-- 7. Classement global des Duels
create table if not exists public.duel_leaderboard (
  id text primary key check (char_length(id) between 1 and 128),
  user_id uuid references auth.users(id) on delete set null,
  player_name text not null check (char_length(player_name) between 1 and 60),
  score integer not null check (score >= 1 and score <= total),
  total integer not null check (total between 1 and 50),
  elapsed_ms integer not null check (elapsed_ms >= 100 and elapsed_ms <= 3600000),
  mistakes integer not null default 0 check (mistakes >= 0 and mistakes <= 500),
  format text not null check (format in ('quiz', 'typing', 'terminal')),
  mode text not null check (mode in ('online', 'ai', 'local')),
  verified boolean not null default true,
  achieved_at timestamptz not null default now()
);

create index if not exists idx_duel_leaderboard_period_score
  on public.duel_leaderboard (achieved_at desc, score desc, elapsed_ms asc);

-- 8. Historique personnel des compétitions
create table if not exists public.competition_history (
  id text primary key check (char_length(id) between 1 and 128),
  user_id uuid not null references auth.users(id) on delete cascade,
  finished_at bigint not null,
  mode text not null check (mode in ('online', 'ai', 'local')),
  format text not null check (format in ('quiz', 'typing', 'terminal')),
  room_code text,
  winner_name text not null,
  question_count integer not null check (question_count >= 1),
  time_limit_sec integer not null check (time_limit_sec >= 10),
  participants jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 9. Salles de Duel multijoueur
create table if not exists public.duel_rooms (
  code text primary key check (char_length(code) between 4 and 12),
  host_player_id text not null,
  host_user_id uuid references auth.users(id) on delete set null,
  seed integer not null,
  format text not null check (format in ('quiz', 'typing', 'terminal')),
  theme text not null default 'toutes',
  question_count integer not null check (question_count between 1 and 20),
  time_limit_sec integer not null check (time_limit_sec = 0 or (time_limit_sec between 30 and 1800)),
  max_players integer not null default 8 check (max_players between 2 and 16),
  auto_start_on_join boolean not null default true,
  custom_tasks jsonb,
  status text not null default 'waiting' check (status in ('waiting', 'racing', 'finished')),
  start_at_ms bigint,
  winner_player_id text,
  finished_order text[] not null default '{}',
  players jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_duel_rooms_updated_at on public.duel_rooms;
create trigger trg_duel_rooms_updated_at
  before update on public.duel_rooms
  for each row execute function public.set_updated_at();

-- 10. Configuration & journal des rapports PDF / WhatsApp
create table if not exists public.report_settings (
  id text primary key default 'default',
  frequency text not null default 'weekly' check (frequency in ('every_two_days', 'weekly', 'manual')),
  auto_whatsapp boolean not null default true,
  include_top_n integer not null default 15 check (include_top_n between 3 and 100),
  last_sent_at timestamptz,
  next_due_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.report_settings (id, frequency, auto_whatsapp, include_top_n, next_due_at)
values ('default', 'weekly', true, 15, now() + interval '7 days')
on conflict (id) do nothing;

create table if not exists public.report_logs (
  id uuid primary key default gen_random_uuid(),
  generated_by uuid references auth.users(id) on delete set null,
  frequency text not null check (frequency in ('every_two_days', 'weekly', 'manual')),
  channel text not null check (channel in ('pdf', 'whatsapp', 'both')),
  recipients_count integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  summary_text text not null default '',
  details jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 10b. Paramètres globaux d'accès (temps de découverte, quota quotidien & plage horaire)
create table if not exists public.app_settings (
  id text primary key default 'default',
  visitor_discovery_seconds integer not null default 120 check (visitor_discovery_seconds between 10 and 14400),
  daily_limit_enabled boolean not null default true,
  daily_limit_seconds integer not null default 18000 check (daily_limit_seconds between 60 and 86400),
  schedule_enabled boolean not null default false,
  allowed_start_time text not null default '08:00' check (allowed_start_time ~ '^\d{2}:\d{2}$'),
  allowed_end_time text not null default '22:00' check (allowed_end_time ~ '^\d{2}:\d{2}$'),
  admin_email text not null default 'admin@linuxlab.sn',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings add column if not exists admin_email text not null default 'admin@linuxlab.sn';

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- 10c. Codes d'accès temporaires créés par l'administrateur
create table if not exists public.temp_access_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (char_length(code) between 4 and 32),
  label text not null check (char_length(label) between 1 and 80),
  duration_minutes integer not null check (duration_minutes between 1 and 43200),
  first_used_at timestamptz,
  expires_at timestamptz,
  is_revoked boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_temp_access_codes_code
  on public.temp_access_codes (code);

-- 10d. Journal d'audit des actions administrateur
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  target_label text not null default '',
  details text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created
  on public.admin_audit_logs (created_at desc);

insert into public.app_settings (
  id, visitor_discovery_seconds, daily_limit_enabled, daily_limit_seconds,
  schedule_enabled, allowed_start_time, allowed_end_time
)
values ('default', 120, true, 18000, false, '08:00', '22:00')
on conflict (id) do nothing;

-- 11. Helpers de sécurité (SECURITY DEFINER sans récursion RLS)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.is_approved_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and (membership_status = 'approved' or role = 'admin')
  );
$$;

-- Empêcher un non-admin de modifier role, membership_status, approved_at, approved_by
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role := old.role;
    new.membership_status := old.membership_status;
    new.rejection_reason := old.rejection_reason;
    new.approved_at := old.approved_at;
    new.approved_by := old.approved_by;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileged_columns on public.profiles;
create trigger trg_protect_profile_privileged_columns
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- 12. Initialisation automatique à l'inscription + alerte à l'administrateur
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text;
  v_last text;
  v_display text;
  v_whatsapp text;
  v_is_admin boolean;
  v_admin_rec record;
  v_admin_email text;
begin
  v_first := left(coalesce(nullif(trim(new.raw_user_meta_data->>'first_name'), ''), ''), 60);
  v_last := left(coalesce(nullif(trim(new.raw_user_meta_data->>'last_name'), ''), ''), 60);
  v_whatsapp := left(coalesce(nullif(trim(new.raw_user_meta_data->>'whatsapp_number'), ''), ''), 24);
  v_display := left(coalesce(
    nullif(trim(concat_ws(' ', nullif(v_first, ''), nullif(v_last, ''))), ''),
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Etudiant'
  ), 100);

  select lower(coalesce(admin_email, 'admin@linuxlab.sn'))
  into v_admin_email
  from public.app_settings
  where id = 'default';

  v_is_admin := lower(coalesce(new.email, '')) = coalesce(v_admin_email, 'admin@linuxlab.sn');

  insert into public.profiles (
    id, first_name, last_name, display_name, email, whatsapp_number,
    role, membership_status, approved_at
  )
  values (
    new.id,
    v_first,
    v_last,
    v_display,
    new.email,
    v_whatsapp,
    case when v_is_admin then 'admin' else 'member' end,
    case when v_is_admin then 'approved' else 'pending' end,
    case when v_is_admin then now() else null end
  )
  on conflict (id) do nothing;

  insert into public.user_progress (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.user_stats (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  if not v_is_admin then
    insert into public.membership_requests (
      user_id, first_name, last_name, email, whatsapp_number, status
    )
    values (
      new.id,
      coalesce(nullif(v_first, ''), v_display),
      coalesce(nullif(v_last, ''), '-'),
      coalesce(new.email, ''),
      coalesce(nullif(v_whatsapp, ''), 'Non renseigné'),
      'pending'
    )
    on conflict (user_id) do nothing;

    insert into public.notifications (user_id, type, title, message)
    values (
      new.id,
      'membership_submitted',
      'Demande d''adhésion envoyée',
      'Votre demande a été transmise à l''administrateur. Vous recevrez une notification dès validation.'
    );

    for v_admin_rec in select id from public.profiles where role = 'admin' loop
      insert into public.notifications (user_id, type, title, message, metadata)
      values (
        v_admin_rec.id,
        'membership_submitted',
        'Nouvelle demande d''adhésion',
        format('%s (%s · WhatsApp : %s) souhaite rejoindre LinuxLab.', v_display, coalesce(new.email, ''), coalesce(nullif(v_whatsapp, ''), 'Non renseigné')),
        jsonb_build_object('applicant_user_id', new.id, 'email', coalesce(new.email, ''), 'whatsapp_number', v_whatsapp)
      );
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 13. RPC Admin : Valider ou refuser un membre + notifier l'utilisateur
create or replace function public.admin_review_membership(
  target_user_id uuid,
  decision text,
  reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_reason text;
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : administrateur requis.';
  end if;

  if decision not in ('approved', 'rejected', 'pending') then
    raise exception 'Décision invalide.';
  end if;

  v_clean_reason := nullif(trim(coalesce(reason, '')), '');

  update public.profiles
  set
    membership_status = decision,
    rejection_reason = case when decision = 'rejected' then v_clean_reason else null end,
    approved_at = case when decision = 'approved' then now() else null end,
    approved_by = case when decision = 'approved' then auth.uid() else null end,
    updated_at = now()
  where id = target_user_id;

  update public.membership_requests
  set
    status = decision,
    rejection_reason = case when decision = 'rejected' then v_clean_reason else null end,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    updated_at = now()
  where user_id = target_user_id;

  if decision = 'approved' then
    insert into public.notifications (user_id, type, title, message)
    values (
      target_user_id,
      'membership_approved',
      'Adhésion acceptée !',
      'Votre compte LinuxLab vient d''être validé par l''administrateur. Vous avez désormais accès à toutes les fonctionnalités.'
    );
  elsif decision = 'rejected' then
    insert into public.notifications (user_id, type, title, message)
    values (
      target_user_id,
      'membership_rejected',
      'Demande d''adhésion refusée',
      coalesce('Votre demande n''a pas été retenue : ' || v_clean_reason, 'Votre demande d''adhésion a été refusée par l''administrateur.')
    );
  end if;
end;
$$;

-- 14. RPC Classement automatique des membres (sans exposer d'email/WhatsApp aux membres)
create or replace function public.get_member_rankings()
returns table (
  user_id uuid,
  display_name text,
  role text,
  tp_count integer,
  modules_count integer,
  commands_count integer,
  terminal_seconds integer,
  duel_best_score integer,
  score_total integer,
  rank bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with base as (
    select
      p.id as user_id,
      p.display_name,
      p.role,
      coalesce(array_length(up.solved_step_ids, 1), 0) as tp_count,
      coalesce(array_length(up.completed_modules, 1), 0) as modules_count,
      coalesce(us.successful_commands_count, 0) as commands_count,
      coalesce(us.total_terminal_seconds, 0) as terminal_seconds,
      coalesce((
        select max(dl.score) from public.duel_leaderboard dl where dl.user_id = p.id
      ), 0) as duel_best_score
    from public.profiles p
    left join public.user_progress up on up.user_id = p.id
    left join public.user_stats us on us.user_id = p.id
    where public.is_approved_member()
      and (p.membership_status = 'approved' or p.role = 'admin')
  ),
  scored as (
    select
      b.*,
      (b.tp_count * 15 + b.modules_count * 25 + least(b.commands_count, 500) + b.duel_best_score * 10)::integer as score_total
    from base b
  )
  select
    s.user_id,
    s.display_name,
    s.role,
    s.tp_count,
    s.modules_count,
    s.commands_count,
    s.terminal_seconds,
    s.duel_best_score,
    s.score_total,
    dense_rank() over (order by s.score_total desc, s.tp_count desc, s.commands_count desc, s.display_name asc) as rank
  from scored s
  order by rank asc, s.display_name asc;
$$;

-- 15. RPC Admin : Vue complète des membres (avec WhatsApp, email, activité & progression)
drop function if exists public.admin_get_members_overview();
create or replace function public.admin_get_members_overview()
returns table (
  id uuid,
  first_name text,
  last_name text,
  display_name text,
  email text,
  whatsapp_number text,
  role text,
  membership_status text,
  rejection_reason text,
  daily_usage_date text,
  daily_usage_seconds integer,
  last_active_at timestamptz,
  created_at timestamptz,
  tp_count integer,
  modules_count integer,
  explored_count integer,
  commands_count integer,
  terminal_seconds integer,
  duel_best_score integer,
  score_total integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.first_name,
    p.last_name,
    p.display_name,
    p.email,
    p.whatsapp_number,
    p.role,
    p.membership_status,
    p.rejection_reason,
    p.daily_usage_date,
    p.daily_usage_seconds,
    p.last_active_at,
    p.created_at,
    coalesce(array_length(up.solved_step_ids, 1), 0) as tp_count,
    coalesce(array_length(up.completed_modules, 1), 0) as modules_count,
    coalesce(array_length(up.explored_module_ids, 1), 0) as explored_count,
    coalesce(us.successful_commands_count, 0) as commands_count,
    coalesce(us.total_terminal_seconds, 0) as terminal_seconds,
    coalesce((
      select max(dl.score) from public.duel_leaderboard dl where dl.user_id = p.id
    ), 0) as duel_best_score,
    (
      coalesce(array_length(up.solved_step_ids, 1), 0) * 15
      + coalesce(array_length(up.completed_modules, 1), 0) * 25
      + least(coalesce(us.successful_commands_count, 0), 500)
      + coalesce((select max(dl.score) from public.duel_leaderboard dl where dl.user_id = p.id), 0) * 10
    )::integer as score_total
  from public.profiles p
  left join public.user_progress up on up.user_id = p.id
  left join public.user_stats us on us.user_id = p.id
  where public.is_admin()
  order by
    case when p.membership_status = 'pending' then 0 when p.membership_status = 'approved' then 1 else 2 end,
    score_total desc,
    p.created_at desc;
$$;

-- 15b. RPC Suivi temps quotidien membre & réinitialisation Admin
create or replace function public.increment_my_daily_usage(
  p_date text,
  p_seconds integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_date text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    return;
  end if;

  v_date := left(coalesce(p_date, ''), 10);
  if v_date !~ '^\d{4}-\d{2}-\d{2}$' then
    v_date := to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
  end if;

  update public.profiles
  set
    daily_usage_date = v_date,
    daily_usage_seconds = case
      when daily_usage_date = v_date
        then greatest(daily_usage_seconds, least(86400, greatest(0, p_seconds)))
      else least(86400, greatest(0, p_seconds))
    end,
    last_active_at = now()
  where id = v_uid;
end;
$$;

create or replace function public.admin_reset_member_daily_usage(
  target_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : administrateur requis.';
  end if;

  update public.profiles
  set
    daily_usage_date = '',
    daily_usage_seconds = 0,
    updated_at = now()
  where id = target_user_id;
end;
$$;

-- 15c. RPC Heure & date serveur (empêche le contournement via l'horloge du PC)
create or replace function public.get_server_time_info()
returns table (
  server_date text,
  server_hhmm text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    to_char(now() at time zone 'UTC', 'YYYY-MM-DD') as server_date,
    to_char(now() at time zone 'UTC', 'HH24:MI') as server_hhmm;
$$;

-- 15d. RPC Codes d'accès temporaires (activation & vérification côté serveur)
create or replace function public.redeem_temp_access_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text;
  v_row public.temp_access_codes%rowtype;
  v_expires timestamptz;
  v_rem integer;
begin
  v_clean := upper(trim(coalesce(p_code, '')));
  if v_clean = '' then
    return jsonb_build_object('ok', false, 'error', 'Veuillez saisir un code d''accès.');
  end if;

  select * into v_row
  from public.temp_access_codes
  where upper(code) = v_clean
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Code d''accès introuvable.');
  end if;

  if v_row.is_revoked then
    return jsonb_build_object('ok', false, 'error', 'Ce code d''accès a été révoqué par l''administrateur.');
  end if;

  if v_row.first_used_at is null then
    v_expires := now() + make_interval(mins => v_row.duration_minutes);
    update public.temp_access_codes
    set first_used_at = now(),
        expires_at = v_expires
    where id = v_row.id;
  else
    v_expires := v_row.expires_at;
  end if;

  v_rem := floor(extract(epoch from (v_expires - now())))::integer;
  if v_rem <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Ce code temporaire est expiré.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'code', v_row.code,
    'label', v_row.label,
    'duration_minutes', v_row.duration_minutes,
    'expires_at', v_expires,
    'remaining_seconds', v_rem
  );
end;
$$;

create or replace function public.check_temp_access_code(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_clean text;
  v_row public.temp_access_codes%rowtype;
  v_rem integer;
begin
  v_clean := upper(trim(coalesce(p_code, '')));
  if v_clean = '' then
    return jsonb_build_object('ok', false, 'error', 'Code manquant.');
  end if;

  select * into v_row
  from public.temp_access_codes
  where upper(code) = v_clean
  limit 1;

  if not found or v_row.is_revoked then
    return jsonb_build_object('ok', false, 'error', 'Code invalide ou révoqué.');
  end if;

  if v_row.expires_at is null then
    return jsonb_build_object(
      'ok', true,
      'code', v_row.code,
      'label', v_row.label,
      'duration_minutes', v_row.duration_minutes,
      'remaining_seconds', v_row.duration_minutes * 60
    );
  end if;

  v_rem := floor(extract(epoch from (v_row.expires_at - now())))::integer;
  if v_rem <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Temps d''accès temporaire écoulé.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'code', v_row.code,
    'label', v_row.label,
    'duration_minutes', v_row.duration_minutes,
    'expires_at', v_row.expires_at,
    'remaining_seconds', v_rem
  );
end;
$$;

-- ============================================================================
-- 16. ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.membership_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.user_progress enable row level security;
alter table public.user_stats enable row level security;
alter table public.duel_leaderboard enable row level security;
alter table public.competition_history enable row level security;
alter table public.duel_rooms enable row level security;
alter table public.report_settings enable row level security;
alter table public.report_logs enable row level security;
alter table public.app_settings enable row level security;
alter table public.temp_access_codes enable row level security;
alter table public.admin_audit_logs enable row level security;

-- Profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id and role = 'member' and membership_status = 'pending');

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
  for update using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_delete_admin" on public.profiles;
create policy "profiles_delete_admin" on public.profiles
  for delete using (public.is_admin() and auth.uid() <> id);

-- Membership requests
drop policy if exists "requests_select_own_or_admin" on public.membership_requests;
create policy "requests_select_own_or_admin" on public.membership_requests
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "requests_insert_own" on public.membership_requests;
create policy "requests_insert_own" on public.membership_requests
  for insert with check (auth.uid() = user_id and status = 'pending');

drop policy if exists "requests_update_admin" on public.membership_requests;
create policy "requests_update_admin" on public.membership_requests
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "requests_delete_admin" on public.membership_requests;
create policy "requests_delete_admin" on public.membership_requests
  for delete using (public.is_admin());

-- Notifications
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "notifications_insert_admin" on public.notifications;
create policy "notifications_insert_admin" on public.notifications
  for insert with check (public.is_admin() or auth.uid() = user_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Progress & Stats (uniquement membres approuvés ou admins, ou propriétaire)
drop policy if exists "progress_select_own_or_admin" on public.user_progress;
create policy "progress_select_own_or_admin" on public.user_progress
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "progress_write_own" on public.user_progress;
create policy "progress_write_own" on public.user_progress
  for all using (auth.uid() = user_id and public.is_approved_member())
  with check (auth.uid() = user_id and public.is_approved_member());

drop policy if exists "stats_select_own_or_admin" on public.user_stats;
create policy "stats_select_own_or_admin" on public.user_stats
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "stats_write_own" on public.user_stats;
create policy "stats_write_own" on public.user_stats
  for all using (auth.uid() = user_id and public.is_approved_member())
  with check (auth.uid() = user_id and public.is_approved_member());

-- Duel Leaderboard
drop policy if exists "leaderboard_read_verified" on public.duel_leaderboard;
create policy "leaderboard_read_verified" on public.duel_leaderboard
  for select using (verified = true);

drop policy if exists "leaderboard_insert_approved" on public.duel_leaderboard;
create policy "leaderboard_insert_approved" on public.duel_leaderboard
  for insert with check (auth.uid() = user_id and verified = true and public.is_approved_member());

-- Competition History
drop policy if exists "history_own" on public.competition_history;
create policy "history_own" on public.competition_history
  for all using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id);

-- Duel Rooms
drop policy if exists "duel_rooms_read_approved" on public.duel_rooms;
create policy "duel_rooms_read_approved" on public.duel_rooms
  for select using (public.is_approved_member());

drop policy if exists "duel_rooms_insert_approved" on public.duel_rooms;
create policy "duel_rooms_insert_approved" on public.duel_rooms
  for insert with check (auth.uid() = host_user_id and public.is_approved_member());

drop policy if exists "duel_rooms_update_approved" on public.duel_rooms;
create policy "duel_rooms_update_approved" on public.duel_rooms
  for update using (public.is_approved_member())
  with check (public.is_approved_member());

drop policy if exists "duel_rooms_delete_host_or_admin" on public.duel_rooms;
create policy "duel_rooms_delete_host_or_admin" on public.duel_rooms
  for delete using (auth.uid() = host_user_id or public.is_admin());

-- Report Settings & Logs (Admin uniquement)
drop policy if exists "report_settings_admin" on public.report_settings;
create policy "report_settings_admin" on public.report_settings
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "report_logs_admin" on public.report_logs;
create policy "report_logs_admin" on public.report_logs
  for all using (public.is_admin()) with check (public.is_admin());

-- App Access Settings (lecture publique, écriture Admin uniquement)
drop policy if exists "app_settings_read_all" on public.app_settings;
create policy "app_settings_read_all" on public.app_settings
  for select using (true);

drop policy if exists "app_settings_write_admin" on public.app_settings;
create policy "app_settings_write_admin" on public.app_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- Temp Access Codes (Admin uniquement)
drop policy if exists "temp_access_codes_admin" on public.temp_access_codes;
create policy "temp_access_codes_admin" on public.temp_access_codes
  for all using (public.is_admin()) with check (public.is_admin());

-- Admin Audit Logs (Admin uniquement)
drop policy if exists "admin_audit_logs_admin" on public.admin_audit_logs;
create policy "admin_audit_logs_admin" on public.admin_audit_logs
  for all using (public.is_admin()) with check (public.is_admin());

-- Permissions d'exécution RPC
grant execute on function public.admin_review_membership(uuid, text, text) to authenticated;
grant execute on function public.get_member_rankings() to authenticated;
grant execute on function public.admin_get_members_overview() to authenticated;
grant execute on function public.increment_my_daily_usage(text, integer) to authenticated;
grant execute on function public.admin_reset_member_daily_usage(uuid) to authenticated;
grant execute on function public.get_server_time_info() to anon, authenticated;
grant execute on function public.redeem_temp_access_code(text) to anon, authenticated;
grant execute on function public.check_temp_access_code(text) to anon, authenticated;

-- ============================================================================
-- 17. RATTRAPAGE UTILISATEURS EXISTANTS & PROMOTION ADMIN
-- (Utile si des comptes ont été créés dans Auth avant l'exécution de ce SQL)
-- ============================================================================
insert into public.profiles (
  id, first_name, last_name, display_name, email, whatsapp_number,
  role, membership_status, approved_at
)
select
  u.id,
  left(coalesce(nullif(trim(u.raw_user_meta_data->>'first_name'), ''), ''), 60),
  left(coalesce(nullif(trim(u.raw_user_meta_data->>'last_name'), ''), ''), 60),
  left(coalesce(
    nullif(trim(concat_ws(' ', nullif(trim(u.raw_user_meta_data->>'first_name'), ''), nullif(trim(u.raw_user_meta_data->>'last_name'), ''))), ''),
    nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'Etudiant'
  ), 100),
  u.email,
  left(coalesce(nullif(trim(u.raw_user_meta_data->>'whatsapp_number'), ''), ''), 24),
  case when lower(coalesce(u.email, '')) = (
    select lower(coalesce(admin_email, 'admin@linuxlab.sn')) from public.app_settings where id = 'default'
  ) then 'admin' else 'member' end,
  case when lower(coalesce(u.email, '')) = (
    select lower(coalesce(admin_email, 'admin@linuxlab.sn')) from public.app_settings where id = 'default'
  ) then 'approved' else 'pending' end,
  case when lower(coalesce(u.email, '')) = (
    select lower(coalesce(admin_email, 'admin@linuxlab.sn')) from public.app_settings where id = 'default'
  ) then now() else null end
from auth.users u
on conflict (id) do update
set
  email = coalesce(public.profiles.email, excluded.email),
  role = case
    when lower(coalesce(excluded.email, '')) = (
      select lower(coalesce(admin_email, 'admin@linuxlab.sn')) from public.app_settings where id = 'default'
    ) then 'admin'
    else public.profiles.role
  end,
  membership_status = case
    when lower(coalesce(excluded.email, '')) = (
      select lower(coalesce(admin_email, 'admin@linuxlab.sn')) from public.app_settings where id = 'default'
    ) then 'approved'
    else public.profiles.membership_status
  end,
  approved_at = case
    when lower(coalesce(excluded.email, '')) = (
      select lower(coalesce(admin_email, 'admin@linuxlab.sn')) from public.app_settings where id = 'default'
    ) then coalesce(public.profiles.approved_at, now())
    else public.profiles.approved_at
  end;

insert into public.user_progress (user_id)
select id from auth.users
on conflict (user_id) do nothing;

insert into public.user_stats (user_id)
select id from auth.users
on conflict (user_id) do nothing;

-- ============================================================================
-- 18. SUPABASE REALTIME (Notifications, Demandes, Duels, Paramètres)
-- ============================================================================
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.membership_requests;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.duel_rooms;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.app_settings;
exception when duplicate_object then null;
end $$;
