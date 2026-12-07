(() => {
  'use strict';
  if (window.top !== window || !['www.newsdropisleofwight.co.uk', 'newsdropisleofwight.co.uk'].includes(location.hostname)) return;

  const id = 'G-PBLJCSD6PZ';
  const key = 'newsdrop-analytics-choice-v1';
  const off = 'ga-disable-' + id;
  const lifetime = 180 * 24 * 60 * 60;
  const adsOff = {ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
  let tag;
  let active = false;
  let state = readChoice();
  let timer;

  function readChoice() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && ['allow','decline'].includes(saved.choice) && saved.expires > Date.now()) return saved;
    } catch { /* Block tracking when storage is inaccessible. */ }
    return null;
  }

  function cleanLocation(value, externalOriginOnly = false) {
    if (!value) return '';
    try {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol)) return '';
      return url.origin + (externalOriginOnly && url.origin !== location.origin ? '/' : url.pathname);
    } catch { return ''; }
  }

  function enable() {
    if (active) return;
    // A previously disabled tag is dropped on reload rather than initialised twice.
    if (tag) { location.reload(); return; }
    active = true;
    window[off] = false;
    window.dataLayer = window.dataLayer || [];
    function gtag(){ window.dataLayer.push(arguments); }
    const page = location.origin + (location.pathname === '/index.html' ? '/' : location.pathname);
    gtag('consent','default',{...adsOff,analytics_storage:'denied'});
    gtag('consent','update',{...adsOff,analytics_storage:'granted'});
    // Set the clean URL before the tag can produce its automatic page view.
    gtag('set',{page_location:page,page_referrer:cleanLocation(document.referrer,true),
      allow_google_signals:false,allow_ad_personalization_signals:false,
      cookie_domain:'none',cookie_expires:lifetime,cookie_update:false});
    gtag('js', new Date());
    gtag('config', id, {
      send_page_view:true,
      allow_google_signals:false, allow_ad_personalization_signals:false,
      cookie_domain:'none', cookie_expires:lifetime, cookie_update:false,
      page_location:page, page_referrer:cleanLocation(document.referrer,true)
    });
    tag = document.createElement('script');
    tag.async = true;
    tag.referrerPolicy = 'no-referrer';
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.append(tag);
  }

  function disable(clear = false) {
    window[off] = true;
    if (active) { tag?.remove(); active = false; }
    if (!clear) return;
    for (const name of ['_ga', '_ga_' + id.slice(2)]) {
      const expired = name + '=; Max-Age=0; Path=/; SameSite=Lax; Secure';
      document.cookie = expired;
      document.cookie = expired + '; Domain=' + location.hostname;
      if (location.hostname !== 'newsdropisleofwight.co.uk') {
        document.cookie = expired + '; Domain=newsdropisleofwight.co.uk';
      }
    }
  }

  // Same-origin controls and notice, even if Google is blocked or unavailable.
  const panel = document.createElement('section');
  panel.className = 'nd-analytics-panel';
  panel.id = 'nd-analytics-panel';
  panel.setAttribute('aria-labelledby','nd-analytics-title');
  panel.innerHTML = '<h2 id="nd-analytics-title" tabindex="-1">Optional analytics</h2>' +
    '<p>Allow Google Analytics cookies to help News Drop see which pages people read and how they found us? The site works either way. <a href="/privacy.html">Privacy and cookies</a></p>' +
    '<div class="nd-analytics-actions"><button type="button" data-choice="allow">Allow analytics</button><button type="button" data-choice="decline">Decline analytics</button></div>';
  const bar = document.createElement('div');
  bar.className = 'nd-analytics-bar';
  bar.innerHTML = '<a href="/privacy.html">Privacy and cookies</a><button type="button" aria-controls="nd-analytics-panel" aria-expanded="false">Analytics settings</button><span role="status"></span>';
  const button = bar.querySelector('button');
  const status = bar.querySelector('[role="status"]');
  document.body.append(bar,panel);

  function show(visible, focus = false) {
    if (visible) {
      // Keep the opt-in non-modal and leave room at the bottom of the page.
      panel.hidden = false;
      document.documentElement.classList.add('nd-analytics-open');
      document.documentElement.style.setProperty('--nd-analytics-height', panel.offsetHeight + 'px');
    } else {
      panel.hidden = true;
      document.documentElement.classList.remove('nd-analytics-open');
    }
    button.setAttribute('aria-expanded',String(visible));
    if (visible && focus) panel.querySelector('h2').focus();
  }

  function apply(clear = false) {
    if (state?.choice === 'allow') enable();
    else disable(clear || Boolean(tag));
    clearTimeout(timer);
    if (state?.choice === 'allow') timer = setTimeout(() => {
      state = readChoice();
      apply(true);
      if (!state) show(true);
    }, Math.min(Math.max(1,state.expires-Date.now()),2147483647));
  }

  button.addEventListener('click', () => show(panel.hidden,panel.hidden));
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    show(false);
    button.focus({preventScroll:true});
  });
  panel.querySelectorAll('button').forEach(control => control.addEventListener('click', () => {
    const choice = control.dataset.choice;
    const saved = {choice,expires:Date.now()+lifetime*1000};
    try { localStorage.setItem(key,JSON.stringify(saved)); state = saved; }
    catch { state = null; }
    apply(choice === 'decline');
    show(false);
    status.textContent = state?.choice === 'allow' ? 'Analytics enabled.' : 'Analytics off.';
    button.focus({preventScroll:true});
  }));
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    state = readChoice();
    apply(true);
    show(!state);
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    state = readChoice();
    apply(!state);
    show(!state);
  });
  window.addEventListener('resize', () => { if (!panel.hidden) show(true); });
  apply(!state);
  show(!state);
})();
