# StateSync

StateSync is a cross-device, offline-first productivity workspace. The current MVP
includes Supabase email authentication and a workspace UI for projects, nested pages,
document editing, and tasks. StateSync captures working context in IndexedDB, queues
offline snapshots, and syncs append-only snapshots through Supabase with polling and
basic conflict choices. It does not implement CRDTs or operation-level merging.

## Development

```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
```

Open `http://localhost:3000`.

## Supabase setup for the MVP

Configure `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. Set the Supabase Auth
site URL to the application origin and allow `/auth/callback` as a redirect URL.

Apply the database migrations in order before using workspace features:

1. `supabase/migrations/202612070001_foundation.sql`
2. `supabase/migrations/202612070002_security_hardening.sql`
3. `supabase/migrations/202612080001_page_content.sql`
4. `supabase/migrations/202612080002_statesync_snapshots.sql`

The page-content migration adds the `pages.content` column used by the document
editor. The final migration adds append-only remote snapshots and member-scoped RLS.
These migrations have not been applied to the hosted database as part of this work.

## Supabase local development

Docker Desktop or Docker Engine must be installed and running.

```bash
npm install
npx supabase start
npm run supabase:reset
npm run supabase:test
npm run supabase:types
```

Copy `.env.local.example` to `.env.local` and use the local API URL and publishable key printed by `npx supabase start`. Never add a service-role or secret key to `NEXT_PUBLIC_*` variables or commit `.env.local`.
