import { DbProviderId } from './types';

export const POSTGRES_SUPABASE_SQL = `-- DayGrid Activity Heatmap Schema (PostgreSQL / Supabase)
-- Creates trackers, daily entries, source bindings, API request logs,
-- date indexes, atomic event aggregation function, and Realtime publication.

-- 1. Trackers table
create table if not exists public.daygrid_trackers (
  id text primary key,
  title text not null,
  unit text not null default '',
  color text not null default 'green',
  thresholds jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Daily activity entries (one row per tracker per YYYY-MM-DD date)
create table if not exists public.daygrid_entries (
  id bigserial primary key,
  tracker_id text not null references public.daygrid_trackers(id) on delete cascade,
  entry_date date not null,
  value numeric not null check (value >= 0),
  updated_at timestamptz not null default now(),
  unique (tracker_id, entry_date)
);

-- 3. Activity source bindings (e.g., API requests, webhooks, commits)
create table if not exists public.daygrid_bindings (
  id text primary key,
  tracker_id text not null references public.daygrid_trackers(id) on delete cascade,
  source_name text not null,
  source_type text not null default 'api_requests',
  unit_label text not null default '',
  aggregation_mode text not null default 'daily_sum'
    check (aggregation_mode in ('increment_event', 'daily_sum', 'daily_max')),
  enabled boolean not null default true,
  color_thresholds jsonb,
  last_event_at timestamptz,
  created_at timestamptz not null default now()
);

-- 4. Raw API request & event ingestion audit log
create table if not exists public.daygrid_api_logs (
  id bigserial primary key,
  tracker_id text not null references public.daygrid_trackers(id) on delete cascade,
  binding_id text references public.daygrid_bindings(id) on delete set null,
  event_date date not null default current_date,
  amount numeric not null default 1,
  endpoint text,
  method text,
  status_code integer,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 5. Date & lookup indexes for fast 365-day / annual heatmap queries
create index if not exists idx_daygrid_entries_date
  on public.daygrid_entries (entry_date);

create index if not exists idx_daygrid_entries_tracker_date
  on public.daygrid_entries (tracker_id, entry_date desc);

create index if not exists idx_daygrid_bindings_tracker
  on public.daygrid_bindings (tracker_id) where enabled = true;

create index if not exists idx_daygrid_api_logs_event_date
  on public.daygrid_api_logs (tracker_id, event_date desc);

create index if not exists idx_daygrid_api_logs_created_at
  on public.daygrid_api_logs (created_at desc);

-- 6. Atomic event ingestion helper (+1 per event, daily sum, or daily max)
create or replace function public.record_daygrid_event(
  p_tracker_id text,
  p_binding_id text default null,
  p_event_date date default current_date,
  p_amount numeric default 1,
  p_mode text default 'daily_sum',
  p_endpoint text default null,
  p_method text default null,
  p_status_code integer default null,
  p_metadata jsonb default '{}'::jsonb
) returns numeric
language plpgsql
security definer
as $$
declare
  v_delta numeric;
  v_new_value numeric;
begin
  v_delta := case when p_mode = 'increment_event' then 1 else greatest(p_amount, 0) end;

  insert into public.daygrid_api_logs (
    tracker_id, binding_id, event_date, amount, endpoint, method, status_code, metadata
  ) values (
    p_tracker_id, p_binding_id, p_event_date, v_delta, p_endpoint, p_method, p_status_code, p_metadata
  );

  if p_mode = 'daily_max' then
    insert into public.daygrid_entries (tracker_id, entry_date, value, updated_at)
    values (p_tracker_id, p_event_date, v_delta, now())
    on conflict (tracker_id, entry_date) do update
      set value = greatest(public.daygrid_entries.value, excluded.value),
          updated_at = now()
    returning value into v_new_value;
  else
    insert into public.daygrid_entries (tracker_id, entry_date, value, updated_at)
    values (p_tracker_id, p_event_date, v_delta, now())
    on conflict (tracker_id, entry_date) do update
      set value = public.daygrid_entries.value + excluded.value,
          updated_at = now()
    returning value into v_new_value;
  end if;

  if p_binding_id is not null then
    update public.daygrid_bindings
      set last_event_at = now()
      where id = p_binding_id;
  end if;

  return v_new_value;
end;
$$;

-- 7. Enable Row Level Security (starter policies — tighten with auth.uid() for multi-user)
alter table public.daygrid_trackers enable row level security;
alter table public.daygrid_entries enable row level security;
alter table public.daygrid_bindings enable row level security;
alter table public.daygrid_api_logs enable row level security;

drop policy if exists "Allow anon access to daygrid_trackers" on public.daygrid_trackers;
create policy "Allow anon access to daygrid_trackers"
  on public.daygrid_trackers for all to anon, authenticated using (true) with check (true);

drop policy if exists "Allow anon access to daygrid_entries" on public.daygrid_entries;
create policy "Allow anon access to daygrid_entries"
  on public.daygrid_entries for all to anon, authenticated using (true) with check (true);

drop policy if exists "Allow anon access to daygrid_bindings" on public.daygrid_bindings;
create policy "Allow anon access to daygrid_bindings"
  on public.daygrid_bindings for all to anon, authenticated using (true) with check (true);

drop policy if exists "Allow anon access to daygrid_api_logs" on public.daygrid_api_logs;
create policy "Allow anon access to daygrid_api_logs"
  on public.daygrid_api_logs for all to anon, authenticated using (true) with check (true);

-- 8. Enable Supabase Realtime replication for live cross-device updates
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.daygrid_trackers;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.daygrid_entries;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.daygrid_bindings;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
`;

export const FIRESTORE_RULES_SNIPPET = `// Cloud Firestore Security Rules (starter template for DayGrid)
// Replace "allow read, write: if true;" with request.auth != null when enabling Firebase Auth.
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /daygrid_trackers/{trackerId} {
      allow read, write: if true;
    }
    match /daygrid_bindings/{bindingId} {
      allow read, write: if true;
    }
    match /daygrid_api_logs/{logId} {
      allow read, write: if true;
    }
  }
}`;

export const REST_API_CONTRACT_SNIPPET = `# Expected Custom REST / Webhook API Endpoints (JSON)
# Configure Base URL + optional Bearer or X-API-Key header in Settings.

GET    /health                  -> 200 { "ok": true }
GET    /state                   -> 200 { "trackers": [...], "bindings": [...] }
PUT    /state                   -> 200 (body: { "trackers": [...], "bindings": [...] })
POST   /trackers                -> 200 (body: Tracker)
DELETE /trackers/:id            -> 204
PUT    /entries                 -> 200 (body: { "trackerId", "dateKey", "value" })
POST   /bindings                -> 200 (body: ActivityBinding)
DELETE /bindings/:id            -> 204
POST   /events                  -> 200 (body: { "trackerId", "bindingId", "dateKey", "amount", "aggregationMode", "sourceName" })
`;

export function getSqlTemplateForProvider(provider: DbProviderId): {
  title: string;
  languageLabel: string;
  code: string;
} {
  if (provider === 'firebase') {
    return {
      title: 'SQL Schema (PostgreSQL) & Firestore Rules',
      languageLabel: 'SQL / Firestore Rules',
      code: `${POSTGRES_SUPABASE_SQL}\n\n-- ------------------------------------------------------------\n-- If using Firebase Firestore, deploy these starter rules:\n-- ------------------------------------------------------------\n/*\n${FIRESTORE_RULES_SNIPPET}\n*/`,
    };
  }

  if (provider === 'rest') {
    return {
      title: 'SQL Schema + Custom REST API Contract',
      languageLabel: 'SQL + API Contract',
      code: `${POSTGRES_SUPABASE_SQL}\n\n-- ------------------------------------------------------------\n-- Custom REST / Webhook Endpoint Contract:\n-- ------------------------------------------------------------\n/*\n${REST_API_CONTRACT_SNIPPET}\n*/`,
    };
  }

  return {
    title: 'PostgreSQL & Supabase Ready-to-Run SQL',
    languageLabel: 'PostgreSQL',
    code: POSTGRES_SUPABASE_SQL,
  };
}
