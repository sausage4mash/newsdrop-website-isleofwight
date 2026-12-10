(() => {
  'use strict';
  if (window.top !== window || location.hostname !== 'www.newsdropisleofwight.co.uk') return;
  if (window.newsdropBasicCountsReady) return;
  window.newsdropBasicCountsReady = true;

  const key = 'newsdrop-basic-counts-v1';
  const oldKey = 'newsdrop-analytics-choice-v1';
  const preferences = location.pathname === '/privacy.html';
  let tag = null;
  let off = true;

  // Disable the retired GA stream and clear its legacy cookies, not other site data.
  window['ga-disable-G-PBLJCSD6PZ'] = true;
  for (const name of ['_ga', '_ga_PBLJCSD6PZ']) {
    if (!document.cookie.split(/;\s*/).some(cookie => cookie.startsWith(name + '='))) continue;
    const expired = name + '=; Max-Age=0; Path=/; SameSite=Lax; Secure';
    document.cookie = expired;
    document.cookie = expired + '; Domain=' + location.hostname;
    document.cookie = expired + '; Domain=newsdropisleofwight.co.uk';
  }

  function allowed() {
    try {
      const choice = localStorage.getItem(key);
      if (choice === 'off') return false;
      if (choice === 'on') return true;
      const old = JSON.parse(localStorage.getItem(oldKey));
      if (old?.choice === 'decline' && old.expires > Date.now()) {
        try { localStorage.setItem(key, 'off'); } catch {}
        return false;
      }
      // Do not count where saving an opt-out is not possible.
      localStorage.removeItem(key + '-check');
      localStorage.setItem(key + '-check', '1');
      localStorage.removeItem(key + '-check');
      return true;
    } catch { return false; }
  }

  const preference = document.querySelector('#basic-counts-choice');
  const status = document.querySelector('#basic-counts-status');
  let notice = document.querySelector('.nd-counts-notice');
  if (!notice && !preferences) {
    notice = document.createElement('aside');
    notice.className = 'nd-counts-notice';
    notice.setAttribute('aria-label', 'Website analytics');
    notice.innerHTML = 'News Drop uses cookie-free counts to see which pages are useful. <a href="/privacy.html#basic-counts">Privacy and opt out</a>';
    document.body.append(notice);
  }
  const sync = () => {
    off = !allowed();
    if (preference) {
      preference.checked = off;
      if (status) status.textContent = off ? 'Basic counts are off in this browser.' : 'Basic counts are on in this browser.';
    }
    if (!off && !preferences && !tag) {
      tag = document.createElement('script');
      tag.type = 'module';
      tag.src = 'https://static.cloudflareinsights.com/beacon.min.js';
      tag.referrerPolicy = 'no-referrer';
      tag.setAttribute('data-cf-beacon', JSON.stringify({token:'39c85ed369d64b878f1c825e28e55c01',spa:false}));
      document.head.append(tag);
    } else if (off && tag) {
      tag.remove();
      // An executed module is discarded on reload; removing its node alone cannot unload it.
      location.reload();
    }
  };
  if (preference) {
    preference.disabled = false;
    preference.addEventListener('change', () => {
      try { localStorage.setItem(key, preference.checked ? 'off' : 'on'); }
      catch {
        preference.checked = off;
        if (status) status.textContent = 'Your browser did not save this choice. Allow site storage to change it.';
        return;
      }
      sync();
    });
  }
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === oldKey || event.key === null) sync();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
  sync();
})();
