-- UnitProof — Amplify Gen 3 (PostgreSQL 17) schema draft
-- ---------------------------------------------------------------------------
-- Status: DRAFT for the full-stack deployment path. The local/static MVP in this
-- repository does not require a database: saved reviews live in the browser's
-- localStorage and share links carry the report in the URL fragment.
--
-- When deploying on Amplify Gen 3 (Hosting + PostgreSQL 17 + Better Auth + Data API),
-- apply this migration and verify the exact auth schema / role names against the
-- current Amplify Gen 3 docs (reference: aws-samples/sample-amplify-nextjs-fullstack).
--
-- Only compact report JSON is ever stored (summary + flag rows) — never the
-- workbook bytes.
-- ---------------------------------------------------------------------------

create extension if not exists pgcrypto;

create table if not exists public.reviews (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references auth.users(id) on delete cascade,
  title      text not null,
  file_name  text,
  score      int,
  summary    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists reviews_owner_created_idx on public.reviews (owner, created_at desc);

create table if not exists public.review_items (
  id         bigint generated always as identity primary key,
  review_id  uuid not null references public.reviews(id) on delete cascade,
  severity   text not null check (severity in ('fail', 'warn', 'info')),
  cell       text,
  rule       text not null,
  message    text,
  meta       jsonb
);

create index if not exists review_items_review_idx on public.review_items (review_id);

-- Row-level security: a reviewer only ever sees their own saved reviews.
alter table public.reviews      enable row level security;
alter table public.review_items enable row level security;

drop policy if exists "own reviews" on public.reviews;
create policy "own reviews" on public.reviews
  for all
  using (owner = auth.uid())
  with check (owner = auth.uid());

drop policy if exists "own items" on public.review_items;
create policy "own items" on public.review_items
  for all
  using (exists (select 1 from public.reviews r where r.id = review_id and r.owner = auth.uid()))
  with check (exists (select 1 from public.reviews r where r.id = review_id and r.owner = auth.uid()));

-- Data API role grants (adjust role name to the Amplify Gen 3 Data API role).
grant select, insert, update, delete on public.reviews      to authenticated;
grant select, insert, update, delete on public.review_items to authenticated;
grant usage, select on all sequences in schema public to authenticated;
