'use strict';
(async () => {
  const {url,publishableKey} = window.SOLEFUL_SUPABASE;
  const gallery = document.querySelector('.gallery');
  if (!gallery) return;
  try {
    const response = await fetch(url+'/rest/v1/gallery_items?select=public_url,alt_text&order=sort_order.asc,created_at.asc&limit=60',{
      headers:{apikey:publishableKey},signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) return;
    for (const item of await response.json()) {
      const imageURL = new URL(item.public_url, url);
      if (imageURL.origin !== url || !imageURL.pathname.startsWith('/storage/v1/object/public/site-media/')) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.image = imageURL.href;
      const image = document.createElement('img');
      image.src = imageURL.href;
      image.alt = item.alt_text || 'The Soleful Goddess';
      image.loading = 'lazy';
      image.decoding = 'async';
      button.append(image);
      gallery.append(button);
    }
  } catch {
    // The bundled photos remain available when Supabase cannot be reached.
  }
})();
