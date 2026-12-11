import { DbProviderId } from './types';

export function buildAiPromptForProvider(provider: DbProviderId): string {
  const providerLabel =
    provider === 'supabase'
      ? 'Supabase (PostgreSQL + Realtime + Edge Functions)'
      : provider === 'firebase'
        ? 'Firebase (Firestore / Realtime Database + Cloud Functions)'
        : provider === 'rest'
          ? 'Custom REST / Webhook API + PostgreSQL'
          : 'Local / External SQL Backend';

  return `I am using DayGrid, a GitHub-style Monday-first activity heatmap tracker, and I want to integrate it with ${providerLabel}.

### Existing DayGrid Data Model
1. Tracker:
   - id (text), title (text), unit (text), color ('green' | 'cyan' | 'purple' | 'orange' | 'rose')
   - entries: Record<'YYYY-MM-DD', number>
   - thresholds?: [number, number, number, number] (optional 4-level intensity breakpoints)
2. ActivityBinding:
   - id (text), trackerId (text), sourceName (text), sourceType ('api_requests' | 'webhook_events' | 'git_commits' | 'custom_source')
   - unitLabel (text), aggregationMode ('increment_event' | 'daily_sum' | 'daily_max'), enabled (boolean)
   - colorThresholds?: [number, number, number, number]
3. Tables (when using SQL):
   - daygrid_trackers (id, title, unit, color, thresholds, created_at, updated_at)
   - daygrid_entries (id, tracker_id, entry_date DATE, value NUMERIC, unique(tracker_id, entry_date))
   - daygrid_bindings (id, tracker_id, source_name, source_type, unit_label, aggregation_mode, enabled, color_thresholds, last_event_at, created_at)
   - daygrid_api_logs (id, tracker_id, binding_id, event_date DATE, amount NUMERIC, endpoint, method, status_code, metadata JSONB, created_at)

### My Backend & Integration Requirements
- [Describe your existing auth / user table or API gateway here, e.g. Express middleware, Cloudflare Worker, Next.js route, or Supabase Edge Function]
- [Describe the event source you want to bind, e.g. count every HTTP 2xx request per day, sum tokens used, or track peak latency]

### Please Generate
1. Production-ready SQL migrations, indexes, and strict Row Level Security (RLS) or authentication policies scoped to my user model.
2. An event ingestion endpoint or database trigger/function that aggregates incoming API requests into daily YYYY-MM-DD entries using '+1 per event', 'daily_sum', or 'daily_max'.
3. A minimal example script (TypeScript / curl) demonstrating how to log an API request into DayGrid without exposing secret keys on the client.`;
}
