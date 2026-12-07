-- The owner confirmed Monday, Friday and Saturday, 10 AM to 9 PM Central.
-- Existing appointment records remain in place.
update public.business_hours
set is_open = weekday in (1, 5, 6),
    open_time = case when weekday in (1, 5, 6) then time '10:00' else null end,
    close_time = case when weekday in (1, 5, 6) then time '21:00' else null end,
    include_close_slot = false
where weekday between 0 and 6;
