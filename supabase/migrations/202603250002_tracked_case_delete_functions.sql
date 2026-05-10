create or replace function public.preview_tracked_case_deletion(target_case_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  tracked_case_row public.tracked_cases%rowtype;
begin
  select *
  into tracked_case_row
  from public.tracked_cases
  where id = target_case_id
    and owner_user_id = auth.uid();

  if not found then
    raise exception 'No encontramos el expediente o no tenés acceso.'
      using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'trackedCaseId', tracked_case_row.id,
    'caseNumber', tracked_case_row.case_number,
    'caption', tracked_case_row.caption,
    'movementsCount', (select count(*) from public.case_movements where tracked_case_id = target_case_id),
    'documentsCount', (select count(*) from public.case_documents where tracked_case_id = target_case_id),
    'cachedFilesCount', (
      select count(*)
      from public.case_documents
      where tracked_case_id = target_case_id
        and storage_bucket is not null
        and storage_path is not null
    ),
    'operationalEventsCount', (select count(*) from public.operational_events where tracked_case_id = target_case_id),
    'operationalSuggestionsCount', (
      select count(*)
      from public.operational_action_suggestions
      where tracked_case_id = target_case_id
    ),
    'tasksCount', (select count(*) from public.case_tasks where tracked_case_id = target_case_id),
    'hasSaeLink', tracked_case_row.external_case_id is not null,
    'externalCaseId', tracked_case_row.external_case_id
  );
end;
$$;

create or replace function public.delete_tracked_case_permanently(target_case_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  tracked_case_row public.tracked_cases%rowtype;
  preview jsonb;
begin
  select *
  into tracked_case_row
  from public.tracked_cases
  where id = target_case_id
    and owner_user_id = auth.uid();

  if not found then
    raise exception 'No encontramos el expediente o no tenés acceso.'
      using errcode = 'P0001';
  end if;

  preview := public.preview_tracked_case_deletion(target_case_id);

  delete from public.tracked_cases
  where id = target_case_id
    and owner_user_id = auth.uid();

  if not found then
    raise exception 'No pudimos eliminar el expediente.'
      using errcode = 'P0001';
  end if;

  return preview || jsonb_build_object(
    'deletedAt', now()
  );
end;
$$;

revoke all on function public.preview_tracked_case_deletion(uuid) from public;
revoke all on function public.delete_tracked_case_permanently(uuid) from public;

grant execute on function public.preview_tracked_case_deletion(uuid) to authenticated;
grant execute on function public.delete_tracked_case_permanently(uuid) to authenticated;

