create table if not exists public.statesync_snapshots (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  based_on_snapshot_id uuid,
  created_at timestamptz not null default now(),
  constraint statesync_snapshots_state_identity_check
    check (
      state ?& array['schemaVersion', 'workspaceId', 'deviceId']
      and state ->> 'schemaVersion' = '1'
      and state ->> 'workspaceId' = workspace_id::text
      and state ->> 'deviceId' = device_id
    ),
  constraint statesync_snapshots_id_workspace_user_key
    unique (id, workspace_id, user_id),
  constraint statesync_snapshots_based_on_same_owner_fkey
    foreign key (based_on_snapshot_id, workspace_id, user_id)
    references public.statesync_snapshots(id, workspace_id, user_id)
    on delete cascade
);

create index if not exists statesync_snapshots_workspace_user_created_index
  on public.statesync_snapshots (workspace_id, user_id, created_at desc);

create index if not exists statesync_snapshots_based_on_snapshot_index
  on public.statesync_snapshots (based_on_snapshot_id);

alter table public.statesync_snapshots enable row level security;

revoke all on public.statesync_snapshots from public, anon, authenticated;
grant select, insert on public.statesync_snapshots to authenticated;

drop policy if exists statesync_snapshots_select
  on public.statesync_snapshots;
create policy statesync_snapshots_select
  on public.statesync_snapshots
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and public.is_workspace_member(workspace_id)
  );

drop policy if exists statesync_snapshots_insert
  on public.statesync_snapshots;
create policy statesync_snapshots_insert
  on public.statesync_snapshots
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_workspace_member(workspace_id)
  );
