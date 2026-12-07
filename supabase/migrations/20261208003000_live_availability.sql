alter table public.appointments add column duration_minutes smallint not null default 60
  check (duration_minutes in (60,90,120));
update public.appointments set duration_minutes =
  case when notes like 'Session length: 90 minutes%' then 90 else 120 end
where notes like 'Session length: 90 minutes%' or notes like 'Session length: 2 hours%';
alter table public.appointments add column total_price_cents integer
  generated always as (duration_minutes * 10000 / 60) stored;

create table public.availability_blocks (
  id bigint generated always as identity primary key,
  location text not null check (location in ('carrollton','preston_forest')),
  state text not null check (state in ('break','massage','walk_in')),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at >= starts_at)
);
alter table public.availability_blocks enable row level security;
revoke all on public.availability_blocks from public, anon, authenticated;
create index on public.availability_blocks(location, ends_at);

create function public.veronica_shift(p_location text, p_day date)
returns table (opens time, closes time)
language sql stable security definer set search_path = ''
as $$
  select h.open_time, h.close_time from public.business_hours h
  where p_location='carrollton' and h.weekday=extract(dow from p_day) and h.is_open
  union all
  select s.opens, s.closes
  from (values (2,time '15:00',time '20:00'),(3,time '12:00',time '20:00'),
               (4,time '14:00',time '20:00'),(0,time '10:00',time '18:00')) s(day,opens,closes)
  where p_location='preston_forest' and s.day=extract(dow from p_day)
$$;
revoke all on function public.veronica_shift(text,date) from public, anon, authenticated;

create function public.veronica_public_days(p_location text,p_start date,p_end date)
returns table (day date, opens_at timestamptz, closes_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select d::date, (d::date+s.opens) at time zone 'America/Chicago',
         (d::date+s.closes) at time zone 'America/Chicago'
  from generate_series(greatest(p_start,(now() at time zone 'America/Chicago')::date),
    least(p_end,(now() at time zone 'America/Chicago')::date+90), interval '1 day') d
  cross join lateral public.veronica_shift(p_location,d::date) s
$$;

create function public.veronica_public_blocks(p_location text,p_day date)
returns table (starts_at timestamptz,ends_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select b.starts_at,b.ends_at from public.availability_blocks b
  where b.location=p_location and b.ends_at>b.starts_at
    and (b.starts_at at time zone 'America/Chicago')::date=p_day
    and p_day between (now() at time zone 'America/Chicago')::date and (now() at time zone 'America/Chicago')::date+90
  order by b.starts_at
$$;

create function public.carrollton_slots(p_start date,p_end date,p_duration integer)
returns table (appointment_date date,appointment_time time,remaining integer)
language sql stable security definer set search_path = ''
as $$
  select d.day,(t.start_at at time zone 'America/Chicago')::time,1
  from public.veronica_public_days('carrollton',p_start,p_end) d
  cross join lateral generate_series(d.opens_at,d.closes_at-make_interval(mins=>p_duration),interval '30 minutes') t(start_at)
  where p_duration in (60,90,120) and t.start_at>now()
    and (select count(*) from public.appointments a where a.appointment_date=d.day and a.status in ('requested','confirmed'))
      + (select count(*) from public.availability_blocks b where b.location='carrollton' and b.state='walk_in'
         and b.ends_at>b.starts_at and (b.starts_at at time zone 'America/Chicago')::date=d.day) <6
    and not exists (
      select 1 from public.appointments a where a.appointment_date=d.day and a.status in ('requested','confirmed')
      and tstzrange((a.appointment_date+a.appointment_time) at time zone 'America/Chicago',
        ((a.appointment_date+a.appointment_time) at time zone 'America/Chicago')+make_interval(mins=>a.duration_minutes))
        && tstzrange(t.start_at,t.start_at+make_interval(mins=>p_duration))
    )
    and not exists (select 1 from public.availability_blocks b where b.location='carrollton'
      and b.ends_at>b.starts_at and tstzrange(b.starts_at,b.ends_at) && tstzrange(t.start_at,t.start_at+make_interval(mins=>p_duration)))
  order by d.day,t.start_at
$$;

create or replace function public.enforce_daily_appointment_limit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  begins timestamptz;
  finishes timestamptz;
begin
  if new.status not in ('requested','confirmed') then return new; end if;
  if tg_op='UPDATE' and old.status in ('requested','confirmed')
    and (old.appointment_date,old.appointment_time,old.duration_minutes) =
        (new.appointment_date,new.appointment_time,new.duration_minutes) then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(641302,new.appointment_date-date '2000-01-01');
  begins := (new.appointment_date+new.appointment_time) at time zone 'America/Chicago';
  finishes := begins+make_interval(mins=>new.duration_minutes);
  if not exists(select 1 from public.veronica_shift('carrollton',new.appointment_date) s
    where begins >= ((new.appointment_date+s.opens) at time zone 'America/Chicago')
      and finishes <= ((new.appointment_date+s.closes) at time zone 'America/Chicago')) then
    raise exception 'This session is outside Carrollton hours.';
  end if;
  if (select count(*) from public.appointments a where a.appointment_date=new.appointment_date
       and a.status in ('requested','confirmed') and a.id<>new.id)
     + (select count(*) from public.availability_blocks b where b.location='carrollton' and b.state='walk_in'
       and b.ends_at>b.starts_at and (b.starts_at at time zone 'America/Chicago')::date=new.appointment_date)>=6 then
    raise exception 'This date has reached its daily booking limit.';
  end if;
  if exists(select 1 from public.appointments a where a.appointment_date=new.appointment_date
    and a.status in ('requested','confirmed') and a.id<>new.id
    and tstzrange((a.appointment_date+a.appointment_time) at time zone 'America/Chicago',
      ((a.appointment_date+a.appointment_time) at time zone 'America/Chicago')+make_interval(mins=>a.duration_minutes))
      && tstzrange(begins,finishes))
    or exists(select 1 from public.availability_blocks b where b.location='carrollton'
      and b.ends_at>b.starts_at and tstzrange(b.starts_at,b.ends_at) && tstzrange(begins,finishes)) then
    raise exception 'That appointment slot was just taken. Please choose another time.';
  end if;
  return new;
end
$$;
drop trigger enforce_daily_appointment_limit on public.appointments;
create trigger enforce_daily_appointment_limit before insert or update of appointment_date, appointment_time, duration_minutes, status
on public.appointments for each row execute function public.enforce_daily_appointment_limit();

create function public.reserve_carrollton(p_service_id uuid,p_guest_name text,p_guest_email text,p_guest_phone text,
  p_appointment_date date,p_appointment_time time,p_duration integer,p_notes text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare confirmation uuid;
begin
  if coalesce(p_duration,0) not in (60,90,120) or not exists
    (select 1 from public.services s where s.id=p_service_id and s.active and s.bookable) then
    raise exception 'This service or duration is unavailable.';
  end if;
  if coalesce(length(btrim(p_guest_name)),0) not between 1 and 120 or
    coalesce(length(btrim(p_guest_email)),0) not between 3 and 254 or
    p_guest_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or
    coalesce(length(p_guest_phone),0)>40 or coalesce(length(p_notes),0)>2000 then
    raise exception 'Please check your contact details.';
  end if;
  if not exists(select 1 from public.carrollton_slots(p_appointment_date,p_appointment_date,p_duration) s
    where s.appointment_time=p_appointment_time) then
    raise exception 'That appointment slot was just taken. Please choose another time.';
  end if;
  insert into public.appointments(service_id,guest_name,guest_email,guest_phone,appointment_date,appointment_time,duration_minutes,notes)
  values(p_service_id,btrim(p_guest_name),lower(btrim(p_guest_email)),nullif(btrim(p_guest_phone),''),
  p_appointment_date,p_appointment_time,p_duration,nullif(btrim(p_notes),'')) returning id into confirmation;
  return confirmation;
end
$$;

create function public.set_veronica_availability(p_location text,p_state text,p_minutes integer default null)
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare
  begins timestamptz := clock_timestamp();
  day date := (begins at time zone 'America/Chicago')::date;
  finishes timestamptz;
  active_walk_in boolean;
begin
  if coalesce(lower(auth.jwt()->>'email'),'')<>'mcastro@thesolefulgoddess.com'
     or auth.jwt()->>'is_anonymous'='true' then raise exception 'Owner authorization required' using errcode='42501'; end if;
  if p_location is null or p_location not in ('carrollton','preston_forest') or p_state is null
    or p_state not in ('available','break','massage','walk_in') or (p_state='walk_in' and p_location<>'carrollton') then
    raise exception 'Choose a location and status.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(641302,day-date '2000-01-01');
  if p_state='available' then
    update public.availability_blocks set ends_at=begins where location=p_location and starts_at<=begins and ends_at>begins;
    return null;
  end if;
  if coalesce(p_minutes,0) not between 5 and 360 then raise exception 'Choose 5 to 360 minutes.'; end if;
  finishes:=begins+make_interval(mins=>p_minutes);
  if not exists(select 1 from public.veronica_shift(p_location,day) s
    where begins>=((day+s.opens) at time zone 'America/Chicago') and finishes<=((day+s.closes) at time zone 'America/Chicago')) then
    raise exception 'This block must fit inside the working hours at this location.';
  end if;
  if exists(select 1 from public.availability_blocks b where b.location=p_location
    and b.starts_at>begins and b.starts_at<finishes and b.ends_at>b.starts_at) then
    raise exception 'This time overlaps an existing block.';
  end if;
  if p_location='carrollton' and exists(select 1 from public.appointments a where a.appointment_date=day
    and a.status in ('requested','confirmed')
    and tstzrange((a.appointment_date+a.appointment_time) at time zone 'America/Chicago',
      ((a.appointment_date+a.appointment_time) at time zone 'America/Chicago')+make_interval(mins=>a.duration_minutes))
      && tstzrange(begins,finishes)) then
    raise exception 'This block overlaps an existing Carrollton appointment.';
  end if;
  select exists(select 1 from public.availability_blocks b where b.location=p_location and b.state='walk_in'
    and b.starts_at<=begins and b.ends_at>begins) into active_walk_in;
  if p_state='walk_in' and not active_walk_in and
    (select count(*) from public.appointments a where a.appointment_date=day and a.status in ('requested','confirmed'))
    + (select count(*) from public.availability_blocks b where b.location='carrollton' and b.state='walk_in'
      and b.ends_at>b.starts_at and (b.starts_at at time zone 'America/Chicago')::date=day)>=6 then
    raise exception 'This date has reached its daily booking limit.';
  end if;
  if p_state='walk_in' and active_walk_in then
    update public.availability_blocks set ends_at=finishes where location=p_location and state='walk_in' and starts_at<=begins and ends_at>begins;
  else
    update public.availability_blocks set ends_at=begins where location=p_location and starts_at<=begins and ends_at>begins;
    insert into public.availability_blocks(location,state,starts_at,ends_at) values(p_location,p_state,begins,finishes);
  end if;
  return finishes;
end
$$;

revoke all on function public.set_veronica_availability(text,text,integer) from public, anon;
grant execute on function public.set_veronica_availability(text,text,integer) to authenticated;
grant execute on function public.veronica_public_days(text,date,date), public.veronica_public_blocks(text,date),
  public.carrollton_slots(date,date,integer), public.reserve_carrollton(uuid,text,text,text,date,time,integer,text) to anon, authenticated;

create function public.schedule_veronica_block(p_location text,p_day date,p_time time,p_minutes integer,p_state text)
returns timestamptz language plpgsql security definer set search_path=''
as $$
declare
  begins timestamptz := (p_day+p_time) at time zone 'America/Chicago';
  finishes timestamptz := begins+make_interval(mins=>p_minutes);
begin
  if coalesce(lower(auth.jwt()->>'email'),'')<>'mcastro@thesolefulgoddess.com'
     or auth.jwt()->>'is_anonymous'='true' then raise exception 'Owner authorization required' using errcode='42501'; end if;
  if p_location is distinct from 'preston_forest' or coalesce(p_state,'') not in ('massage','break')
    or coalesce(p_minutes,0) not between 5 and 360 or begins <= now()
    or p_day > (now() at time zone 'America/Chicago')::date+90
    or not exists(select 1 from public.veronica_shift(p_location,p_day) s where p_time>=s.opens
      and finishes<=((p_day+s.closes) at time zone 'America/Chicago')) then
    raise exception 'Choose a future time within the boutique working hours.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(641302,p_day-date '2000-01-01');
  if exists(select 1 from public.availability_blocks b where b.location=p_location and b.ends_at>b.starts_at
    and tstzrange(b.starts_at,b.ends_at) && tstzrange(begins,finishes)) then
    raise exception 'This time overlaps an existing block.';
  end if;
  insert into public.availability_blocks(location,state,starts_at,ends_at) values(p_location,p_state,begins,finishes);
  return finishes;
end
$$;

create function public.owner_veronica_blocks()
returns table(id bigint,location text,state text,starts_at timestamptz,ends_at timestamptz)
language sql stable security definer set search_path=''
as $$
  select b.id,b.location,b.state,b.starts_at,b.ends_at from public.availability_blocks b
  where lower(auth.jwt()->>'email')='mcastro@thesolefulgoddess.com'
    and (auth.jwt()->>'is_anonymous') is distinct from 'true'
    and b.ends_at>now() and b.ends_at>b.starts_at order by b.starts_at
$$;

create function public.cancel_scheduled_veronica_block(p_id bigint)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(lower(auth.jwt()->>'email'),'')<>'mcastro@thesolefulgoddess.com'
     or auth.jwt()->>'is_anonymous'='true' then raise exception 'Owner authorization required' using errcode='42501'; end if;
  delete from public.availability_blocks where id=p_id and location='preston_forest' and starts_at>clock_timestamp();
  if not found then raise exception 'This scheduled block no longer exists or has already started.'; end if;
end
$$;

revoke all on function public.schedule_veronica_block(text,date,time,integer,text), public.owner_veronica_blocks(),
  public.cancel_scheduled_veronica_block(bigint) from public, anon;
grant execute on function public.schedule_veronica_block(text,date,time,integer,text), public.owner_veronica_blocks(),
  public.cancel_scheduled_veronica_block(bigint) to authenticated;

create function public.carrollton_slot_options(p_start date,p_end date)
returns table(appointment_date date,appointment_time time,max_minutes integer)
language sql stable security definer set search_path=''
as $$
  select s.appointment_date,s.appointment_time,max(d.minutes)
  from (values (60),(90),(120)) d(minutes)
  cross join lateral public.carrollton_slots(p_start,p_end,d.minutes) s
  group by s.appointment_date,s.appointment_time
  order by s.appointment_date,s.appointment_time
$$;
grant execute on function public.carrollton_slot_options(date,date) to anon, authenticated;

-- Keep callers of the earlier booking API on the same availability rules.
create or replace function public.available_slots(
  p_start date default (now() at time zone 'America/Chicago')::date,
  p_end date default (now() at time zone 'America/Chicago')::date+60)
returns table(appointment_date date,appointment_time time,remaining integer)
language sql stable security definer set search_path=''
as $$ select * from public.carrollton_slots(p_start,p_end,60) $$;

create or replace function public.create_appointment(
  p_service_id uuid,p_guest_name text,p_guest_email text,p_guest_phone text,
  p_appointment_date date,p_appointment_time time,p_notes text default null)
returns public.appointments language plpgsql security definer set search_path=''
as $$
declare
  confirmation_id uuid;
  result public.appointments;
  minutes integer := case when p_notes like 'Session length: 90 minutes%' then 90
                          when p_notes like 'Session length: 2 hours%' then 120 else 60 end;
begin
  confirmation_id := public.reserve_carrollton(p_service_id,p_guest_name,p_guest_email,p_guest_phone,
    p_appointment_date,p_appointment_time,minutes,p_notes);
  select * into result from public.appointments where id=confirmation_id;
  return result;
end
$$;
