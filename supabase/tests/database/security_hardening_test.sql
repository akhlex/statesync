begin;

create extension if not exists pgtap;

select plan(29);

insert into auth.users (id, email)
values
  ('50505050-5050-4050-8050-505050505050', 'security-owner@example.test'),
  ('51515151-5151-4151-8151-515151515151', 'security-admin@example.test'),
  ('52525252-5252-4252-8252-525252525252', 'security-member@example.test'),
  ('58585858-5858-4858-8858-585858585858', 'security-outsider@example.test');

insert into public.workspaces (id, owner_id, name)
values (
  '53535353-5353-4353-8353-535353535353',
  '50505050-5050-4050-8050-505050505050',
  'Security Workspace'
);

insert into public.workspace_members (workspace_id, user_id, role)
values
  (
    '53535353-5353-4353-8353-535353535353',
    '51515151-5151-4151-8151-515151515151',
    'admin'
  ),
  (
    '53535353-5353-4353-8353-535353535353',
    '52525252-5252-4252-8252-525252525252',
    'member'
  );

insert into public.projects (id, workspace_id, name)
values (
  '54545454-5454-4454-8454-545454545454',
  '53535353-5353-4353-8353-535353535353',
  'Security Project'
);

insert into public.pages (
  id,
  workspace_id,
  project_id,
  title
)
values (
  '55555555-5555-4555-8555-555555555555',
  '53535353-5353-4353-8353-535353535353',
  '54545454-5454-4454-8454-545454545454',
  'Security Page'
);

insert into public.tasks (
  id,
  workspace_id,
  project_id,
  title,
  assignee_id
)
values (
  '56565656-5656-4656-8656-565656565656',
  '53535353-5353-4353-8353-535353535353',
  '54545454-5454-4454-8454-545454545454',
  'Security Task',
  '52525252-5252-4252-8252-525252525252'
);

savepoint project_delete_with_references;

set local role authenticated;
set local "request.jwt.claim.sub" = '50505050-5050-4050-8050-505050505050';

delete from public.projects
where id = '54545454-5454-4454-8454-545454545454';

select is(
  (
    select count(*)::integer
    from public.pages
    where id = '55555555-5555-4555-8555-555555555555'
  ),
  1,
  'project deletion preserves its referencing page'
);

select is(
  (
    select count(*)::integer
    from public.tasks
    where id = '56565656-5656-4656-8656-565656565656'
  ),
  1,
  'project deletion preserves its referencing task'
);

select is(
  (
    select count(*)::integer
    from public.pages
    where id = '55555555-5555-4555-8555-555555555555'
      and project_id is null
  ),
  1,
  'project deletion sets the page project_id to NULL'
);

select is(
  (
    select count(*)::integer
    from public.tasks
    where id = '56565656-5656-4656-8656-565656565656'
      and project_id is null
  ),
  1,
  'project deletion sets the task project_id to NULL'
);

select is(
  (
    select count(*)::integer
    from public.pages
    where id = '55555555-5555-4555-8555-555555555555'
      and workspace_id = '53535353-5353-4353-8353-535353535353'
  ),
  1,
  'project deletion preserves the page workspace_id'
);

select is(
  (
    select count(*)::integer
    from public.tasks
    where id = '56565656-5656-4656-8656-565656565656'
      and workspace_id = '53535353-5353-4353-8353-535353535353'
  ),
  1,
  'project deletion preserves the task workspace_id'
);

rollback to savepoint project_delete_with_references;
release savepoint project_delete_with_references;

set local role postgres;

savepoint member_removal_rejection;

select throws_ok(
  $$
    delete from public.workspace_members
    where workspace_id = '53535353-5353-4353-8353-535353535353'
      and user_id = '52525252-5252-4252-8252-525252525252'
  $$,
  '23503',
  null,
  'workspace member removal is rejected while a task references the member'
);

select is(
  (
    select count(*)::integer
    from public.workspace_members
    where workspace_id = '53535353-5353-4353-8353-535353535353'
      and user_id = '52525252-5252-4252-8252-525252525252'
  ),
  1,
  'assigned workspace member removal preserves the membership'
);

select is(
  (
    select count(*)::integer
    from public.tasks
    where id = '56565656-5656-4656-8656-565656565656'
  ),
  1,
  'workspace member removal preserves the assigned task'
);

select is(
  (
    select count(*)::integer
    from public.tasks
    where id = '56565656-5656-4656-8656-565656565656'
      and assignee_id = '52525252-5252-4252-8252-525252525252'
  ),
  1,
  'assigned workspace member removal preserves the task assignee'
);

rollback to savepoint member_removal_rejection;
release savepoint member_removal_rejection;

set local role authenticated;
set local "request.jwt.claim.sub" = '50505050-5050-4050-8050-505050505050';

savepoint outsider_task_assignee;

select throws_ok(
  $$
    insert into public.tasks (
      workspace_id,
      title,
      assignee_id
    )
    values (
      '53535353-5353-4353-8353-535353535353',
      'Outsider assignment',
      '58585858-5858-4858-8858-585858585858'
    )
  $$,
  '23503',
  null,
  'task assignment rejects a user outside the workspace'
);

rollback to savepoint outsider_task_assignee;
release savepoint outsider_task_assignee;

savepoint ownership_transfer_owner;
set local "request.jwt.claim.sub" = '50505050-5050-4050-8050-505050505050';

select lives_ok(
  $$
    select public.transfer_workspace_owner(
      '53535353-5353-4353-8353-535353535353',
      '52525252-5252-4252-8252-525252525252'
    )
  $$,
  'current owner can transfer ownership to an existing member'
);

select lives_ok(
  $$ set constraints all immediate $$,
  'deferred owner consistency constraints accept the final ownership state'
);

select is(
  (
    select role
    from public.workspace_members
    where workspace_id = '53535353-5353-4353-8353-535353535353'
      and user_id = '50505050-5050-4050-8050-505050505050'
  ),
  'member',
  'ownership transfer demotes the old owner'
);

select is(
  (
    select role
    from public.workspace_members
    where workspace_id = '53535353-5353-4353-8353-535353535353'
      and user_id = '52525252-5252-4252-8252-525252525252'
  ),
  'owner',
  'ownership transfer promotes the new owner'
);

select is(
  (
    select owner_id
    from public.workspaces
    where id = '53535353-5353-4353-8353-535353535353'
  ),
  '52525252-5252-4252-8252-525252525252',
  'workspace owner_id matches the new owner'
);

select is(
  (
    select count(*)::integer
    from public.workspace_members
    where workspace_id = '53535353-5353-4353-8353-535353535353'
      and role = 'owner'
  ),
  1,
  'ownership transfer leaves exactly one owner membership'
);

rollback to savepoint ownership_transfer_owner;
release savepoint ownership_transfer_owner;

savepoint administrator_transfer_attempt;
set local "request.jwt.claim.sub" = '51515151-5151-4151-8151-515151515151';

select throws_ok(
  $$
    select public.transfer_workspace_owner(
      '53535353-5353-4353-8353-535353535353',
      '52525252-5252-4252-8252-525252525252'
    )
  $$,
  'P0001',
  null,
  'administrator cannot transfer workspace ownership'
);

rollback to savepoint administrator_transfer_attempt;
release savepoint administrator_transfer_attempt;

set local role postgres;

savepoint owner_membership_delete_attempt;

delete from public.workspace_members
where workspace_id = '53535353-5353-4353-8353-535353535353'
  and user_id = '50505050-5050-4050-8050-505050505050';

select throws_ok(
  $$ set constraints all immediate $$,
  'P0001',
  null,
  'owner membership deletion is rejected while the workspace survives'
);

rollback to savepoint owner_membership_delete_attempt;
release savepoint owner_membership_delete_attempt;

savepoint inconsistent_owner_id_change;

update public.workspaces
set owner_id = '51515151-5151-4151-8151-515151515151'
where id = '53535353-5353-4353-8353-535353535353';

select throws_ok(
  $$ set constraints all immediate $$,
  'P0001',
  null,
  'direct owner_id changes that break owner membership consistency are rejected'
);

rollback to savepoint inconsistent_owner_id_change;
release savepoint inconsistent_owner_id_change;

set local role authenticated;
set local "request.jwt.claim.sub" = '50505050-5050-4050-8050-505050505050';

savepoint membership_user_id_change;

select throws_ok(
  $$
    update public.workspace_members
    set user_id = '51515151-5151-4151-8151-515151515151'
    where workspace_id = '53535353-5353-4353-8353-535353535353'
      and user_id = '52525252-5252-4252-8252-525252525252'
  $$,
  'P0001',
  null,
  'membership user_id identity cannot be changed'
);

rollback to savepoint membership_user_id_change;
release savepoint membership_user_id_change;

savepoint membership_workspace_id_change;

select throws_ok(
  $$
    update public.workspace_members
    set workspace_id = '57575757-5757-4757-8757-575757575757'
    where workspace_id = '53535353-5353-4353-8353-535353535353'
      and user_id = '52525252-5252-4252-8252-525252525252'
  $$,
  'P0001',
  null,
  'membership workspace_id identity cannot be changed'
);

rollback to savepoint membership_workspace_id_change;
release savepoint membership_workspace_id_change;

set local role postgres;

select has_index(
  'public',
  'workspace_members',
  'workspace_members_one_owner_per_workspace',
  'partial unique owner membership index exists'
);

savepoint duplicate_owner_membership;

select throws_ok(
  $$
    insert into public.workspace_members (workspace_id, user_id, role)
    values (
      '53535353-5353-4353-8353-535353535353',
      '50505050-5050-4050-8050-505050505050',
      'owner'
    )
  $$,
  '23505',
  null,
  'a duplicate owner membership cannot be created'
);

rollback to savepoint duplicate_owner_membership;
release savepoint duplicate_owner_membership;

set local role postgres;

savepoint workspace_cascade_delete;

delete from public.workspaces
where id = '53535353-5353-4353-8353-535353535353';

select is(
  (
    select count(*)::integer
    from public.workspaces
    where id = '53535353-5353-4353-8353-535353535353'
  ),
  0,
  'workspace deletion removes the workspace'
);

select is(
  (
    select count(*)::integer
    from public.projects
    where workspace_id = '53535353-5353-4353-8353-535353535353'
  ),
  0,
  'workspace deletion removes dependent projects'
);

select is(
  (
    select count(*)::integer
    from public.pages
    where workspace_id = '53535353-5353-4353-8353-535353535353'
  ),
  0,
  'workspace deletion removes dependent pages'
);

select is(
  (
    select count(*)::integer
    from public.tasks
    where workspace_id = '53535353-5353-4353-8353-535353535353'
  ),
  0,
  'workspace deletion removes dependent tasks, including assigned tasks'
);

select is(
  (
    select count(*)::integer
    from public.workspace_members
    where workspace_id = '53535353-5353-4353-8353-535353535353'
  ),
  0,
  'workspace deletion removes dependent workspace memberships'
);

rollback to savepoint workspace_cascade_delete;
release savepoint workspace_cascade_delete;

select * from finish();
rollback;
