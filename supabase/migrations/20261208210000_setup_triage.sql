-- Mise en route, sorting by the AI (docs/mise-en-route.md):
-- - a zip the customer sends is unpacked into its files (parent_id, the
--   zip keeps unpacked_at);
-- - « Tout analyser » gives every file a chapter and a short summary
--   (triage), then a plan for the order (chapters, questions to answer);
-- - each chapter is reviewed as one import gathering all its files.
alter table public.setup_order_files
  add column if not exists parent_id uuid references public.setup_order_files(id) on delete cascade,
  add column if not exists unpacked_at timestamptz,
  add column if not exists triage jsonb;
create index if not exists setup_order_files_parent on public.setup_order_files(parent_id);

alter table public.setup_orders add column if not exists plan jsonb;

-- Zips of a whole folder: up to 100 MB per file.
update storage.buckets set file_size_limit = 104857600 where id = 'setup-files';
