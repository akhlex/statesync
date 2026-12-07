begin;

create extension if not exists pgtap;

select plan(27);

insert into auth.users (id, email)
values
  ('22222222-2222-4222-8222-222222222222', 'owner-a@example.test'),
  ('23232323-2323-4232-8232-232323232323', 'admin-a@example.test'),
  ('24242424-2424-4242-8242-242424242424', 'member-a@example.test'),
  ('25252525-2525-4252-8252-252525252525', 'member-b@example.test'),
  ('26262626-2626-4262-8262-262626262626', 'outsider@example.test'),
  ('27272727-2727-4272-8272-272727272727', 'extra-admin@example.test'),
  ('28282828-2828-4282-8282-282828282828', 'extra-member@example.test'),
  ('29292929-2929-4292-8292-292929292929', 'owner-b@example.test');

insert into public.workspaces (id, owner_id, name)
values
  (
    '30303030-3030-4030-8030-303030303030',
    '22222222-2222-4222-8222-222222222222',
    'Workspace A'
  ),
  (
    '31313131-3131-4131-8131-313131313131',
    '29292929-2929-4292-8292-292929292929',
    'Workspace B'
  );

insert into public.workspace_members (workspace_id, user_id, role)
values
  (
    '30303030-3030-4030-8030-303030303030',
    '23232323-2323-4232-8232-232323232323',
    'admin'
  ),
  (
    '30303030-3030-4030-8030-303030303030',
    '24242424-2424-4242-8242-242424242424',
    'member'
  ),
  (
    '31313131-3131-4131-8131-313131313131',
    '25252525-2525-4252-8252-252525252525',
    'member'
  );

insert into public.projects (id, workspace_id, name)
values
  (
    '32323232-3232-4232-8232-323232323232',
    '30303030-3030-4030-8030-303030303030',
    'Project A'
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    '31313131-3131-4131-8131-313131313131',
    'Project B'
  );

insert into public.pages (id, workspace_id, project_id, title)
values
  (
    '34343434-3434-4343-8333-343434343434',
    '30303030-3030-4030-8030-303030303030',
    '32323232-3232-4232-8232-323232323232',
    'Page A1'
  ),
  (
    '35353535-3535-4353-8353-353535353535',
    '30303030-3030-4030-8030-303030303030',
    '32323232-3232-4232-8232-323232323232',
    'Page A2'
  ),
  (
    '36363636-3636-4363-8363-363636363636',
    '31313131-3131-4131-8131-313131313131',
    '33333333-3333-4333-8333-333333333333',
    'Page B'
  );

insert into public.tasks (id, workspace_id, project_id, title)
values
  (
    '37373737-3737-4373-8373-373737373737',
    '30303030-3030-4030-8030-303030303030',
    '32323232-3232-4232-8232-323232323232',
    'Task A'
  ),
  (
    '38383838-3838-4383-8383-383838383838',
    '31313131-3131-4131-8131-313131313131',
    '33333333-3333-4333-8333-333333333333',
    'Task B'
  );

set local role authenticated;

set local "request.jwt.claim.sub" = '24242424-2424-4242-8242-242424242424';

select is(
  (
    select count(*)::integer
    from public.workspaces
    where id = '31313131-3131-4131-8131-313131313131'
  ),
  0,
  'member of Workspace A cannot read Workspace B'
);

savepoint member_project_cross_workspace;
select throws_ok(
  $$
    insert into public.projects (workspace_id, name)
    values (
      '31313131-3131-4131-8131-313131313131',
      'Unauthorized Project'
    )
  $$,
  '42501',
  'new row violates row-level security policy',
  'member of Workspace A cannot create a project in Workspace B'
);
rollback to savepoint member_project_cross_workspace;
release savepoint member_project_cross_workspace;

set local "request.jwt.claim.sub" = '22222222-2222-4222-8222-222222222222';

savepoint page_cross_project;
select throws_ok(
  $$
    insert into public.pages (workspace_id, project_id, title)
    values (
      '30303030-3030-4030-8030-303030303030',
      '33333333-3333-4333-8333-333333333333',
      'Cross-workspace project page'
    )
  $$,
  'P0001',
  'project must belong to the same workspace',
  'page trigger rejects a project from another workspace'
);
rollback to savepoint page_cross_project;
release savepoint page_cross_project;

savepoint task_cross_project;
select throws_ok(
  $$
    insert into public.tasks (workspace_id, project_id, title)
    values (
      '30303030-3030-4030-8030-303030303030',
      '33333333-3333-4333-8333-333333333333',
      'Cross-workspace project task'
    )
  $$,
  'P0001',
  'project must belong to the same workspace',
  'task trigger rejects a project from another workspace'
);
rollback to savepoint task_cross_project;
release savepoint task_cross_project;

savepoint task_cross_workspace_assignee;
select throws_ok(
  $$
    insert into public.tasks (workspace_id, title, assignee_id)
    values (
      '30303030-3030-4030-8030-303030303030',
      'Unauthorized Assignee',
      '26262626-2626-4262-8262-262626262626'
    )
  $$,
  'P0001',
  'assignee must be a member of the workspace',
  'task trigger rejects an assignee outside the workspace'
);
rollback to savepoint task_cross_workspace_assignee;
release savepoint task_cross_workspace_assignee;

savepoint page_self_parent;
select throws_ok(
  $$
    insert into public.pages (
      id,
      workspace_id,
      parent_page_id,
      title
    )
    values (
      '39393939-3939-4393-8393-393939393939',
      '30303030-3030-4030-8030-303030303030',
      '39393939-3939-4393-8393-393939393939',
      'Self-parent page'
    )
  $$,
  'P0001',
  'a page cannot be its own parent',
  'page trigger rejects a page as its own parent'
);
rollback to savepoint page_self_parent;
release savepoint page_self_parent;

savepoint page_cross_workspace_parent;
select throws_ok(
  $$
    insert into public.pages (workspace_id, parent_page_id, title)
    values (
      '30303030-3030-4030-8030-303030303030',
      '36363636-3636-4363-8363-363636363636',
      'Cross-workspace parent'
    )
  $$,
  'P0001',
  'parent page must belong to the same workspace',
  'page trigger rejects a parent page from another workspace'
);
rollback to savepoint page_cross_workspace_parent;
release savepoint page_cross_workspace_parent;

savepoint circular_hierarchy_attempt;
select lives_ok(
  $$
    update public.pages
    set parent_page_id = '35353535-3535-4353-8353-353535353535'
    where id = '34343434-3434-4343-8333-343434343434'
  $$,
  'first circular hierarchy link can be attempted'
);

select throws_ok(
  $$
    update public.pages
    set parent_page_id = '34343434-3434-4343-8333-343434343434'
    where id = '35353535-3535-4353-8353-353535353535'
  $$,
  'P0001',
  null,
  'indirect circular page hierarchy is rejected'
);

select is(
  (
    select count(*)::integer
    from public.pages p1
    join public.pages p2
      on p2.id = p1.parent_page_id
    where p1.id = '34343434-3434-4343-8333-343434343434'
      and p2.id = '35353535-3535-4353-8353-353535353535'
      and p2.parent_page_id = p1.id
  ),
  0,
  'indirect circular page hierarchies are rejected'
);
rollback to savepoint circular_hierarchy_attempt;
release savepoint circular_hierarchy_attempt;

select lives_ok(
  $$
    insert into public.pages (
      id,
      workspace_id,
      project_id,
      title
    )
    values (
      '40404040-4040-4040-8040-404040404040',
      '30303030-3030-4030-8030-303030303030',
      '32323232-3232-4232-8232-323232323232',
      'Same-workspace project page'
    )
  $$,
  'page can reference a project from the same workspace'
);

set local "request.jwt.claim.sub" = '24242424-2424-4242-8242-242424242424';

savepoint member_project_delete;
delete from public.projects
where id = '32323232-3232-4232-8232-323232323232';

select is(
  (
    select count(*)::integer
    from public.projects
    where id = '32323232-3232-4232-8232-323232323232'
  ),
  1,
  'regular member cannot delete projects'
);
rollback to savepoint member_project_delete;
release savepoint member_project_delete;

savepoint member_page_delete;
delete from public.pages
where id = '34343434-3434-4343-8333-343434343434';

select is(
  (
    select count(*)::integer
    from public.pages
    where id = '34343434-3434-4343-8333-343434343434'
  ),
  1,
  'regular member cannot delete pages'
);
rollback to savepoint member_page_delete;
release savepoint member_page_delete;

savepoint member_task_delete;
delete from public.tasks
where id = '37373737-3737-4373-8373-373737373737';

select is(
  (
    select count(*)::integer
    from public.tasks
    where id = '37373737-3737-4373-8373-373737373737'
  ),
  1,
  'regular member cannot delete tasks'
);
rollback to savepoint member_task_delete;
release savepoint member_task_delete;

update public.projects
set name = 'Member Updated Project'
where id = '32323232-3232-4232-8232-323232323232';

update public.pages
set title = 'Member Updated Page'
where id = '34343434-3434-4343-8333-343434343434';

update public.tasks
set status = 'in_progress'
where id = '37373737-3737-4373-8373-373737373737';

select is(
  (
    select name
    from public.projects
    where id = '32323232-3232-4232-8232-323232323232'
  ),
  'Member Updated Project',
  'regular member can update permitted project content'
);

select is(
  (
    select title
    from public.pages
    where id = '34343434-3434-4343-8333-343434343434'
  ),
  'Member Updated Page',
  'regular member can update permitted page content'
);

select is(
  (
    select status
    from public.tasks
    where id = '37373737-3737-4373-8373-373737373737'
  ),
  'in_progress',
  'regular member can update permitted task content'
);

set local "request.jwt.claim.sub" = '26262626-2626-4262-8262-262626262626';

savepoint outsider_project_update;
update public.projects
set name = 'Outsider Updated Project'
where id = '32323232-3232-4232-8232-323232323232';

savepoint outsider_task_delete;
delete from public.tasks
where id = '37373737-3737-4373-8373-373737373737';

select is(
  (
    select count(*)::integer
    from public.projects
    where id = '32323232-3232-4232-8232-323232323232'
      and name = 'Member Updated Project'
  ),
  1,
  'outsider cannot update workspace project content'
);

select is(
  (
    select count(*)::integer
    from public.tasks
    where id = '37373737-3737-4373-8373-373737373737'
  ),
  1,
  'outsider cannot delete workspace task content'
);
rollback to savepoint outsider_task_delete;
release savepoint outsider_task_delete;
rollback to savepoint outsider_project_update;
release savepoint outsider_project_update;

set local "request.jwt.claim.sub" = '24242424-2424-4242-8242-242424242424';

savepoint regular_member_grant;
select throws_ok(
  $$
    insert into public.workspace_members (workspace_id, user_id, role)
    values (
      '30303030-3030-4030-8030-303030303030',
      '25252525-2525-4252-8252-252525252525',
      'member'
    )
  $$,
  '42501',
  'new row violates row-level security policy',
  'regular member cannot add another workspace member'
);
rollback to savepoint regular_member_grant;
release savepoint regular_member_grant;

set local "request.jwt.claim.sub" = '23232323-2323-4232-8232-232323232323';

savepoint admin_grant_admin;
select throws_ok(
  $$
    insert into public.workspace_members (workspace_id, user_id, role)
    values (
      '30303030-3030-4030-8030-303030303030',
      '27272727-2727-4272-8272-272727272727',
      'admin'
    )
  $$,
  '42501',
  'new row violates row-level security policy',
  'administrator cannot grant another user the admin role'
);
rollback to savepoint admin_grant_admin;
release savepoint admin_grant_admin;

savepoint admin_promote_member;
select throws_ok(
  $$
    update public.workspace_members
    set role = 'admin'
    where workspace_id = '30303030-3030-4030-8030-303030303030'
      and user_id = '24242424-2424-4242-8242-242424242424'
  $$,
  '42501',
  'new row violates row-level security policy',
  'administrator cannot promote an existing member to admin'
);
rollback to savepoint admin_promote_member;
release savepoint admin_promote_member;

savepoint admin_remove_owner;
delete from public.workspace_members
where workspace_id = '30303030-3030-4030-8030-303030303030'
  and user_id = '22222222-2222-4222-8222-222222222222';

select is(
  (
    select count(*)::integer
    from public.workspace_members
    where workspace_id = '30303030-3030-4030-8030-303030303030'
      and user_id = '22222222-2222-4222-8222-222222222222'
      and role = 'owner'
  ),
  1,
  'administrator cannot remove the workspace owner'
);
rollback to savepoint admin_remove_owner;
release savepoint admin_remove_owner;

savepoint admin_owner_transfer;
update public.workspaces
set owner_id = '23232323-2323-4232-8232-232323232323'
where id = '30303030-3030-4030-8030-303030303030';

select is(
  (
    select count(*)::integer
    from public.workspaces
    where id = '30303030-3030-4030-8030-303030303030'
      and owner_id = '22222222-2222-4222-8222-222222222222'
  ),
  1,
  'administrator cannot change workspace ownership'
);
rollback to savepoint admin_owner_transfer;
release savepoint admin_owner_transfer;

set local "request.jwt.claim.sub" = '22222222-2222-4222-8222-222222222222';

insert into public.workspace_members (workspace_id, user_id, role)
values (
  '30303030-3030-4030-8030-303030303030',
  '27272727-2727-4272-8272-272727272727',
  'admin'
);

select is(
  (
    select count(*)::integer
    from public.workspace_members
    where workspace_id = '30303030-3030-4030-8030-303030303030'
      and user_id = '27272727-2727-4272-8272-272727272727'
      and role = 'admin'
  ),
  1,
  'owner can grant the admin role'
);

insert into public.workspace_members (workspace_id, user_id, role)
values (
  '30303030-3030-4030-8030-303030303030',
  '28282828-2828-4282-8282-282828282828',
  'member'
);

select is(
  (
    select count(*)::integer
    from public.workspace_members
    where workspace_id = '30303030-3030-4030-8030-303030303030'
      and user_id = '28282828-2828-4282-8282-282828282828'
      and role = 'member'
  ),
  1,
  'owner can grant the member role'
);

set local "request.jwt.claim.sub" = '26262626-2626-4262-8262-262626262626';

savepoint outsider_task_insert;
select throws_ok(
  $$
    insert into public.tasks (
      workspace_id,
      title,
      assignee_id
    )
    values (
      '30303030-3030-4030-8030-303030303030',
      'Unauthorized',
      null
    )
  $$,
  '42501',
  'new row violates row-level security policy',
  'outsider cannot create a task in an existing workspace'
);
rollback to savepoint outsider_task_insert;
release savepoint outsider_task_insert;

select * from finish();
rollback;
