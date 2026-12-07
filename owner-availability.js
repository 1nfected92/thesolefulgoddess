'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const tab = document.querySelector('[data-tab="availability"]');
  const status = byId('availabilityStatus');
  const tools = byId('availabilityTools');
  const signIn = byId('availabilitySignIn');
  const location = byId('availabilityLocation');
  const state = byId('availabilityState');
  const minutes = byId('availabilityMinutes');
  const spanish = document.documentElement.lang === 'es';
  const locale = spanish ? 'es-US' : 'en-US';
  const format = (time, dateStyle) => new Intl.DateTimeFormat(locale, {
    timeZone:'America/Chicago', timeStyle:'short', ...(dateStyle ? {dateStyle} : {})
  }).format(new Date(time));
  const labels = {break:'On break',massage:'In a massage',walk_in:'Walk-in appointment'};
  const show = message => { status.textContent = message; };
  let authorized = false;

  async function call(name, params) {
    const {client, email} = window.solefulOwnerAuth;
    const sb = await client();
    const {data:{session}} = await sb.auth.getSession();
    if (session?.user.email?.toLowerCase() !== email) throw new Error('Sign in to manage live availability.');
    const {data,error} = await sb.rpc(name, params);
    if (error) throw Error(error.message);
    return data;
  }

  function preview() {
    state.querySelector('[value=walk_in]').hidden = location.value !== 'carrollton';
    if (location.value !== 'carrollton' && state.value === 'walk_in') state.value = 'massage';
    byId('availabilityMinutesLabel').hidden = state.value === 'available';
    minutes.disabled = state.value === 'available';
    byId('availabilityEnd').textContent = Number(minutes.value) > 0
      ? (spanish ? 'Hasta las ' : 'Until ') + format(Date.now() + Number(minutes.value) * 60000) : '';
  }
  [location,state,minutes].forEach(field => field.addEventListener('input', preview));

  async function load() {
    const {client,email} = window.solefulOwnerAuth;
    const sb = await client();
    const {data:{session}} = await sb.auth.getSession();
    authorized = session?.user.email?.toLowerCase() === email;
    tools.hidden = !authorized;
    signIn.hidden = authorized;
    if (!authorized) return;
    const rows = await call('owner_veronica_blocks');
    if (!authorized) return;
    const list = byId('availabilityBlocks');
    list.replaceChildren();
    if (!rows.length) list.textContent = 'No active or scheduled blocks.';
    const now = Date.now();
    const active = rows.find(row => row.location === location.value && new Date(row.starts_at) <= now && new Date(row.ends_at)>now);
    byId('availabilityCurrent').textContent = active
      ? (spanish ? 'Bloqueada hasta las ' : 'Blocked until ') + format(active.ends_at)
      : (spanish ? 'Sin bloqueo manual activo.' : 'No active manual block.');
    for (const row of rows) {
      const item = document.createElement('article');
      item.className = 'owner-card';
      const label = document.createElement('h4');
      label.textContent = row.location === 'carrollton' ? 'Carrollton' : 'The NOW · Preston Forest';
      const detail = document.createElement('p');
      detail.textContent = labels[row.state];
      const times = document.createElement('p');
      times.textContent = format(row.starts_at,'medium') + ' – ' + format(row.ends_at);
      item.append(label,detail,times);
      if (row.location === 'preston_forest' && new Date(row.starts_at)>now) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'button ghost';
        button.textContent = 'Remove scheduled block';
        button.addEventListener('click', async () => {
          button.disabled = true;
          try { await call('cancel_scheduled_veronica_block',{p_id:row.id}); await load(); }
          catch (error) { show(error.message); button.disabled = false; }
        });
        item.append(button);
      }
      list.append(item);
    }
  }

  async function save(event, rpc, params) {
    event.preventDefault();
    const submit = event.currentTarget.querySelector('[type=submit]');
    submit.disabled = true;
    submit.setAttribute('aria-busy','true');
    try {
      const end = await call(rpc,params);
      show(end ? (spanish ? 'Bloqueo guardado hasta las ' : 'Block saved until ') + format(end,'medium') : 'Manual block cleared.');
      await load();
    } catch (error) { show(error.message); }
    finally { submit.disabled = false; submit.removeAttribute('aria-busy'); }
  }

  byId('availabilityNow').addEventListener('submit',event => save(event,'set_veronica_availability',{
    p_location:location.value,p_state:state.value,p_minutes:state.value==='available'?null:Number(minutes.value)
  }));
  byId('availabilityFuture').addEventListener('submit',event => save(event,'schedule_veronica_block',{
    p_location:'preston_forest',p_day:byId('futureDate').value,p_time:byId('futureTime').value,
    p_minutes:Number(byId('futureMinutes').value),p_state:byId('futureState').value
  }));
  signIn.addEventListener('click',async () => {
    signIn.disabled = true;
    signIn.setAttribute('aria-busy','true');
    try {
      await window.solefulOwnerAuth.sendLink('availability');
      show('Check the owner email for the access link.');
    } catch { show('The access link could not be sent. Please try again.'); }
    finally { signIn.disabled=false; signIn.removeAttribute('aria-busy'); }
  });
  const reload = () => load().catch(error => show(error.message));
  tab.addEventListener('click',reload);
  location.addEventListener('change',reload);
  document.addEventListener('soleful-owner-signed-out',() => {
    authorized=false;
    tools.hidden=true;
    signIn.hidden=false;
    byId('availabilityBlocks').replaceChildren();
    show('');
  });
  preview();
  if (new URLSearchParams(window.location.search).has('availability')) tab.click();
})();
