-- Track task completion edits so merge prefers the newest done state.
alter table planner.week_commitment_tasks
  add column if not exists updated_at timestamptz not null default now();
