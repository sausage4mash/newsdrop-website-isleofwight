(() => {
  'use strict';
  if (window.top !== window || location.hostname !== 'www.newsdropisleofwight.co.uk') return;
  if (window.newsdropBasicCountsReady) return;
  window.newsdropBasicCountsReady = true;

  const key = 'newsdrop-basic-counts-v1';
  const oldKey = 'newsdrop-analytics-choice-v1';
  const preferences = location.pathname === '/privacy.html';
  const counter = document.querySelector('#nd-site-count');
  const counterNumber = document.querySelector('#nd-site-count-value');
  const counterURL = 'https://newsdropiow.goatcounter.com/counter/TOTAL.json';
  let counterAsked = false;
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
    if (!off && counter && counterNumber && !counterAsked) {
      counterAsked = true;
      fetch(counterURL, { credentials: 'omit', referrerPolicy: 'no-referrer' })
        .then(response => { if (!response.ok) throw new Error('Count unavailable'); return response.json(); })
        .then(data => {
          if (off) return;
          const raw = typeof data.count_unique === 'number' || typeof data.count_unique === 'string' ? String(data.count_unique) : '';
          if (!/^\d{1,3}(?:,\d{3})*$|^\d+$/.test(raw)) return;
          const visits = Number(raw.replace(/,/g, ''));
          if (!Number.isSafeInteger(visits) || visits < 0) return;
          counterNumber.textContent = String(visits).padStart(5, '0');
          counterNumber.setAttribute('aria-label', new Intl.NumberFormat('en-GB').format(visits) + ' visits');
          counter.hidden = false;
        }).catch(() => {});
    } else if (off && counter) {
      counter.hidden = true;
    }
    if (!off && !preferences && !tag) {
      tag = document.createElement('script');
      tag.src = 'https://gc.zgo.at/count.js';
      tag.async = true;
      tag.referrerPolicy = 'no-referrer';
      tag.setAttribute('data-goatcounter', 'https://newsdropiow.goatcounter.com/count');
      // All pages share one bucket: public counts reveal no article-level traffic.
      tag.setAttribute('data-goatcounter-settings', JSON.stringify({
        path: '/sitewide', title: 'News Drop Isle of Wight', no_events: true
      }));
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
