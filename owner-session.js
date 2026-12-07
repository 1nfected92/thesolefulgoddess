'use strict';
(() => {
  const email = 'mcastro@thesolefulgoddess.com';
  const form = document.getElementById('ownerLogin');
  const status = document.getElementById('ownerLoginStatus');
  const dashboard = document.getElementById('dashboard');
  const logout = document.getElementById('ownerLogout');
  const {url,publishableKey} = window.SOLEFUL_SUPABASE;
  const sb = window.supabase?.createClient(url,publishableKey,{
    auth:{storageKey:'soleful-owner-live-session'}
  });
  const loginCard = document.getElementById('ownerLoginCard');
  function display(session) {
    const authorized = session?.user.email?.toLowerCase() === email;
    loginCard.hidden = authorized;
    dashboard.hidden = !authorized;
    return authorized;
  }
  const ready = (async () => {
    if (!sb) {
      status.textContent = 'The sign-in service could not load. Reload and try again.';
      return null;
    }
    const {data,error} = await sb.auth.getSession();
    return !error && display(data.session) ? sb : null;
  })().catch(() => {
    status.textContent = 'The sign-in service could not load. Reload and try again.';
    return null;
  });
  window.solefulOwnerAuth = {client:async()=>sb,email,ready};

  form.addEventListener('submit',async event => {
    event.preventDefault();
    if (!sb) return;
    const button=form.querySelector('button');
    const fields=new FormData(form);
    button.disabled = true;
    try {
      if (fields.get('username').trim().toLowerCase() !== 'admin') {
        status.textContent = 'Check your username and password.';
        return;
      }
      const {data,error} = await sb.auth.signInWithPassword({email,password:fields.get('password')});
      if (error || data.session?.user.email?.toLowerCase() !== email) {
        status.textContent = 'Check your username and password.';
        return;
      }
      form.reset();
      window.location.reload();
    } catch {
      status.textContent = 'The sign-in service could not load. Reload and try again.';
    } finally { button.disabled = false; }
  });
  if (sb) ready.then(client => {
    status.textContent = '';
    form.hidden = Boolean(client);
  });
  logout.addEventListener('click',async () => {
    const {error}=await sb.auth.signOut({scope:'local'});
    if(error) {
      document.getElementById('ownerSessionStatus').textContent='Could not sign out. Please try again.';
      return;
    }
    window.location.assign('dashboard.html');
  });
  sb?.auth.onAuthStateChange((event,session)=>{
    if(event==='SIGNED_OUT') {
      display(null);
      window.location.assign('dashboard.html');
    } else if (event==='TOKEN_REFRESHED' && !display(session)) {
      window.location.assign('dashboard.html');
    }
  });
})();
