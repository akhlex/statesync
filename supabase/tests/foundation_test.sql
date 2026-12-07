begin;

create extension if not exists pgtap;

select plan(19);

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

select lives_ok(
  $$
    insert into auth.users (id, email)
    values (
      '11111111-1111-4111-8111-111111111111',
      'owner@example.test'
    )
  $$,
  'auth user can be created'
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

select * from finish();
rollback;
