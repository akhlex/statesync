alter table public.profiles
  drop constraint if exists profiles_identity_match;

alter table public.profiles
  drop column if exists user_id;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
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

drop policy if exists workspace_members_insert on public.workspace_members;
drop policy if exists workspace_members_update on public.workspace_members;
drop policy if exists workspace_members_delete on public.workspace_members;

create policy workspace_members_insert on public.workspace_members
for insert to authenticated
with check (
  role <> 'owner'
  and (
    (
      public.is_workspace_owner(workspace_id)
      and role in ('admin', 'member')
    )
    or (
      public.is_workspace_admin(workspace_id)
      and role = 'member'
    )
  )
);

create policy workspace_members_update on public.workspace_members
for update to authenticated
using (
  role <> 'owner'
  and (
    public.is_workspace_owner(workspace_id)
    or (
      public.is_workspace_admin(workspace_id)
      and role = 'member'
    )
  )
)
with check (
  role <> 'owner'
  and (
    (
      public.is_workspace_owner(workspace_id)
      and role in ('admin', 'member')
    )
    or (
      public.is_workspace_admin(workspace_id)
      and role = 'member'
    )
  )
);

create policy workspace_members_delete on public.workspace_members
for delete to authenticated
using (
  role <> 'owner'
  and (
    public.is_workspace_owner(workspace_id)
    or (
      public.is_workspace_admin(workspace_id)
      and role = 'member'
    )
  )
);

create or replace function public.transfer_workspace_owner(
  p_workspace_id uuid,
  p_new_owner_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_owner_id uuid;
  v_new_owner_role text;
begin
  if p_workspace_id is null or p_new_owner_id is null then
    raise exception 'workspace and new owner IDs are required';
  end if;

  select w.owner_id
  into v_current_owner_id
  from public.workspaces w
  where w.id = p_workspace_id
  for update;

  if v_current_owner_id is null then
    raise exception 'workspace does not exist';
  end if;

  if v_current_owner_id <> auth.uid() then
    raise exception 'only the current workspace owner can transfer ownership';
  end if;

  if p_new_owner_id = v_current_owner_id then
    insert into public.workspace_members (workspace_id, user_id, role)
    values (p_workspace_id, v_current_owner_id, 'owner')
    on conflict (workspace_id, user_id)
    do update set role = 'owner';
    return;
  end if;

  select wm.role
  into v_new_owner_role
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = p_new_owner_id
  for update;

  if v_new_owner_role is null then
    raise exception 'new owner must be an existing workspace member';
  end if;

  if v_new_owner_role not in ('admin', 'member') then
    raise exception 'new owner must be an admin or regular member';
  end if;

  perform 1
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = v_current_owner_id
    and wm.role = 'owner'
  for update;

  update public.workspaces
  set owner_id = p_new_owner_id
  where id = p_workspace_id;

  update public.workspace_members
  set role = 'member'
  where workspace_id = p_workspace_id
    and user_id = v_current_owner_id
    and role = 'owner';

  insert into public.workspace_members (workspace_id, user_id, role)
  values (p_workspace_id, p_new_owner_id, 'owner')
  on conflict (workspace_id, user_id)
  do update set role = 'owner';
end;
$$;

revoke all on function public.transfer_workspace_owner(uuid, uuid) from public;
grant execute on function public.transfer_workspace_owner(uuid, uuid) to authenticated;

create or replace function public.validate_page_hierarchy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1
  from public.workspaces w
  where w.id = new.workspace_id
  for update;

  if new.project_id is not null and not exists (
    select 1
    from public.projects p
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
      select 1
      from public.pages parent
      where parent.id = new.parent_page_id
        and parent.workspace_id = new.workspace_id
    ) then
      raise exception 'parent page must belong to the same workspace';
    end if;

    if exists (
      with recursive ancestors(page_id) as (
        select new.parent_page_id
        union
        select parent.parent_page_id
        from public.pages parent
        join ancestors ancestor
          on parent.id = ancestor.page_id
        where parent.parent_page_id is not null
      )
      select 1
      from ancestors
      where page_id = new.id
    ) then
      raise exception 'page hierarchy cannot contain a cycle';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.validate_page_hierarchy() from public;

create or replace function public.validate_project_move()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    if exists (
      select 1
      from public.pages page
      where page.project_id = new.id
    ) or exists (
      select 1
      from public.tasks task
      where task.project_id = new.id
    ) then
      raise exception 'project cannot move workspaces while pages or tasks reference it';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.validate_project_move() from public;

drop trigger if exists projects_validate_workspace_move
  on public.projects;

create trigger projects_validate_workspace_move
before update of workspace_id on public.projects
for each row execute function public.validate_project_move();

create or replace function public.validate_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1
  from public.workspaces w
  where w.id = new.workspace_id
  for update;

  if new.project_id is not null and not exists (
    select 1
    from public.projects p
    where p.id = new.project_id
      and p.workspace_id = new.workspace_id
  ) then
    raise exception 'project must belong to the same workspace';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_task() from public;

alter table public.workspaces
  drop constraint if exists workspaces_owner_id_fkey;

alter table public.workspaces
  add constraint workspaces_owner_id_fkey
  foreign key (owner_id)
  references auth.users(id)
  on delete restrict;

alter table public.projects
  add constraint projects_id_workspace_unique
  unique (id, workspace_id);

alter table public.pages
  add constraint pages_id_workspace_unique
  unique (id, workspace_id);

alter table public.pages
  drop constraint if exists pages_project_id_fkey;

alter table public.pages
  drop constraint if exists pages_parent_page_id_fkey;

alter table public.tasks
  drop constraint if exists tasks_project_id_fkey;

alter table public.pages
  add constraint pages_project_workspace_fkey
  foreign key (project_id, workspace_id)
  references public.projects(id, workspace_id)
  on delete no action;

alter table public.pages
  add constraint pages_parent_workspace_fkey
  foreign key (parent_page_id, workspace_id)
  references public.pages(id, workspace_id)
  on delete cascade;

alter table public.tasks
  add constraint tasks_project_workspace_fkey
  foreign key (project_id, workspace_id)
  references public.projects(id, workspace_id)
  on delete no action;

create or replace function public.unset_project_references_on_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pages
  set project_id = null
  where project_id = old.id;

  update public.tasks
  set project_id = null
  where project_id = old.id;

  return old;
end;
$$;

revoke all on function public.unset_project_references_on_delete() from public;

drop trigger if exists projects_unset_references
  on public.projects;

create trigger projects_unset_references
before delete on public.projects
for each row execute function public.unset_project_references_on_delete();

create unique index if not exists workspace_members_one_owner_per_workspace
  on public.workspace_members(workspace_id)
  where role = 'owner';

create or replace function public.validate_workspace_owner_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
  v_owner_count integer;
  v_owner_matches boolean;
begin
  if TG_TABLE_NAME = 'workspaces' then
    if TG_OP = 'DELETE' then
      v_workspace_id := old.id;
    else
      v_workspace_id := new.id;
    end if;
  else
    if TG_OP = 'DELETE' then
      v_workspace_id := old.workspace_id;
    else
      v_workspace_id := new.workspace_id;
    end if;
  end if;

  if not exists (
    select 1
    from public.workspaces w
    where w.id = v_workspace_id
  ) then
    return null;
  end if;

  select
    count(wm.id),
    coalesce(bool_or(wm.user_id = w.owner_id), false)
  into v_owner_count, v_owner_matches
  from public.workspaces w
  left join public.workspace_members wm
    on wm.workspace_id = w.id
    and wm.role = 'owner'
  where w.id = v_workspace_id
  group by w.owner_id;

  if v_owner_count <> 1 or not v_owner_matches then
    raise exception 'workspace owner_id must match exactly one owner membership';
  end if;
  return null;
end;
$$;

revoke all on function public.validate_workspace_owner_consistency() from public;

drop trigger if exists workspaces_validate_owner_consistency
  on public.workspaces;

create constraint trigger workspaces_validate_owner_consistency
after insert or update or delete on public.workspaces
deferrable initially deferred
for each row execute function public.validate_workspace_owner_consistency();

drop trigger if exists workspace_members_validate_owner_consistency
  on public.workspace_members;

create constraint trigger workspace_members_validate_owner_consistency
after insert or update or delete on public.workspace_members
deferrable initially deferred
for each row execute function public.validate_workspace_owner_consistency();

create or replace function public.prevent_workspace_membership_identity_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'workspace_membership workspace_id cannot be changed';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'workspace_membership user_id cannot be changed';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_workspace_membership_identity_change() from public;

drop trigger if exists workspace_members_prevent_identity_change
  on public.workspace_members;

create trigger workspace_members_prevent_identity_change
before update of workspace_id, user_id on public.workspace_members
for each row execute function public.prevent_workspace_membership_identity_change();

revoke update on table public.workspaces from public;
revoke update on table public.workspaces from anon;
revoke update on table public.workspaces from authenticated;
revoke update(owner_id) on table public.workspaces from anon;
revoke update(owner_id) on table public.workspaces from authenticated;
grant update(name, description) on table public.workspaces to authenticated;
grant update on table public.workspaces to service_role;

create or replace function public.prevent_page_workspace_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'pages cannot move directly between workspaces';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_page_workspace_change() from public;

drop trigger if exists pages_prevent_workspace_change
  on public.pages;

create trigger pages_prevent_workspace_change
before update of workspace_id on public.pages
for each row execute function public.prevent_page_workspace_change();

create or replace function public.prevent_task_workspace_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'tasks cannot move directly between workspaces';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_task_workspace_change() from public;

drop trigger if exists tasks_prevent_workspace_change
  on public.tasks;

create trigger tasks_prevent_workspace_change
before update of workspace_id on public.tasks
for each row execute function public.prevent_task_workspace_change();

alter table public.tasks
  drop constraint if exists tasks_assignee_workspace_fkey;

alter table public.tasks
  add constraint tasks_assignee_workspace_fkey
  foreign key (workspace_id, assignee_id)
  references public.workspace_members(workspace_id, user_id)
  on delete restrict;
