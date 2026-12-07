'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const date = byId('boutiqueDate');
  const status = byId('boutiqueStatus');
  const blocks = byId('boutiqueBlocks');
  const dialog = byId('boutiqueDialog');
  const spanish = document.documentElement.lang === 'es';
  const locale = spanish ? 'es-US' : 'en-US';
  const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const display = value => new Intl.DateTimeFormat(locale,{timeZone:'America/Chicago',timeStyle:'short'}).format(new Date(value));
  const {url,publishableKey} = window.SOLEFUL_SUPABASE;
  let revision = 0, previous;
  async function call(name, body) {
    const response = await fetch(url+'/rest/v1/rpc/'+name,{
      method:'POST',headers:{apikey:publishableKey,'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) throw Error();
    return response.json();
  }

  function render(day, busy) {
    blocks.replaceChildren();
    if (!day) {
      status.textContent='Veronica is outside her boutique hours on this date.';
      return;
    }
    status.textContent = (spanish ? 'Horario de Veronica: ' : 'Veronica’s hours: ') + display(day.opens_at)+' – '+display(day.closes_at);
    for (const block of busy) {
      const button = document.createElement('button');
      button.type='button';
      button.className='button ghost';
      button.textContent=(spanish?'Ocupada: ':'Unavailable: ')+display(block.starts_at)+' – '+display(block.ends_at);
      button.addEventListener('click',()=>{
        const remaining=Math.ceil((new Date(block.ends_at)-Math.max(Date.now(),new Date(block.starts_at)))/60000);
        byId('boutiqueDialogTime').textContent = remaining <= 0
          ? (spanish?'Este bloqueo ya terminó. Llama para confirmar.':'This block has ended. Call to confirm.')
          : spanish ? `Ocupada durante ${remaining} min, hasta las ${display(block.ends_at)}. Llama para solicitar una cita con Veronica.`
                    : `Unavailable for ${remaining} min, until ${display(block.ends_at)}. Call to ask for an appointment with Veronica.`;
        dialog.showModal();
      });
      blocks.append(button);
    }
    if (!busy.length) blocks.textContent='No blocks are listed. Call the boutique to confirm availability.';
  }

  async function refresh() {
    const picked = date.value;
    if(!picked || picked<date.min || picked>date.max) return;
    const id=++revision;
    try {
      const [days,busy]=await Promise.all([
        call('veronica_public_days',{p_location:'preston_forest',p_start:picked,p_end:picked}),
        call('veronica_public_blocks',{p_location:'preston_forest',p_day:picked})
      ]);
      if(id!==revision)return;
      const active=busy.filter(item=>Date.parse(item.ends_at)>Date.now());
      const snapshot=JSON.stringify([picked,days,active]);
      if(snapshot===previous)return;
      previous=snapshot;
      render(days[0],active);
    } catch {
      if(id!==revision)return;
      previous=undefined;
      blocks.replaceChildren();
      status.textContent='The boutique calendar is unavailable. Call the boutique to confirm.';
    }
  }

  date.value=date.min=today();
  const max=new Date(date.min+'T12:00:00Z');
  max.setUTCDate(max.getUTCDate()+90);
  date.max=max.toISOString().slice(0,10);
  date.addEventListener('change',()=>{
    blocks.replaceChildren();
    status.textContent='Loading calendar…';
    refresh();
  });
  const section=byId('boutiqueCalendar');
  const observer=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting))return;
    observer.disconnect();
    refresh();
    setInterval(()=>{if(!document.hidden && !dialog.open) refresh();},15000);
  });
  observer.observe(section);
})();
