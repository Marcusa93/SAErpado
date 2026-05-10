with ranked_movements as (
  select
    id,
    tracked_case_id,
    external_id,
    raw_payload,
    detected_at,
    created_at,
    row_number() over (
      partition by tracked_case_id, external_id
      order by
        case
          when coalesce(raw_payload ->> 'source', '') = 'sae-open-case-refresh' then 1
          else 0
        end asc,
        detected_at asc nulls last,
        created_at asc nulls last,
        id asc
    ) as row_priority
  from public.case_movements
  where external_id is not null
),
duplicate_mapping as (
  select
    duplicate.id as duplicate_id,
    canonical.id as canonical_id
  from ranked_movements as duplicate
  join ranked_movements as canonical
    on canonical.tracked_case_id = duplicate.tracked_case_id
   and canonical.external_id = duplicate.external_id
   and canonical.row_priority = 1
  where duplicate.row_priority > 1
),
updated_notifications as (
  update public.case_notifications as notifications
  set related_movement_id = mapping.canonical_id
  from duplicate_mapping as mapping
  where notifications.related_movement_id = mapping.duplicate_id
  returning notifications.id
),
updated_documents as (
  update public.case_documents as documents
  set related_movement_id = mapping.canonical_id
  from duplicate_mapping as mapping
  where documents.related_movement_id = mapping.duplicate_id
  returning documents.id
),
updated_tasks as (
  update public.case_tasks as tasks
  set related_movement_id = mapping.canonical_id
  from duplicate_mapping as mapping
  where tasks.related_movement_id = mapping.duplicate_id
  returning tasks.id
),
updated_suggestions as (
  update public.operational_action_suggestions as suggestions
  set related_movement_id = mapping.canonical_id
  from duplicate_mapping as mapping
  where suggestions.related_movement_id = mapping.duplicate_id
  returning suggestions.id
),
updated_events_related as (
  update public.operational_events as events
  set related_movement_id = mapping.canonical_id
  from duplicate_mapping as mapping
  where events.related_movement_id = mapping.duplicate_id
  returning events.id
),
updated_events_source as (
  update public.operational_events as events
  set source_movement_id = mapping.canonical_id
  from duplicate_mapping as mapping
  where events.source_movement_id = mapping.duplicate_id
  returning events.id
),
deleted_duplicates as (
  delete from public.case_movements as movements
  using duplicate_mapping as mapping
  where movements.id = mapping.duplicate_id
  returning movements.id
)
select count(*) from deleted_duplicates;

create unique index if not exists idx_case_movements_case_external_unique
  on public.case_movements(tracked_case_id, external_id)
  where external_id is not null;
