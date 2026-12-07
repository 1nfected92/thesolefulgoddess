# Live booking database

Supabase project: `the-soleful-goddess`.

The public site reads active services and open appointment slots from Supabase. The `appointments` table is protected by Row Level Security: visitors cannot list or directly insert appointment records. Public requests go through the validated `create_appointment` database function, which uses a unique partial index to prevent two requests from taking the same slot.

The `available_slots` function uses business hours in Central time. Carrollton is open Monday, Friday, and Saturday from 10 AM to 9 PM. It omits occupied times and dates with six active requests or confirmed appointments. A database trigger enforces the same daily limit when a reservation is submitted.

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
