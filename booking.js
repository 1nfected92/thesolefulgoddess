'use strict';
(async () => {
  const spanish = window.solefulLanguage?.spanish;
  const locale = spanish ? 'es-US' : 'en-US';
  const openLabel = count => spanish ? (count === 1 ? '1 disponible' : count + ' disponibles') : count + ' open';
  const cfg = window.SOLEFUL_SUPABASE;
  const $ = id => document.getElementById(id);
  const headers = { apikey: cfg.publishableKey, Authorization: `Bearer ${cfg.publishableKey}`, 'Content-Type': 'application/json' };
  let services = [], slots = [], month, selected = '', time = '', submitting = false;
  const fallbackServices = [
    {id:'702525d0-bc94-4dfe-9a01-5eb91d2683dd',name:'The Soleful Signature',description:'Customized full-body blend with complimentary hot stones, hot towels, and aromatherapy.',price_cents:10000,duration_minutes:60,bookable:true,active:true},
    {id:'3fb48b73-7a23-4614-931a-53a2714e62b4',name:'The Soleful Focus',description:'Grounding reflexology centered on the feet.',price_cents:10000,duration_minutes:60,bookable:true,active:true},
    {id:'8d742eee-2027-4416-a668-1087c0f244f9',name:'The Soleful Restore',description:'Focused deep tissue work for chronic tension and restriction.',price_cents:10000,duration_minutes:60,bookable:true,active:true},
    {id:'4c3d3977-a8a8-4cb4-9b27-f4aace30582c',name:'The Soulful Flow',description:'Licensed barefoot massage therapy with shiatsu-based bodywork and assisted stretching.',price_cents:10000,duration_minutes:60,bookable:true,active:true}
  ];
  const today = () => { const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); const v={}; parts.forEach(p=>{if(p.type!=='literal')v[p.type]=p.value}); return `${v.year}-${v.month}-${v.day}`; };
  const labelDate = d => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale,{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'});
  const labelTime = t => { const [h,m] = t.slice(0,5).split(':'); return `${(+h%12)||12}:${m} ${+h>=12?'PM':'AM'}`; };
  const get = async path => { const r=await fetch(`${cfg.url}${path}`,{headers,signal:AbortSignal.timeout(12000)}); if(!r.ok) throw Error(await r.text()); return r.json(); };
  const post = async (path,body) => { const r=await fetch(`${cfg.url}${path}`,{method:'POST',headers,body:JSON.stringify(body),...(path.endsWith('available_slots')?{signal:AbortSignal.timeout(12000)}:{})}); if(!r.ok) throw Error(await r.text()); return r.json(); };
  const node = (tag,text,cls) => { const n=document.createElement(tag); if(text)n.textContent=text; if(cls)n.className=cls; return n; };
  function fillServices() {
    const select = $('service');
    select.replaceChildren();
    services.forEach(service => {
      const option = node('option', service.name);
      option.value = service.id;
      select.append(option);
    });
    const query = new URLSearchParams(location.search);
    const requestedId = query.get('service_id');
    const requestedName = query.get('service');
    const match = services.find(service => requestedId ? service.id === requestedId : service.name === requestedName);
    if (match) {
      select.value = match.id;
    } else if (requestedId || requestedName) {
      select.selectedIndex = -1;
      $('serviceStatus').textContent = 'This treatment could not be selected. Choose an available treatment or call the spa.';
    }
  }
  function available(d){ return slots.filter(s=>s.appointment_date===d); }
  function draw(){
    $('calendarMonth').textContent=month.toLocaleDateString(locale,{month:'long',year:'numeric',timeZone:'UTC'});
    const grid=$('calendarGrid');grid.replaceChildren();['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(x=>grid.append(node('span',x,'weekday')));
    for(let i=0;i<month.getUTCDay();i++)grid.append(node('span'));
    const days=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0)).getUTCDate();
    for(let i=1;i<=days;i++){
      const d=month.toISOString().slice(0,7)+'-'+String(i).padStart(2,'0'), past=d<today(), count=available(d).length;
      const b=node('button',null,`calendar-day availability-${count}${selected===d?' selected':''}`);b.type='button';b.disabled=past||!count;b.setAttribute('aria-label',`${labelDate(d)}, ${past?(spanish?'fecha pasada':'past date'):openLabel(count)}`);b.setAttribute('aria-pressed',String(selected===d));
      b.append(node('span',String(i)),node('small',past?'Past':openLabel(count)));b.onclick=()=>{selected=d;time='';draw();drawSlots();grid.querySelector('[aria-pressed=true]')?.focus();};grid.append(b);
    }
  }
  function drawSlots(){
    $('selectedDate').textContent=selected?labelDate(selected):'2. Choose a date'; const area=$('availableSlots');area.replaceChildren();
    const day=available(selected); if(!selected)area.append(node('p','Select a colored date on the calendar.')); else if(!day.length)area.append(node('p','No open times on this date. Please choose another day.'));
    day.forEach(s=>{const b=node('button',labelTime(s.appointment_time),'slot'+(time===s.appointment_time?' selected':''));b.type='button';b.setAttribute('aria-pressed',String(time===s.appointment_time));b.onclick=()=>{time=s.appointment_time;drawSlots();area.querySelector('[aria-pressed=true]')?.focus();};area.append(b);});
    const service=services.find(s=>s.id===$('service').value), duration=$('duration')?.value||'60', price=duration==='60'?'$100':duration==='90'?'$150':'$200', durationLabel=duration==='120'?(spanish?'2 horas':'2 hours'):`${duration} ${spanish?'minutos':'minutes'}`;$('bookingSummary').textContent=service&&selected&&time?`${service.name} · ${durationLabel} · ${price} · ${labelDate(selected)} · ${labelTime(time)} ${spanish?'hora de Dallas':'Dallas time'}`:'Choose a treatment, date, and open time to continue.';$('reserveButton').disabled=submitting||!(service&&selected&&time);
  }
  function loadMonth(){ draw(); }
  const finishLoading = window.solefulMotion.loading($('calendarGrid'), 'calendar');
  try {
    try { services=await get('/rest/v1/services?active=eq.true&select=id,name,description,price_cents,duration_minutes,bookable,active&order=name'); } catch { services=fallbackServices; }
    if(!Array.isArray(services))services=fallbackServices;
    services = services.filter(service => service.active !== false && service.bookable === true);
    fillServices();
    if (!services.length) {
      $('serviceStatus').textContent = 'No treatments are available for online booking. Please call (214) 307-4569.';
      $('calendarMonth').textContent = 'Online booking unavailable';
      return;
    }
    const start=today(), end=new Date(`${start}T12:00:00Z`); end.setUTCDate(end.getUTCDate()+90);
    slots=await post('/rest/v1/rpc/available_slots',{p_start:start,p_end:end.toISOString().slice(0,10)});
    month=new Date(`${start.slice(0,7)}-01T12:00:00Z`); draw();drawSlots();
    $('service').onchange=()=>{ $('serviceStatus').textContent=''; drawSlots(); }; if($('duration')) $('duration').onchange=drawSlots;
    $('previousMonth').onclick=()=>{month=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()-1,1,12));loadMonth();};
    $('nextMonth').onclick=()=>{month=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,1,12));loadMonth();};
    $('reservationForm').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const service = services.find(item => item.id === $('service').value);
      if (submitting || !selected || !time || !service || !form.reportValidity()) return;

      const date = selected, requestedTime = time;
      const status = $('reservationStatus');
      const duration = $('duration')?.value || '60';
      const durationLabel = duration === '120' ? '2 hours' : duration + ' minutes';
      const price = duration === '90' ? '$150' : duration === '120' ? '$200' : '$100';
      const notes = $('guestNotes').value;
      const fields = [...form.elements].filter(field => !field.disabled);
      const removeRequestedSlot = () => {
        slots = slots.filter(slot => slot.appointment_date !== date || slot.appointment_time !== requestedTime);
        if (selected === date && time === requestedTime) time = '';
      };

      submitting = true;
      $('reserveButton').setAttribute('aria-busy', 'true');
      fields.forEach(field => { field.disabled = true; });
      status.dataset.feedback = 'pending';
      status.textContent = 'Sending your appointment request…';
      try {
        const result = await post('/rest/v1/rpc/create_appointment', {
          p_service_id: service.id,
          p_guest_name: $('guestName').value,
          p_guest_email: $('guestEmail').value,
          p_guest_phone: $('guestPhone').value,
          p_appointment_date: date,
          p_appointment_time: requestedTime,
          p_notes: `Session length: ${durationLabel} · Price: ${price}${notes ? ' · ' + notes : ''}`
        });
        const confirmationId = result?.id || result?.[0]?.id;
        status.dataset.feedback = 'success';
        status.textContent = spanish
          ? `Solicitud recibida.${confirmationId ? ' Código: ' + confirmationId + '.' : ''} El spa se pondrá en contacto contigo para confirmar.`
          : `Request received.${confirmationId ? ' Confirmation ID: ' + confirmationId + '.' : ''} The spa will contact you to confirm.`;
        removeRequestedSlot();
        form.reset();
      } catch (error) {
        if (error.message.includes('taken')) {
          removeRequestedSlot();
          status.dataset.feedback = 'error';
          status.textContent = 'That slot was just taken. Choose another time.';
        } else if (error.message.includes('daily booking limit')) {
          slots = slots.filter(slot => slot.appointment_date !== date);
          if (selected === date) time = '';
          status.dataset.feedback = 'error';
          status.textContent = 'This day is fully booked. Choose another date.';
        } else {
          status.dataset.feedback = 'error';
          status.textContent = 'The request could not be saved. Please call (214) 307-4569.';
        }
      } finally {
        submitting = false;
        $('reserveButton').removeAttribute('aria-busy');
        fields.forEach(field => { field.disabled = false; });
        draw();
        drawSlots();
      }
    };
  } catch(err) { $('calendarError').textContent='The live booking calendar could not connect. Please call (214) 307-4569.'; $('calendarMonth').textContent='Calendar unavailable'; } finally { finishLoading(); }
})();
