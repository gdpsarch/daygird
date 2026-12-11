import { DbProviderId } from './types';

export interface SetupGuideStep {
  title: string;
  detail: string;
}

export interface ProviderSetupGuide {
  provider: DbProviderId;
  headline: string;
  summary: string;
  steps: SetupGuideStep[];
}

export const SETUP_GUIDES: Record<DbProviderId, ProviderSetupGuide> = {
  local: {
    provider: 'local',
    headline: 'Local Browser Storage (JSON)',
    summary:
      'Default offline-first mode. All trackers, daily entries, and source bindings are stored locally in browser localStorage with instant JSON backup and restore.',
    steps: [
      {
        title: 'No external account required',
        detail:
          'Everything works out of the box in your browser. Data remains private on this device.',
      },
      {
        title: 'Back up regularly with Export JSON',
        detail:
          'Use Export JSON in the toolbar to download a portable backup of your trackers, entries, and bindings.',
      },
      {
        title: 'Switch to a cloud provider anytime',
        detail:
          'Select Supabase, Firebase, or Custom REST API above and use "Push Local Data to Remote" after connecting.',
      },
    ],
  },
  supabase: {
    provider: 'supabase',
    headline: 'Supabase (PostgreSQL + Realtime)',
    summary:
      'Connect directly from the browser using your Supabase Project URL and anon/public key, with optional live PostgreSQL Realtime sync.',
    steps: [
      {
        title: '1. Copy your Project URL and anon/public key',
        detail:
          'In your Supabase Dashboard, go to Project Settings → API. Copy the Project URL (https://<ref>.supabase.co) and the anon public key.',
      },
      {
        title: '2. Run the DayGrid SQL script',
        detail:
          'Open SQL Editor in Supabase, paste the SQL script from the "SQL Schema" section below, and click Run to create tables, indexes, and RLS policies.',
      },
      {
        title: '3. Enable Realtime replication',
        detail:
          'The SQL script adds daygrid_trackers, daygrid_entries, and daygrid_bindings to the supabase_realtime publication. Toggle Realtime ON in Settings to sync across tabs/devices.',
      },
      {
        title: '4. Harden RLS before public launch',
        detail:
          'Starter policies allow anon access for quick testing. Before production use, attach Supabase Auth and scope policies with auth.uid().',
      },
    ],
  },
  firebase: {
    provider: 'firebase',
    headline: 'Firebase (Cloud Firestore or Realtime Database)',
    summary:
      'Connect using your Firebase Web App config (`apiKey`, `projectId`, and `databaseURL` for RTDB) with live `onSnapshot` / `onValue` listeners.',
    steps: [
      {
        title: '1. Get your Web App credentials',
        detail:
          'In Firebase Console → Project Settings → Your apps, create or select a Web app and copy apiKey, projectId, authDomain, and databaseURL (if using Realtime Database).',
      },
      {
        title: '2. Enable Firestore or Realtime Database',
        detail:
          'Create your database in Firebase Console, choose the matching engine in Settings, and set your security rules (use test mode or authenticated user rules).',
      },
      {
        title: '3. Toggle Realtime Listener',
        detail:
          'With Realtime enabled, DayGrid attaches live Firestore onSnapshot or RTDB onValue listeners so updates appear immediately without refreshing.',
      },
    ],
  },
  rest: {
    provider: 'rest',
    headline: 'Custom REST / Webhook API',
    summary:
      'Connect DayGrid to your own Express, FastAPI, Cloudflare Worker, or SQL proxy endpoint using standard JSON routes and optional Bearer/API key auth.',
    steps: [
      {
        title: '1. Implement the JSON endpoint contract',
        detail:
          'Expose GET /state, PUT /state, POST /trackers, DELETE /trackers/:id, PUT /entries, POST /bindings, DELETE /bindings/:id, and POST /events (see SQL & Contract below).',
      },
      {
        title: '2. Enable CORS for your DayGrid origin',
        detail:
          'Allow GET, POST, PUT, DELETE and Authorization / X-API-Key headers from your GitHub Pages or local origin.',
      },
      {
        title: '3. Configure authentication & polling',
        detail:
          'Paste your API Base URL and optional Bearer or X-API-Key token (tokens are masked in the UI and stored only in localStorage). Optionally enable periodic polling.',
      },
    ],
  },
};
