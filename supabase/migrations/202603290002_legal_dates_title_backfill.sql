with repaired_movements as (
  select
    id,
    coalesce(
      public.parse_argentine_legal_timestamp(raw_payload #>> '{story,fechaDeposito}'),
      public.parse_argentine_legal_timestamp(raw_payload #>> '{story,fecha}'),
      public.parse_argentine_legal_timestamp(raw_payload ->> 'fechaDeposito'),
      public.parse_argentine_legal_timestamp(raw_payload ->> 'fecha'),
      public.parse_argentine_legal_timestamp(
        substring(
          title from '(\d{1,2}\/\d{1,2}\/\d{2,4}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)'
        )
      )
    ) as repaired_date
  from public.case_movements
)
update public.case_movements as movements
set movement_date = repaired_movements.repaired_date
from repaired_movements
where movements.id = repaired_movements.id
  and repaired_movements.repaired_date is not null
  and movements.movement_date is distinct from repaired_movements.repaired_date;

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
