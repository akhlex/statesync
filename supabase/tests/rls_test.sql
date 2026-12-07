begin;

create extension if not exists pgtap;

select plan(9);

insert into auth.users (id, email)
values
  ('22222222-2222-4222-8222-222222222222', 'owner@example.test'),
  ('33333333-3333-4333-8333-333333333333', 'member@example.test'),
  ('44444444-4444-4444-8444-444444444444', 'outsider@example.test');

set local role authenticated;
set local "request.jwt.claim.sub" = '22222222-2222-4222-8222-222222222222';

insert into public.workspaces (owner_id, name)
values ('22222222-2222-4222-8222-222222222222', 'Private Workspace');

select is(
  (select count(*)::integer from public.workspaces),
  1,
  'owner can read and create their workspace'
);

insert into public.workspace_members (workspace_id, user_id, role)
select id, '33333333-3333-4333-8333-333333333333', 'member'
from public.workspaces
where name = 'Private Workspace';

insert into public.projects (workspace_id, name)
select id, 'Private Project'
from public.workspaces
where name = 'Private Workspace';

set local "request.jwt.claim.sub" = '33333333-3333-4333-8333-333333333333';

select is(
  (select count(*)::integer from public.projects),
  1,
  'workspace member can read workspace projects'
);

insert into public.pages (workspace_id, title)
select id, 'Private Page'
from public.workspaces
where name = 'Private Workspace';

insert into public.tasks (workspace_id, title, assignee_id)
select id, 'Private Task', '33333333-3333-4333-8333-333333333333'
from public.workspaces
where name = 'Private Workspace';

select is(
  (select count(*)::integer from public.pages),
  1,
  'workspace member can read and create pages'
);

select is(
  (select count(*)::integer from public.tasks),
  1,
  'workspace member can read and create tasks'
);

set local "request.jwt.claim.sub" = '44444444-4444-4444-8444-444444444444';

select is(
  (select count(*)::integer from public.workspaces),
  0,
  'outsider cannot read another workspace'
);

select is(
  (select count(*)::integer from public.projects),
  0,
  'outsider cannot read workspace projects'
);

select is(
  (select count(*)::integer from public.pages),
  0,
  'outsider cannot read workspace pages'
);

select is(
  (select count(*)::integer from public.tasks),
  0,
  'outsider cannot read workspace tasks'
);

select throws_ok(
  $$
    insert into public.tasks (
      workspace_id,
      title,
      assignee_id
    )
    values (
      '55555555-5555-4555-8555-555555555555',
      'Unauthorized',
      '44444444-4444-4444-8444-444444444444'
    )
  $$,
  '42501',
  'new row violates row-level security policy',
  'outsider cannot directly create a task in another workspace'
);

select * from finish();
rollback;
