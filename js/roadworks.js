(() => {
  'use strict';
  const el = (id) => document.getElementById(id);
  const filters = el('road-filters');
  const list = el('road-list');
  const status = el('road-status');
  const panel = el('road-map-panel');
  const toggle = el('road-map-toggle');
  const mapStatus = el('road-map-status');
  const dateFormat = new Intl.DateTimeFormat('en-GB', {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const checkedFormat = new Intl.DateTimeFormat('en-GB', {day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const dateOK = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
  const localDate = (s) => dateFormat.format(new Date(s));
  const labels = { planned:'Planned closure', underway:'Reported underway', cancelled:'Cancelled', complete:'Completed' };
  let work = [], visible = [], map, markers, mapLoad, tileFailure = false;
  let stale = false;

  function tag(name, text, className) {
    const n = document.createElement(name);
    if (text) n.textContent = text;
    if (className) n.className = className;
    return n;
  }
  function credit(url, text) {
    if (typeof url !== 'string') return null;
    const link = tag('a', text);
    try {
      const parsed = new URL(url, window.location.href);
      if (parsed.protocol !== 'https:' && parsed.origin !== window.location.origin) return null;
      link.href = parsed.href;
      return link;
    } catch { return null; }
  }
  function badgeFor(item) {
    if (stale) return ['unverified','Listed in an older update'];
    if (item.status === 'underway') return ['confirmed',labels.underway];
    if (item.start <= today) return ['window','Scheduled window'];
    return ['planned',labels.planned];
  }
  function card(item) {
    const result = tag('article', '', 'road-result');
    result.id = 'work-' + item.id;
    const [kind, label] = badgeFor(item);
    const badge = tag('span', label, 'road-badge');
    badge.dataset.type = kind;
    const date = item.start === item.end ? localDate(item.start) : localDate(item.start) + ' to ' + localDate(item.end);
    result.append(badge,tag('h2', item.road + ', ' + item.town),tag('p', date, 'road-date'),tag('p', item.hours),tag('p', item.detail));
    const source = credit(item.source, item.credit);
    if (source) result.append(source);
    const story = item.story && credit(item.story, 'News Drop travel story');
    if (story) {
      const line=tag('p');
      line.append(story);
      result.append(line);
    }
    return result;
  }
  function updatePins() {
    if (!map || panel.hidden) return;
    markers.clearLayers();
    const areas = new Map();
    for (const item of visible) {
      if (!Array.isArray(item.location) || item.location.length !== 2 || !item.location.every(Number.isFinite)) continue;
      const key = item.location.join(',');
      if (!areas.has(key)) areas.set(key,[]);
      areas.get(key).push(item);
    }
    for (const items of areas.values()) {
      const first = items[0];
      const popup = tag('div');
      popup.append(tag('strong', first.town));
      for (const item of items) {
        const p = tag('p');
        const link = tag('a', item.road + ' · ' + badgeFor(item)[1]);
        link.href = '#work-' + item.id;
        p.append(link);
        popup.append(p);
      }
      const pin = window.L.marker(first.location, {title:first.town + ': ' + items.length + ' listed ' + (items.length === 1 ? 'closure' : 'closures'), alt:first.town}).bindPopup(popup);
      markers.addLayer(pin);
    }
    mapStatus.textContent = tileFailure ? 'The background map did not fully load. The list below is still available.' : !areas.size ? 'No map pins match these filters.' : '';
    window.requestAnimationFrame(() => {
      if (panel.hidden) return;
      map.invalidateSize();
      if (areas.size) map.fitBounds(markers.getBounds(), {padding:[36,36],maxZoom:12});
      else map.fitBounds([[50.57,-1.58],[50.776,-1.067]]);
    });
  }
  function filter() {
    const query = el('road-query').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const town = el('road-town').value;
    const when = el('road-when').value;
    visible = work.filter((v) => {
      const hay = (v.town + ' ' + v.road).toLowerCase();
      if (town && town !== v.town || !query.every((q) => hay.includes(q))) return false;
      if (when === 'today') return v.start <= today && v.end >= today;
      if (when === 'upcoming') return v.start > today;
      return true;
    });
    list.replaceChildren(...visible.map(card));
    status.textContent = visible.length ? visible.length + ' listed ' + (visible.length === 1 ? 'closure' : 'closures') : 'No listed closures match. That doesn’t mean roads are clear; check the official map.';
    updatePins();
  }
  function loadMap() {
    if (mapLoad) return mapLoad;
    mapLoad = new Promise((resolve,reject) => {
      const css = tag('link');
      css.rel='stylesheet';
      css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      css.integrity='sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
      css.crossOrigin='anonymous';
      const script=tag('script');
      script.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
      script.crossOrigin='anonymous';
      const cssReady=new Promise((ok,fail)=>{css.onload=ok;css.onerror=fail;});
      const jsReady=new Promise((ok,fail)=>{script.onload=ok;script.onerror=fail;});
      document.head.append(css,script);
      Promise.all([cssReady,jsReady]).then(resolve,reject);
    });
    return mapLoad;
  }

  toggle.addEventListener('click', async () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded',String(!panel.hidden));
    toggle.textContent = panel.hidden ? 'Show map' : 'Hide map';
    if (panel.hidden) return;
    mapStatus.textContent = 'Loading map…';
    try {
      await loadMap();
      if (panel.hidden) return;
      if (!map) {
        map = window.L.map(el('road-map'),{scrollWheelZoom:false,zoomSnap:.25}).setView([50.68,-1.30],10);
        const tiles = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
          minZoom:7,maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        });
        tiles.on('tileerror',() => {
          tileFailure = true;
          if (!panel.hidden) mapStatus.textContent='The background map did not fully load. The list below is still available.';
        });
        tiles.addTo(map);
        markers=window.L.layerGroup().addTo(map);
      }
      updatePins();
    } catch {
      mapStatus.textContent='The map could not load. Use the list below or open the official map.';
    }
  });
  filters.addEventListener('submit', (e)=>e.preventDefault());
  filters.addEventListener('input',filter);
  filters.addEventListener('reset',()=>window.requestAnimationFrame(filter));
  fetch('data/roadworks.json').then((r)=> {
    if (!r.ok) throw new Error('Roadworks file unavailable');
    return r.json();
  }).then((data)=>{
    if (!dateOK(data.checked) || data.checked > today || !Array.isArray(data.works)) throw new Error('Invalid roadworks file');
    const age = (Date.parse(today)-Date.parse(data.checked))/86400000;
    stale = age > 2;
    const checked = el('road-checked');
    checked.textContent = 'Last checked ' + checkedFormat.format(new Date(data.checked)) + (stale ? ' · This update may be out of date.' : '');
    checked.hidden = false;
    work = data.works.filter((item) => item && typeof item.road === 'string' && typeof item.town === 'string' && typeof item.id === 'string' && /^[a-z0-9-]+$/.test(item.id) && dateOK(item.start) && dateOK(item.end) && item.start<=item.end && item.end>=today && ['planned','underway'].includes(item.status))
      .sort((a,b)=>a.start.localeCompare(b.start) || a.town.localeCompare(b.town,'en-GB') || a.road.localeCompare(b.road,'en-GB'));
    for (const town of [...new Set(work.map((item)=>item.town))].sort((a,b)=>a.localeCompare(b,'en-GB'))) {
      el('road-town').append(new Option(town,town));
    }
    filters.hidden = false;
    el('road-view-controls').hidden = false;
    filter();
  }).catch(()=>{
    status.textContent = 'News Drop’s list is temporarily unavailable. Use the official Island Roads map above.';
  });
})();
