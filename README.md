# StateSync

StateSync is a cross-device, offline-first productivity workspace. This repository is
currently in Phase 1: Application Foundation.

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
