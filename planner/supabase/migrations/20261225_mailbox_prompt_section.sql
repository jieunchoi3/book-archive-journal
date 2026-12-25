-- Optional topic heading for yearly reflection questions; null = the person's own questions.
alter table planner.mailbox_prompts add column if not exists section text;
