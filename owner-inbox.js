'use strict';
(() => {
  const section = document.getElementById('ownerInbox');
  const status = document.getElementById('inboxStatus');
  const messages = document.getElementById('inboxMessages');
  const refresh = document.getElementById('inboxRefresh');
  const { client, email } = window.solefulOwnerAuth;
  let loadNumber = 0;
  let finishLoading = () => {};

  function lock() {
    loadNumber++;
    finishLoading();
    messages.replaceChildren();
    status.textContent = '';
    refresh.hidden = true;
  }

  async function readInbox() {
    const attempt = ++loadNumber;
    finishLoading();
    const finish = window.solefulMotion.loading(messages, 'messages');
    finishLoading = finish;
    try {
      const sb = await client();
      const {data: {session}} = await sb.auth.getSession();
      if (attempt !== loadNumber) return;
      if (!session || session.user.email?.toLowerCase() !== email) {
        lock();
        return;
      }
      refresh.hidden = false;
      status.textContent = 'Loading messages…';
      const {data, error} = await sb.from('contact_messages')
        .select('id,created_at,name,email,message')
        .order('created_at', {ascending:false})
        .order('id')
        .limit(50);
      if (attempt !== loadNumber) return;
      if (error) throw error;
      messages.replaceChildren(...data.map(message => {
        const card = document.createElement('article');
        card.className = 'owner-card';
        const name = document.createElement('h3');
        name.textContent = message.name;
        const meta = document.createElement('p');
        const date = new Date(message.created_at).toLocaleString(document.documentElement.lang === 'es' ? 'es-US' : 'en-US', {timeZone:'America/Chicago',dateStyle:'medium',timeStyle:'short'});
        meta.textContent = message.email + ' · ' + date;
        const body = document.createElement('p');
        body.textContent = message.message;
        card.dataset.noTranslate = '';
        card.append(name, meta, body);
        return card;
      }));
      status.textContent = data.length ? 'Showing up to 50 recent messages.' : 'No contact messages yet.';
    } catch {
      if (attempt === loadNumber) status.textContent = 'The inbox is unavailable. Please try again.';
    } finally {
      if (attempt === loadNumber) finish();
    }
  }

  refresh.addEventListener('click', readInbox);
  const tab = document.querySelector('[data-tab="inbox"]');
  tab.addEventListener('click', readInbox);
  window.solefulOwnerAuth.ready.then(sb => {
    if (sb && new URLSearchParams(location.search).has('inbox')) tab.click();
  });
})();
