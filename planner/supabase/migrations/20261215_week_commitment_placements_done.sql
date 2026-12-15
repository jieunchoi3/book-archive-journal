-- Allow completing a whole commitment placement (not just subtasks).
alter table planner.week_commitment_placements
  add column if not exists done boolean not null default false;
