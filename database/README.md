# Live booking database

Supabase project: `the-soleful-goddess`.

The public site reads active services and available starts from Supabase. In Carrollton,
`carrollton_slot_options` reports the longest session that fits at each start.
`reserve_carrollton` validates the chosen duration and stores the price calculated
from the duration. A date-level lock serializes appointment and manual-block writes.
A trigger rejects overlaps and enforces the daily capacity of six requests,
confirmed appointments, or walk-ins. Existing bookings retain their original
start and status. Where legacy notes lacked a duration, the migration uses 60 minutes.

Carrollton works Monday, Friday, and Saturday from 10 AM to 9 PM Central.
The Preston Forest calendar shows Veronica's working hours and anonymous busy
intervals only. Appointment requests there go to the boutique. The dashboard's
live availability tab uses the existing owner email sign-in to set current status,
schedule boutique blocks, or remove a future block. Public calendars refresh every
15 seconds while visible.

The `soleful-assistant` Supabase Edge Function is a deterministic, spa-only assistant. It answers predefined questions about services, prices, hours, location, preparation, and policies; reads live availability from Supabase; and submits appointment requests through the validated database function. It has no OpenAI API dependency, no AI secret, and no external provider dependency.

Never place service-role keys, database passwords, or customer records in this public GitHub repository.

## Contact messages

The contact form inserts messages through the Supabase Data API. The
`contact_messages` migration grants visitors insert access to the three form
fields only. The authenticated owner address is the sole reader under RLS.

The dashboard opens as a local demo. Its Messages tab uses a separate Supabase
Auth session and emails an access link to the existing owner account. In
Supabase Auth URL Configuration, allow
`https://1nfected92.github.io/thesolefulgoddess/dashboard.html**`
as a redirect destination. Configure the owner mailbox and email delivery in
Supabase Auth before handing off the inbox.
