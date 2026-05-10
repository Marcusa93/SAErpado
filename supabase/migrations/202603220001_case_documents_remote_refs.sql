do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'case_documents'
      and column_name = 'external_id'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'case_documents'
      and column_name = 'external_document_id'
  ) then
    execute 'alter table public.case_documents rename column external_id to external_document_id';
  end if;
end $$;

alter table public.case_documents
add column if not exists external_provider text not null default 'sae',
add column if not exists external_case_id text,
add column if not exists file_extension text,
add column if not exists has_binary_available boolean not null default false,
add column if not exists storage_bucket text,
add column if not exists source_label text,
add column if not exists downloaded_at timestamptz;

update public.case_documents
set external_provider = 'sae'
where external_provider is distinct from 'sae';

update public.case_documents documents
set external_case_id = tracked_cases.external_case_id
from public.tracked_cases
where tracked_cases.id = documents.tracked_case_id
  and documents.external_case_id is null;

update public.case_documents
set file_extension = lower(split_part(name, '.', array_length(string_to_array(name, '.'), 1)))
where file_extension is null
  and position('.' in name) > 0;

update public.case_documents
set has_binary_available = true
where has_binary_available = false
  and (
    external_url is not null
    or external_document_id is not null
    or storage_path is not null
  );

alter table public.case_documents
drop constraint if exists case_documents_download_status_check;

update public.case_documents
set download_status = case
  when download_status = 'descargado' then 'cached'
  when download_status = 'pendiente' and storage_path is not null then 'cached'
  when download_status = 'pendiente' and has_binary_available = true then 'available_remote'
  when download_status = 'pendiente' then 'pending'
  else download_status
end;

alter table public.case_documents
add constraint case_documents_download_status_check
check (download_status in ('pending', 'available_remote', 'cached', 'error'));

create index if not exists idx_case_documents_related_movement
on public.case_documents(related_movement_id);

create index if not exists idx_case_documents_download_status
on public.case_documents(download_status);
