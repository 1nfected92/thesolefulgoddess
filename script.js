'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
try{if(localStorage.getItem('solefulTheme')==='dark')document.body.classList.add('dark');}catch{}
const theme=$('.theme');const setTheme=()=>theme?.setAttribute('aria-pressed',String(document.body.classList.contains('dark')));setTheme();theme?.addEventListener('click',()=>{document.body.classList.toggle('dark');setTheme();try{localStorage.setItem('solefulTheme',document.body.classList.contains('dark')?'dark':'light')}catch{}});
const menu = $('.menu'), navigation = $('.nav-links');
function closeNavigation(restoreFocus = false) {
  navigation?.classList.remove('open');
  menu?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) menu?.focus();
}
menu?.addEventListener('click', () => {
  const open = navigation.classList.toggle('open');
  menu.setAttribute('aria-expanded', String(open));
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.defaultPrevented && navigation?.classList.contains('open') && !$('.lightbox[open]')) {
    closeNavigation(true);
  }
});
document.addEventListener('click', event => {
  if (!menu?.contains(event.target) && !navigation?.contains(event.target)) closeNavigation();
});
$$('.filter').forEach(b=>b.addEventListener('click',()=>{$$('.filter').forEach(x=>{x.classList.remove('active');x.setAttribute('aria-pressed','false')});b.classList.add('active');b.setAttribute('aria-pressed','true');$$('.card').forEach(c=>c.hidden=b.dataset.filter!=='all'&&c.dataset.category!==b.dataset.filter)}));
function spaFallback(text){
 const q=text.toLowerCase();
 if(q.includes('hour')||q.includes('open')||q.includes('when'))return 'Monday, Friday, and Saturday: 10 AM–9 PM. All times are Central.';
 if(q.includes('where')||q.includes('address')||q.includes('location'))return 'The Soleful Goddess is at 4425 Plano Pkwy, Suite 803, Carrollton, TX 75010.';
 if(q.includes('reflex'))return 'Reflexology is $100 for 60 minutes and focuses on pressure-point work for relaxation and whole-body balance.';
 if(q.includes('thai'))return 'Thai Massage is $100 for 60 minutes and combines assisted stretching, rhythmic compression, and mindful movement.';
 if(q.includes('sport'))return 'Sports Massage is available for active bodies. Please call (214) 307-4569 for current pricing and duration.';
 if(q.includes('full body'))return 'Full Body Massage is available for broad relaxation. Please call (214) 307-4569 for current pricing and duration.';
 if(q.includes('book')||q.includes('appoint')||q.includes('reserve')||q.includes('slot'))return 'You can choose a treatment and an open time on the live Booking page: https://1nfected92.github.io/thesolefulgoddess/booking.html';
 return 'I can help with The Soleful Goddess services, prices, hours, location, availability, and appointments. What would you like to know?';
}
// Show placeholders only for requests long enough to produce a visible wait.
window.solefulMotion = {
  loading(region, shape) {
    if (!region) return () => {};
    region.setAttribute('aria-busy', 'true');
    const placeholder = document.createElement('div');
    placeholder.className = 'skeleton skeleton-' + shape;
    placeholder.setAttribute('aria-hidden', 'true');
    const count = { cards: 4, calendar: 35, messages: 3, photo: 1 }[shape];
    for (let i = 0; i < count; i++) placeholder.append(document.createElement('span'));
    const timer = setTimeout(() => {
      region.classList.add('skeleton-active');
      region.inert = true;
      region.append(placeholder);
    }, 150);
    return () => {
      clearTimeout(timer);
      placeholder.remove();
      region.classList.remove('skeleton-active');
      region.inert = false;
      region.removeAttribute('aria-busy');
    };
  }
};

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const lightbox = $('.lightbox');
if (lightbox) {
  let galleryTrigger, photoRequest;
  const photo = lightbox.querySelector('img');
  const preview = $('.gallery-preview');
  const photoStatus = $('.gallery-photo-status');
  $('.gallery').addEventListener('click', event => {
    const button = event.target.closest('button[data-image]');
    if (!button) return;
    galleryTrigger = button;
    photoRequest?.abort();
    photoRequest = new AbortController();
    const {signal} = photoRequest;
    const finishLoading = window.solefulMotion.loading(preview, 'photo');
    photoStatus.textContent = '';
    photo.alt = button.querySelector('img').alt;
    photo.hidden = false;
    signal.addEventListener('abort', finishLoading, {once:true});
    photo.addEventListener('load', finishLoading, {once:true,signal});
    photo.addEventListener('error', () => {
      finishLoading();
      photo.hidden = true;
      photoStatus.textContent = 'This photo could not be loaded.';
    }, {once:true,signal});
    photo.src = button.dataset.image;
    lightbox.showModal();
  });
  lightbox.querySelector('.lightbox-close').addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', event => {
    if (event.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener('close', () => {
    photoRequest?.abort();
    galleryTrigger?.focus();
  });
}

if ('IntersectionObserver' in window && !reduceMotion.matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  }, {threshold:.08});
  $$('.split,.band-grid,.contact-grid,.location-section,.empty-reviews').forEach(section => {
    section.classList.add('reveal');
    observer.observe(section);
  });
}

document.addEventListener('click', event => {
  const target = event.target.closest('button,.button,.nav-links a,.mobile-booking');
  if (!target || target.disabled || reduceMotion.matches || target.closest('.gallery')) return;
  const rect = target.getBoundingClientRect();
  const ripple = document.createElement('span');
  ripple.className = 'ripple';
  ripple.setAttribute('aria-hidden', 'true');
  ripple.style.left = (event.detail ? event.clientX - rect.left : rect.width / 2) + 'px';
  ripple.style.top = (event.detail ? event.clientY - rect.top : rect.height / 2) + 'px';
  target.append(ripple);
  setTimeout(() => ripple.remove(), 620);
});
