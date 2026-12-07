'use strict';
(() => {
  const form = document.getElementById('contactForm');
  const status = document.getElementById('contactSuccess');
  const button = form.querySelector('button[type="submit"]');
  const {url, publishableKey} = window.SOLEFUL_SUPABASE;
  let sending = false;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !form.reportValidity()) return;
    const fields = new FormData(form);
    const message = Object.fromEntries(['name', 'email', 'message'].map(key => [key, fields.get(key).trim()]));
    if (Object.values(message).some(value => !value)) {
      status.dataset.feedback = 'error';
      status.textContent = 'Please fill in all fields.';
      return;
    }
    sending = true;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    status.dataset.feedback = 'pending';
    status.textContent = 'Sending your message…';
    try {
      const response = await fetch(url + '/rest/v1/contact_messages', {
        method: 'POST',
        headers: { apikey: publishableKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw new Error('Contact request failed');
      form.reset();
      status.dataset.feedback = 'success';
      status.textContent = 'Message sent. The spa will get back to you.';
    } catch {
      status.dataset.feedback = 'error';
      status.textContent = 'Your message could not be sent. Please try again or email info@thesolefulgoddess.com.';
    } finally {
      sending = false;
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  });
})();
