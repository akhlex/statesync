begin;

create extension if not exists pgtap;

select plan(26);

select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'workspaces', 'workspaces table exists');
select has_table('public', 'workspace_members', 'workspace_members table exists');
select has_table('public', 'projects', 'projects table exists');
select has_table('public', 'pages', 'pages table exists');
select has_table('public', 'tasks', 'tasks table exists');

select has_index('public', 'workspace_members', 'workspace_members_workspace_id_index', 'workspace membership workspace index exists');
select has_index('public', 'tasks', 'tasks_assignee_id_index', 'task assignee index exists');

select rls_enabled('public', 'profiles', 'profiles RLS is enabled');
select rls_enabled('public', 'workspaces', 'workspaces RLS is enabled');
select rls_enabled('public', 'workspace_members', 'workspace_members RLS is enabled');
select rls_enabled('public', 'projects', 'projects RLS is enabled');
select rls_enabled('public', 'pages', 'pages RLS is enabled');
select rls_enabled('public', 'tasks', 'tasks RLS is enabled');

select has_trigger('public', 'profiles', 'profiles_set_updated_at', 'profiles updated-at trigger exists');
select has_trigger('auth', 'users', 'on_auth_user_created', 'auth profile trigger exists');
select has_trigger('public', 'workspaces', 'workspaces_create_owner_membership', 'owner membership trigger exists');

insert into auth.users (id, email)
values
  ('11111111-1111-4111-8111-111111111111', 'foundation-owner@example.test'),
  ('12121212-1212-4212-8212-121212121212', 'foundation-member@example.test');

insert into public.workspaces (id, owner_id, name)
values (
  '13131313-1313-4313-8313-131313131313',
  '11111111-1111-4111-8111-111111111111',
  'Foundation Workspace'
);

select is(
  (
    select count(*)::integer
    from public.workspace_members
    where workspace_id = '13131313-1313-4313-8313-131313131313'
      and user_id = '11111111-1111-4111-8111-111111111111'
      and role = 'owner'
  ),
  1,
  'creating a workspace creates exactly one owner membership'
);

select is(
  (
    select count(*)::integer
    from public.profiles
    where id = '11111111-1111-4111-8111-111111111111'
  ),
  1,
  'profile trigger creates exactly one profile'
);

select throws_ok(
  $$
    insert into public.workspace_members (workspace_id, user_id, role)
    values (
      '13131313-1313-4313-8313-131313131313',
      '11111111-1111-4111-8111-111111111111',
      'member'
    )
  $$,
  '23505',
  null,
  'duplicate workspace membership is rejected'
);

select throws_ok(
  $$
    insert into public.workspace_members (workspace_id, user_id, role)
    values (
      '13131313-1313-4313-8313-131313131313',
      '12121212-1212-4212-8212-121212121212',
      'invalid-role'
    )
  $$,
  '23514',
  null,
  'invalid workspace member role is rejected'
);

select throws_ok(
  $$
    insert into public.projects (workspace_id, name, status)
    values (
      '13131313-1313-4313-8313-131313131313',
      'Invalid Status',
      'invalid-status'
    )
  $$,
  '23514',
  null,
  'invalid project status is rejected'
);

select throws_ok(
  $$
    insert into public.tasks (workspace_id, title, status)
    values (
      '13131313-1313-4313-8313-131313131313',
      'Invalid Status',
      'invalid-status'
    )
  $$,
  '23514',
  null,
  'invalid task status is rejected'
);

select throws_ok(
  $$
    insert into public.tasks (workspace_id, title, priority)
    values (
      '13131313-1313-4313-8313-131313131313',
      'Invalid Priority',
      'invalid-priority'
    )
  $$,
  '23514',
  null,
  'invalid task priority is rejected'
);

select throws_ok(
  $$
    insert into public.pages (workspace_id, title, position)
    values (
      '13131313-1313-4313-8313-131313131313',
      'Invalid Position',
      -1
    )
  $$,
  '23514',
  null,
  'negative page position is rejected'
);

select throws_ok(
  $$
    insert into public.workspace_members (workspace_id, user_id, role)
    values (
      '14141414-1414-4414-8414-141414141414',
      '12121212-1212-4212-8212-121212121212',
      'member'
    )
  $$,
  '23503',
  null,
  'orphan workspace membership foreign key is rejected'
);

select * from finish();
rollback;
