'use strict';
(() => {
  const section = document.getElementById('ownerInbox');
  const status = document.getElementById('inboxStatus');
  const messages = document.getElementById('inboxMessages');
  const signIn = document.getElementById('inboxSignIn');
  const refresh = document.getElementById('inboxRefresh');
  const signOut = document.getElementById('inboxSignOut');
  const email = 'mcastro@thesolefulgoddess.com';
  let clientPromise;
  let loadNumber = 0;
  let finishLoading = () => {};

  function client() {
    clientPromise ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.0/dist/umd/supabase.min.js';
      script.onload = () => {
        try {
          const {url, publishableKey} = window.SOLEFUL_SUPABASE;
          const instance = window.supabase.createClient(url, publishableKey, {
            auth: { storageKey: 'soleful-private-inbox' }
          });
          instance.auth.onAuthStateChange(event => {
            if (event === 'SIGNED_OUT') { lock(); document.dispatchEvent(new Event('soleful-owner-signed-out')); }
          });
          resolve(instance);
        } catch (error) { reject(error); }
      };
      script.onerror = reject;
      document.head.append(script);
    }).catch(error => {
      clientPromise = undefined;
      throw error;
    });
    return clientPromise;
  }

  function lock() {
    loadNumber++;
    finishLoading();
    messages.replaceChildren();
    status.textContent = '';
    signIn.hidden = false;
    refresh.hidden = true;
    signOut.hidden = true;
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
      signIn.hidden = true;
      refresh.hidden = false;
      signOut.hidden = false;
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

  async function sendLink(destination) {
    const sb = await client();
    const redirect = new URL('dashboard.html', location.href);
    redirect.searchParams.set(destination, '1');
    redirect.searchParams.set('lang', document.documentElement.lang);
    const {error} = await sb.auth.signInWithOtp({email, options:{shouldCreateUser:false,emailRedirectTo:redirect.href}});
    if (error) throw error;
  }

  window.solefulOwnerAuth = { client, email, sendLink };
  signIn.addEventListener('click', async () => {
    signIn.disabled = true;
    signIn.setAttribute('aria-busy', 'true');
    try {
      await sendLink('inbox');
      status.textContent = 'Check the owner email for the access link.';
    } catch {
      status.textContent = 'The access link could not be sent. Please try again.';
    } finally {
      signIn.disabled = false;
      signIn.removeAttribute('aria-busy');
    }
  });
  refresh.addEventListener('click', readInbox);
  signOut.addEventListener('click', async () => {
    lock();
    try {
      const {error} = await (await client()).auth.signOut({scope:'local'});
      if (error) throw error;
    } catch {
      status.textContent = 'The session could not be closed. Please try again.';
      signOut.hidden = false;
    }
  });

  const tab = document.querySelector('[data-tab="inbox"]');
  tab.addEventListener('click', readInbox);
  const query = new URLSearchParams(location.search);
  if (!query.has('availability') && (query.has('inbox') || /(?:access_token|error_description)=/.test(location.hash))) tab.click();
})();
