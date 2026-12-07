'use strict';
(() => {
  const query = new URLSearchParams(location.search);
  const requested = query.get('lang');
  let stored;
  try { stored = localStorage.getItem('soleful-language'); } catch {}
  const spanish = (requested || stored) === 'es';
  const language = spanish ? 'es' : 'en';
  document.documentElement.lang = language;
  try { localStorage.setItem('soleful-language', language); } catch {}

  const dictionary = window.solefulSpanish || {};
  const translate = text => spanish && Object.hasOwn(dictionary, text) ? dictionary[text] : text;
  window.solefulLanguage = { spanish, translate };
  const toggle = document.querySelector('.language-toggle');
  if (toggle) {
    toggle.textContent = spanish ? 'EN' : 'ES';
    toggle.lang = spanish ? 'en' : 'es';
    toggle.setAttribute('aria-label', spanish ? 'View site in English' : 'Ver sitio en español');
    toggle.addEventListener('click', () => {
      const url = new URL(location.href);
      url.searchParams.set('lang', spanish ? 'en' : 'es');
      location.assign(url);
    });
  }
  if (!spanish) return;

  const attributes = ['aria-label', 'alt', 'placeholder'];
  function localize(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const original = node.data.trim();
      const translated = translate(original);
      if (translated !== original) {
        const option = node.parentElement;
        if (option?.matches('option:not([value])')) option.value = option.value;
        node.data = node.data.replace(original, translated);
      }
    } else if (node.nodeType === Node.ELEMENT_NODE && !node.matches('script, style, [lang="en"], [data-no-translate]')) {
      for (const attribute of attributes) {
        const original = node.getAttribute(attribute);
        const translated = translate(original);
        if (translated !== original) node.setAttribute(attribute, translated);
      }
      node.childNodes.forEach(localize);
    }
  }
  document.title = translate(document.title);
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = translate(description.content);
  localize(document.body);
  const observer = new MutationObserver(records => {
    for (const record of records) {
      const element = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      if (element?.closest('[lang="en"], [data-no-translate], script, style')) continue;
      if (record.type === 'childList') record.addedNodes.forEach(localize);
      else localize(record.target);
    }
  });
  observer.observe(document.body, { subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attributes });
})();
