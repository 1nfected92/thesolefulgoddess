-- Update confirmed Friday hours and cap active reservations on each date.
update public.business_hours
set is_open = true, open_time = '10:00', close_time = '21:00', include_close_slot = false
where weekday = 5;

update public.services
set price_cents = 10000
where name = 'The Soleful Focus' and duration_minutes = 60;

update public.services
set description = replace(description,
  'Complimentary hot towels are included; hot stones and aromatherapy are available as add-ons.',
  'Hot stones, hot towels, and aromatherapy are included at no extra charge.')
where name = 'The Soleful Signature';

create function public.enforce_daily_appointment_limit()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.status not in ('requested', 'confirmed') then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.appointment_date = new.appointment_date and old.status in ('requested', 'confirmed') then
      return new;
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(641302, new.appointment_date - date '2000-01-01');
  if (select count(*) from public.appointments
      where appointment_date = new.appointment_date and status in ('requested', 'confirmed')) >= 6 then
    raise exception 'This date has reached its daily booking limit.';
  end if;
  return new;
end;
$function$;

revoke all on function public.enforce_daily_appointment_limit() from public;
create trigger enforce_daily_appointment_limit
before insert or update of appointment_date, status on public.appointments
for each row execute function public.enforce_daily_appointment_limit();

create or replace function public.available_slots(
  p_start date default (now() at time zone 'America/Chicago')::date,
  p_end date default (now() at time zone 'America/Chicago')::date + 60
)
returns table(appointment_date date, appointment_time time without time zone, remaining integer)
language sql stable security definer
set search_path = ''
as $function$
with clock as (
  select (now() at time zone 'America/Chicago')::date as today,
         (now() at time zone 'America/Chicago')::time as current_time
), requested_days as (
  select d::date as appointment_day
  from generate_series(greatest(p_start, (select today from clock)),
    least(p_end, (select today from clock) + 180), interval '1 day') d
), times as (
  select d.appointment_day, gs.slot_ts::time as slot_time
  from requested_days d
  join public.business_hours h on h.weekday = extract(dow from d.appointment_day)::smallint and h.is_open
  cross join lateral generate_series(d.appointment_day + h.open_time,
    d.appointment_day + (case when h.include_close_slot then h.close_time
      else h.close_time - make_interval(mins => h.slot_interval_minutes) end),
    make_interval(mins => h.slot_interval_minutes)) gs(slot_ts)
)
select t.appointment_day, t.slot_time, 1
from times t cross join clock c
where (t.appointment_day > c.today or t.slot_time > c.current_time)
  and (select count(*) from public.appointments a
    where a.appointment_date = t.appointment_day and a.status in ('requested', 'confirmed')) < 6
  and not exists (
    select 1 from public.appointments a where a.appointment_date = t.appointment_day
      and a.appointment_time = t.slot_time and a.status in ('requested', 'confirmed')
  )
order by t.appointment_day, t.slot_time;
$function$;
