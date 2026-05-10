with canonical_movements as (
  select distinct on (tracked_case_id, external_id)
    tracked_case_id,
    external_id,
    movement_date
  from public.case_movements
  where external_id is not null
    and coalesce(raw_payload ->> 'source', '') <> 'sae-open-case-refresh'
    and movement_date is not null
  order by tracked_case_id, external_id, movement_date desc, detected_at desc nulls last
),
aligned_refresh_rows as (
  select
    refresh.id,
    canonical.movement_date
  from public.case_movements as refresh
  join canonical_movements as canonical
    on canonical.tracked_case_id = refresh.tracked_case_id
   and canonical.external_id = refresh.external_id
  where coalesce(refresh.raw_payload ->> 'source', '') = 'sae-open-case-refresh'
    and refresh.movement_date is distinct from canonical.movement_date
)
update public.case_movements as movements
set movement_date = aligned_refresh_rows.movement_date
from aligned_refresh_rows
where movements.id = aligned_refresh_rows.id;

with latest_activity as (
  select
    tracked_case_id,
    max(activity_at) as latest_activity_at
  from (
    select tracked_case_id, movement_date as activity_at
    from public.case_movements
    union all
    select tracked_case_id, notification_date as activity_at
    from public.case_notifications
  ) activity
  group by tracked_case_id
)
update public.tracked_cases as tracked_cases
set last_activity_at = latest_activity.latest_activity_at
from latest_activity
where tracked_cases.id = latest_activity.tracked_case_id
  and tracked_cases.last_activity_at is distinct from latest_activity.latest_activity_at;
