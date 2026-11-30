-- Garwah Law Chamber case manager: run this once in the Supabase SQL editor.

create table associates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text
);

create table chamber_users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  email text unique,
  password_hash text not null,
  name text not null,
  role text not null check (role in ('superadmin', 'associate')),
  associate_id uuid references associates(id) on delete set null,
  created_at timestamptz default now(),
  session_version integer not null default 1
);

create or replace function bootstrap_chamber_admin(
  p_username text,
  p_email text,
  p_password_hash text,
  p_name text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_user_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('garwah-chamber-first-admin')::bigint);
  if exists (select 1 from chamber_users) then
    raise exception 'Initial admin is already configured';
  end if;

  insert into chamber_users (username, email, password_hash, name, role)
  values (lower(trim(p_username)), lower(trim(p_email)), p_password_hash, trim(p_name), 'superadmin')
  returning id into new_user_id;

  return new_user_id;
end;
$$;

revoke all on function bootstrap_chamber_admin(text, text, text, text) from public, anon, authenticated;
grant execute on function bootstrap_chamber_admin(text, text, text, text) to service_role;

create table cases (
  id uuid primary key default gen_random_uuid(),
  bar text not null default 'Layyah' check (bar in ('Layyah','Multan')),
  title text not null,
  case_no text,
  court text,
  judge text,
  client_name text,
  client_phone text,
  opposing_party text,
  case_type text,
  fir_no text,
  police_station text,
  sections text,
  stage text,
  status text not null default 'active' check (status in ('active','decided')),
  next_hearing date,          -- active cases
  decided_on date,            -- decided cases
  outcome text,               -- Acquitted, Convicted, Bail granted, Dismissed, Compromise
  created_at timestamptz default now()
);

create table case_associates (
  case_id uuid references cases(id) on delete cascade,
  associate_id uuid references associates(id) on delete cascade,
  primary key (case_id, associate_id)
);

create table settings (
  key text primary key,
  value text
);

-- One row per reminder SMS sent. The unique key stops duplicates.
create table reminder_log (
  id bigserial primary key,
  case_id uuid references cases(id) on delete cascade,
  hearing_date date not null,
  phone text not null,
  recipient text,
  body text,
  provider_response text,
  sent_at timestamptz default now(),
  unique (case_id, hearing_date, phone)
);

-- The app accesses these tables only through its server API using the service role.
-- Keep RLS enabled and do not add client-facing policies for anon or authenticated.
alter table associates enable row level security;
alter table chamber_users enable row level security;
alter table cases enable row level security;
alter table case_associates enable row level security;
alter table settings enable row level security;
alter table reminder_log enable row level security;

create table if not exists chamber_backups (
  id bigserial primary key,
  payload jsonb not null,
  created_at timestamptz default now()
);

alter table chamber_backups enable row level security;

grant usage on schema public to service_role;
grant select, insert, update, delete on
  associates,
  chamber_users,
  cases,
  case_associates,
  settings,
  reminder_log,
  chamber_backups
to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Safe migrations for databases created from an earlier schema.
alter table cases add column if not exists bar text default 'Layyah';
alter table cases add column if not exists type_other text;
alter table cases add column if not exists code_station text;
alter table cases add column if not exists district text;
alter table cases add column if not exists tehsil text;
alter table cases add column if not exists stage_other text;
alter table cases add column if not exists judge text;
alter table cases add column if not exists opposing_party text;

update cases
set bar = case
  when court ilike '%layyah%' or district ilike '%layyah%' then 'Layyah'
  else 'Multan'
end
where bar is null or court ilike '%layyah%' or district ilike '%layyah%' or court ilike '%multan%' or district ilike '%multan%';

alter table cases alter column bar set default 'Layyah';
alter table cases alter column bar set not null;

-- Public website enquiries are accessible only through the server-side service role.
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254),
  phone text check (phone is null or char_length(phone) <= 40),
  subject text not null check (char_length(btrim(subject)) between 1 and 160),
  message text not null check (char_length(btrim(message)) between 1 and 5000),
  locale text not null check (locale in ('en', 'ur')),
  email_status text not null default 'pending' check (email_status in ('pending', 'sent', 'failed')),
  created_at timestamptz not null default now()
);

alter table public.contact_messages enable row level security;
revoke all on table public.contact_messages from anon, authenticated;
grant select, insert, update on table public.contact_messages to service_role;

-- Case files are private Storage objects with server-only metadata access.
create table if not exists public.case_documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  file_name text not null check (char_length(btrim(file_name)) between 1 and 255),
  content_type text not null check (content_type in (
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/heic',
    'image/heif',
    'image/bmp',
    'image/tiff',
    'video/mp4',
    'video/x-m4v',
    'video/quicktime',
    'video/webm',
    'video/3gpp',
    'video/x-msvideo',
    'video/x-matroska'
  )),
  file_size bigint not null check (file_size between 1 and 20971520),
  storage_path text not null unique,
  uploaded_by uuid references public.chamber_users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.case_documents drop constraint if exists case_documents_content_type_check;
alter table public.case_documents add constraint case_documents_content_type_check check (content_type in (
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/bmp',
  'image/tiff',
  'video/mp4',
  'video/x-m4v',
  'video/quicktime',
  'video/webm',
  'video/3gpp',
  'video/x-msvideo',
  'video/x-matroska'
));
alter table public.case_documents drop constraint if exists case_documents_file_size_check;
alter table public.case_documents add constraint case_documents_file_size_check
  check (file_size between 1 and 20971520);

create index if not exists case_documents_case_created_idx
  on public.case_documents (case_id, created_at desc);

alter table public.case_documents enable row level security;
revoke all on table public.case_documents from anon, authenticated;
grant select, insert, update, delete on table public.case_documents to service_role;

-- Deletion requests retain a label and requester snapshot for the approval trail.
create table if not exists public.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('case', 'document')),
  case_id uuid references public.cases(id) on delete set null,
  document_id uuid references public.case_documents(id) on delete set null,
  target_label text not null check (char_length(btrim(target_label)) between 1 and 255),
  requester_id uuid references public.chamber_users(id) on delete set null,
  requester_name text not null,
  reason text check (reason is null or char_length(reason) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.chamber_users(id) on delete set null,
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check ((target_type = 'case' and document_id is null) or target_type = 'document')
);

create unique index if not exists deletion_requests_pending_case_idx
  on public.deletion_requests (case_id)
  where target_type = 'case' and status = 'pending' and case_id is not null;
create unique index if not exists deletion_requests_pending_document_idx
  on public.deletion_requests (document_id)
  where target_type = 'document' and status = 'pending' and document_id is not null;
create index if not exists deletion_requests_status_date_idx
  on public.deletion_requests (status, requested_at desc);

alter table public.deletion_requests enable row level security;
revoke all on table public.deletion_requests from anon, authenticated;
grant select, insert, update on table public.deletion_requests to service_role;

-- Private activity history for case changes, documents, and deletion decisions.
create table if not exists public.case_activity (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  actor_id uuid references public.chamber_users(id) on delete set null,
  actor_name text not null,
  event_type text not null check (event_type in (
    'case_created',
    'case_updated',
    'document_added',
    'document_deleted',
    'deletion_requested',
    'deletion_approved',
    'deletion_rejected'
  )),
  summary text not null check (char_length(btrim(summary)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists case_activity_case_created_idx
  on public.case_activity (case_id, created_at desc);

alter table public.case_activity enable row level security;
revoke all on table public.case_activity from anon, authenticated;
grant select, insert on table public.case_activity to service_role;

insert into public.case_activity (case_id, actor_name, event_type, summary, created_at)
select c.id, 'System', 'case_created', 'Case record added to the CRM', coalesce(c.created_at, now())
from public.cases c
where not exists (
  select 1 from public.case_activity a
  where a.case_id = c.id and a.event_type = 'case_created'
);
