create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint profiles_identity_match check (id = user_id)
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint workspaces_name_not_blank check (char_length(btrim(name)) between 1 and 200)
);

create unique index workspaces_owner_name_uindex
  on public.workspaces (owner_id, lower(name));

create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint workspace_members_role_check check (role in ('owner', 'admin', 'member')),
  constraint workspace_members_unique unique (workspace_id, user_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text,
  status text not null default 'planned',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint projects_name_not_blank check (char_length(btrim(name)) between 1 and 200),
  constraint projects_status_check
    check (status in ('planned', 'active', 'completed', 'archived'))
);

create unique index projects_workspace_name_uindex
  on public.projects (workspace_id, lower(name));

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  parent_page_id uuid references public.pages(id) on delete cascade,
  title text not null,
  position integer not null default 0,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint pages_title_not_blank check (char_length(btrim(title)) between 1 and 300),
  constraint pages_position_nonnegative check (position >= 0)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  description text,
  status text not null default 'todo',
  priority text not null default 'medium',
  assignee_id uuid references public.profiles(id) on delete set null,
  due_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint tasks_title_not_blank check (char_length(btrim(title)) between 1 and 300),
  constraint tasks_status_check
    check (status in ('todo', 'in_progress', 'blocked', 'done')),
  constraint tasks_priority_check
    check (priority in ('low', 'medium', 'high'))
);

create index workspace_members_workspace_id_index
  on public.workspace_members (workspace_id);
create index workspace_members_user_id_index
  on public.workspace_members (user_id);
create index projects_workspace_id_index
  on public.projects (workspace_id);
create index projects_status_index
  on public.projects (status);
create index pages_workspace_id_index
  on public.pages (workspace_id);
create index pages_project_id_index
  on public.pages (project_id);
create index pages_parent_page_id_index
  on public.pages (parent_page_id);
create index pages_workspace_position_index
  on public.pages (
    workspace_id,
    coalesce(parent_page_id, '00000000-0000-0000-0000-000000000000'::uuid),
    position
  );
create index tasks_workspace_id_index
  on public.tasks (workspace_id);
create index tasks_project_id_index
  on public.tasks (project_id);
create index tasks_assignee_id_index
  on public.tasks (assignee_id);
create index tasks_status_index
  on public.tasks (status);
create index tasks_priority_index
  on public.tasks (priority);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger workspaces_set_updated_at
before update on public.workspaces
for each row execute function public.set_updated_at();

create trigger workspace_members_set_updated_at
before update on public.workspace_members
for each row execute function public.set_updated_at();

create trigger projects_set_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

create trigger pages_set_updated_at
before update on public.pages
for each row execute function public.set_updated_at();

create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, user_id, display_name, avatar_url)
  values (
    new.id,
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public;
grant execute on function public.handle_new_auth_user() to service_role;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function public.create_workspace_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (workspace_id, user_id) do update set role = 'owner';
  return new;
end;
$$;

revoke all on function public.create_workspace_owner_membership() from public;

create trigger workspaces_create_owner_membership
after insert on public.workspaces
for each row execute function public.create_workspace_owner_membership();

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_workspace_id is not null
    and auth.uid() is not null
    and (
      exists (
        select 1 from public.workspaces w
        where w.id = p_workspace_id and w.owner_id = auth.uid()
      )
      or exists (
        select 1 from public.workspace_members wm
        where wm.workspace_id = p_workspace_id and wm.user_id = auth.uid()
      )
    );
$$;

create or replace function public.is_workspace_admin(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_workspace_id is not null
    and auth.uid() is not null
    and (
      exists (
        select 1 from public.workspaces w
        where w.id = p_workspace_id and w.owner_id = auth.uid()
      )
      or exists (
        select 1 from public.workspace_members wm
        where wm.workspace_id = p_workspace_id
          and wm.user_id = auth.uid()
          and wm.role in ('owner', 'admin')
      )
    );
$$;

create or replace function public.is_workspace_owner(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_workspace_id is not null
    and auth.uid() is not null
    and exists (
      select 1 from public.workspaces w
      where w.id = p_workspace_id and w.owner_id = auth.uid()
    );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.is_workspace_admin(uuid) from public;
revoke all on function public.is_workspace_owner(uuid) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.is_workspace_admin(uuid) to authenticated;
grant execute on function public.is_workspace_owner(uuid) to authenticated;

create or replace function public.validate_page_hierarchy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is not null and not exists (
    select 1 from public.projects p
    where p.id = new.project_id
      and p.workspace_id = new.workspace_id
  ) then
    raise exception 'project must belong to the same workspace';
  end if;

  if new.parent_page_id is not null then
    if new.parent_page_id = new.id then
      raise exception 'a page cannot be its own parent';
    end if;
    if not exists (
      select 1 from public.pages p
      where p.id = new.parent_page_id
        and p.workspace_id = new.workspace_id
    ) then
      raise exception 'parent page must belong to the same workspace';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.validate_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is not null and not exists (
    select 1 from public.projects p
    where p.id = new.project_id
      and p.workspace_id = new.workspace_id
  ) then
    raise exception 'project must belong to the same workspace';
  end if;

  if new.assignee_id is not null and not exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = new.workspace_id
      and wm.user_id = new.assignee_id
  ) then
    raise exception 'assignee must be a member of the workspace';
  end if;
  return new;
end;
$$;

revoke all on function public.validate_page_hierarchy() from public;
revoke all on function public.validate_task() from public;

create trigger pages_validate_hierarchy
before insert or update on public.pages
for each row execute function public.validate_page_hierarchy();

create trigger tasks_validate_assignment
before insert or update on public.tasks
for each row execute function public.validate_task();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.projects enable row level security;
alter table public.pages enable row level security;
alter table public.tasks enable row level security;

create policy profiles_select on public.profiles
for select to authenticated
using (
  id = auth.uid()
  or exists (
    select 1
    from public.workspace_members visible_member
    join public.workspace_members current_member
      on current_member.workspace_id = visible_member.workspace_id
    where visible_member.user_id = profiles.id
      and current_member.user_id = auth.uid()
  )
);

create policy profiles_update on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy workspaces_select on public.workspaces
for select to authenticated
using (public.is_workspace_member(id));

create policy workspaces_insert on public.workspaces
for insert to authenticated
with check (owner_id = auth.uid());

create policy workspaces_update on public.workspaces
for update to authenticated
using (public.is_workspace_admin(id))
with check (public.is_workspace_admin(id));

create policy workspaces_delete on public.workspaces
for delete to authenticated
using (public.is_workspace_owner(id));

create policy workspace_members_select on public.workspace_members
for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy workspace_members_insert on public.workspace_members
for insert to authenticated
with check (
  (
    public.is_workspace_owner(workspace_id)
    and role = 'owner'
  )
  or (
    public.is_workspace_admin(workspace_id)
    and role in ('admin', 'member')
  )
);

create policy workspace_members_update on public.workspace_members
for update to authenticated
using (
  public.is_workspace_admin(workspace_id)
  and (role <> 'owner' or public.is_workspace_owner(workspace_id))
)
with check (
  public.is_workspace_admin(workspace_id)
  and (
    role in ('admin', 'member')
    or (
      role = 'owner'
      and public.is_workspace_owner(workspace_id)
    )
  )
);

create policy workspace_members_delete on public.workspace_members
for delete to authenticated
using (
  public.is_workspace_admin(workspace_id)
  and role in ('admin', 'member')
);

create policy projects_select on public.projects
for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy projects_insert on public.projects
for insert to authenticated
with check (public.is_workspace_member(workspace_id));

create policy projects_update on public.projects
for update to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

create policy projects_delete on public.projects
for delete to authenticated
using (public.is_workspace_admin(workspace_id));

create policy pages_select on public.pages
for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy pages_insert on public.pages
for insert to authenticated
with check (public.is_workspace_member(workspace_id));

create policy pages_update on public.pages
for update to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

create policy pages_delete on public.pages
for delete to authenticated
using (public.is_workspace_admin(workspace_id));

create policy tasks_select on public.tasks
for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy tasks_insert on public.tasks
for insert to authenticated
with check (public.is_workspace_member(workspace_id));

create policy tasks_update on public.tasks
for update to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

create policy tasks_delete on public.tasks
for delete to authenticated
using (public.is_workspace_admin(workspace_id));
