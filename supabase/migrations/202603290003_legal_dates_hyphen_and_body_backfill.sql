create or replace function public.parse_argentine_legal_timestamp(value text)
returns timestamptz
language plpgsql
immutable
set search_path = public
as $$
declare
  normalized text;
  match text[];
  parsed_year integer;
  parsed_month integer;
  parsed_day integer;
  parsed_hour integer;
  parsed_minute integer;
  parsed_second integer;
begin
  normalized := nullif(btrim(value), '');

  if normalized is null then
    return null;
  end if;

  match := regexp_match(
    normalized,
    '^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s*(?:-|T)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?$'
  );

  if match is not null then
    parsed_day := match[1]::integer;
    parsed_month := match[2]::integer;
    parsed_year := case
      when length(match[3]) = 2 then concat('20', match[3])::integer
      else match[3]::integer
    end;

    if match[4] is null then
      parsed_hour := 12;
      parsed_minute := 0;
      parsed_second := 0;
    else
      parsed_hour := match[4]::integer;
      parsed_minute := match[5]::integer;
      parsed_second := coalesce(match[6], '00')::integer;
    end if;

    return make_timestamptz(
      parsed_year,
      parsed_month,
      parsed_day,
      parsed_hour,
      parsed_minute,
      parsed_second,
      'America/Argentina/Tucuman'
    );
  end if;

  if position('/' in normalized) > 0 then
    return null;
  end if;

  begin
    return normalized::timestamptz;
  exception when others then
    return null;
  end;
end;
$$;

with repaired_movements as (
  select
    id,
    coalesce(
      public.parse_argentine_legal_timestamp(raw_payload #>> '{story,fechaDeposito}'),
      public.parse_argentine_legal_timestamp(raw_payload #>> '{story,fecha}'),
      public.parse_argentine_legal_timestamp(raw_payload ->> 'fechaDeposito'),
      public.parse_argentine_legal_timestamp(raw_payload ->> 'fecha'),
      public.parse_argentine_legal_timestamp(
        substring(raw_payload #>> '{openCaseMovement,body}' from '(\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s*(?:-|T)?\s*\d{1,2}:\d{2}(?::\d{2})?)?)')
      ),
      public.parse_argentine_legal_timestamp(
        substring(raw_payload #>> '{openCaseMovement,title}' from '(\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s*(?:-|T)?\s*\d{1,2}:\d{2}(?::\d{2})?)?)')
      ),
      public.parse_argentine_legal_timestamp(
        substring(title from '(\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s*(?:-|T)?\s*\d{1,2}:\d{2}(?::\d{2})?)?)')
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

with repaired_notifications as (
  select
    id,
    coalesce(
      public.parse_argentine_legal_timestamp(raw_payload #>> '{notification,fechaNotificacion}'),
      public.parse_argentine_legal_timestamp(raw_payload #>> '{notification,fecha}'),
      public.parse_argentine_legal_timestamp(raw_payload ->> 'notificationDate'),
      public.parse_argentine_legal_timestamp(raw_payload ->> 'fechaNotificacion'),
      public.parse_argentine_legal_timestamp(raw_payload ->> 'fecha')
    ) as repaired_date
  from public.case_notifications
)
update public.case_notifications as notifications
set notification_date = repaired_notifications.repaired_date
from repaired_notifications
where notifications.id = repaired_notifications.id
  and repaired_notifications.repaired_date is not null
  and notifications.notification_date is distinct from repaired_notifications.repaired_date;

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
