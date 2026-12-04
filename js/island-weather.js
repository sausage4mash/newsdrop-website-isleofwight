(() => {
  'use strict';
  const places = {
    cowes: ['Cowes', 50.763, -1.299], freshwater: ['Freshwater', 50.681, -1.525],
    newport: ['Newport', 50.700, -1.294], niton: ['Niton', 50.587, -1.286],
    ryde: ['Ryde', 50.729, -1.163], sandown: ['Sandown', 50.654, -1.154],
    ventnor: ['Ventnor', 50.595, -1.206], yarmouth: ['Yarmouth', 50.706, -1.500]
  };
  const read = (name) => document.getElementById('wx-' + name);
  const nowData = read('now-data'), details = read('details'), status = read('status');
  const select = read('place'), retry = read('retry'), reset = read('reset');
  const intents = [...document.querySelectorAll('[data-view]')];
  const cache = new Map(), pending = new Map(), blocked = new Map(), markers = new Map();
  const HOUR = 3600000;
  let selected = null, request = 0, view = 'rain', hourly = [], map, bounds, retryTimer;
  const gb = (opts) => new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/London', ...opts});
  const clock = gb({hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
  const dated = gb({weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
  const weekday = gb({weekday: 'short', day: 'numeric', month: 'short'});
  const keyDate = gb({year: 'numeric', month: '2-digit', day: '2-digit'});
  const dayHour = gb({hour: 'numeric', hourCycle: 'h23'});
  const valid = Number.isFinite;
  const temperature = n => valid(n) ? Math.round(n) + '°' : '—';
  const speed = n => valid(n) ? Math.round(n * 2.236936) + ' mph' : '—';
  const rainfall = n => !valid(n) ? '—' : n === 0 ? '0 mm' : n < 0.1 ? '<0.1 mm' : n.toFixed(1) + ' mm';
  function compass(n) {
    return valid(n) ? ['N','NE','E','SE','S','SW','W','NW'][Math.round((n + 360) / 45) % 8] : '';
  }
  function make(tag, value, className) {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    if (className) node.className = className;
    return node;
  }
  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }
  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch { /* Continue without persistent storage. */ }
  }
  function asTime(s) { return Date.parse(s); }
  function forecastOK(data) {
    const rows = data?.properties?.timeseries;
    return Array.isArray(rows) && rows.length > 1 && rows.some((row) =>
      Math.abs(asTime(row?.time) - Date.now()) < 2 * HOUR && valid(row.data?.instant?.details?.air_temperature));
  }
  async function getForecast(key) {
    const localKey = 'newsdrop-weather-met-v1:' + key;
    let saved = cache.get(key);
    if (!saved) {
      try { saved = JSON.parse(storageGet(localKey)); } catch { /* Unreadable cache is ignored. */ }
    }
    const usable = saved && valid(saved.fetched) && forecastOK(saved.data) ? saved : null;
    if (usable && usable.expires > Date.now()) return {...usable, stale: false};
    if (pending.has(key)) return pending.get(key);
    const task = (async () => {
      try {
        if ((blocked.get(key) || 0) > Date.now()) throw new Error('Waiting before retrying');
        const [, lat, lon] = places[key];
        const qs = new URLSearchParams({lat: lat.toFixed(3), lon: lon.toFixed(3)});
        const resp = await fetch('https://api.met.no/weatherapi/locationforecast/2.0/complete?' + qs, {
          signal: AbortSignal.timeout(12000)
        });
        if (!resp.ok) {
          const wait = resp.headers.get('Retry-After');
          if (resp.status === 429) blocked.set(key, Math.max(Date.now() + 60000,
            wait && valid(Number(wait)) ? Date.now() + Number(wait) * 1000 : asTime(wait) || 0));
          throw new Error('Forecast unavailable');
        }
        const data = await resp.json();
        if (!forecastOK(data)) throw new Error('Invalid forecast');
        const fetched = Date.now();
        const fresh = {data, fetched, expires: Math.max(fetched + 3 * HOUR, asTime(resp.headers.get('Expires')) || 0)};
        cache.set(key, fresh);
        storageSet(localKey, JSON.stringify(fresh));
        return {...fresh, stale: false};
      } catch (error) {
        blocked.set(key, Math.max(blocked.get(key) || 0, Date.now() + 30000));
        if (usable && Date.now() - usable.fetched <= 12 * HOUR) return {...usable, stale: true};
        throw error;
      }
    })();
    pending.set(key, task);
    try { return await task; } finally { pending.delete(key); }
  }

  function sky(symbol) {
    if (!symbol || !/^[a-z0-9_]+$/.test(symbol)) return ['·', 'Condition unavailable'];
    const [code, period] = symbol.split('_');
    if (code === 'clearsky') return period === 'night' ? ['🌙','Clear sky'] : ['☀️','Clear sky'];
    if (code === 'fair') return period === 'night' ? ['🌙','Mostly clear'] : ['🌤️','Mostly sunny'];
    if (code === 'partlycloudy') return [period === 'night' ? '☁️' : '⛅','Partly cloudy'];
    if (code === 'cloudy') return ['☁️','Cloudy'];
    if (code.includes('thunder')) return ['⛈️','Thunderstorms'];
    if (code.includes('snow')) return ['🌨️',code.includes('showers') ? 'Snow showers' : 'Snow'];
    if (code.includes('sleet')) return ['🌨️',code.includes('showers') ? 'Sleet showers' : 'Sleet'];
    if (code.includes('rain')) {
      const prefix = code.startsWith('heavy') ? 'Heavy ' : code.startsWith('light') ? 'Light ' : '';
      return [code.includes('showers') ? '🌦️' : '🌧️', prefix + (prefix ? 'rain' : 'Rain') + (code.includes('showers') ? ' showers' : '')];
    }
    if (code === 'fog') return ['🌫️','Fog'];
    return ['·','Condition unavailable'];
  }
  const instant = row => row?.data?.instant?.details || {};
  const symbol = (row, periods) => periods.map((name) => row?.data?.[name]?.summary?.symbol_code).find(Boolean);
  function tile(time, icon, label, iso) {
    const li = make('li', null, 'wx-tile');
    const timeNode = make('time', time);
    timeNode.dateTime = iso;
    const graphic = make('span', icon, 'wx-symbol');
    if (label) graphic.setAttribute('aria-label', label), graphic.setAttribute('role', 'img');
    else graphic.setAttribute('aria-hidden', 'true');
    li.append(timeNode, graphic);
    return li;
  }

  function renderHours() {
    const list = read('hours');
    const legend = {
      rain: 'Expected rainfall during the hour starting at the time shown. Scroll for more hours.',
      temperature: 'Forecast air temperature. Bars compare the hours shown. Scroll for more hours.',
      wind: 'Average wind in mph, with the direction it comes from. Scroll for more hours.'
    };
    read('hour-note').textContent = legend[view];
    const vals = hourly.map(row => view === 'temperature' ? instant(row).air_temperature :
      view === 'wind' ? instant(row).wind_speed : row.data?.next_1_hours?.details?.precipitation_amount);
    const nums = vals.filter(valid), floor = view === 'temperature' && nums.length ? Math.floor(Math.min(...nums)) - 2 : 0;
    const ceiling = Math.max(floor + 1, ...nums);
    list.replaceChildren(...hourly.map((row, i) => {
      const [icon, label] = sky(symbol(row, ['next_1_hours']));
      const li = tile(clock.format(asTime(row.time)), icon, label, row.time);
      const value = vals[i];
      const meter = make('span', null, 'wx-bar ' + view);
      meter.setAttribute('aria-hidden', 'true');
      const bar = make('i');
      bar.style.setProperty('--bar', valid(value) ? (100 * Math.max(0, (value - floor) / (ceiling - floor))) + '%' : '0%');
      meter.append(bar);
      li.append(meter, make('strong', view === 'temperature' ? (valid(value) ? temperature(value) + 'C' : '—') : view === 'wind' ? speed(value) : rainfall(value)));
      if (view === 'wind') li.append(make('small', compass(instant(row).wind_from_direction)));
      return li;
    }));
    list.parentElement.scrollLeft = 0;
  }

  function renderWeek(rows) {
    const days = new Map();
    for (const row of rows) {
      const time = asTime(row.time);
      const key = keyDate.format(time);
      if (!days.has(key)) {
        if (days.size >= 7) break;
        days.set(key, []);
      }
      days.get(key).push(row);
    }
    read('week').replaceChildren(...[...days.values()].map((day, i) => {
      const target = [...day].sort((a, b) => Math.abs(Number(dayHour.format(asTime(a.time))) - 12) -
        Math.abs(Number(dayHour.format(asTime(b.time))) - 12))[0];
      const [icon, label] = sky(symbol(target, ['next_6_hours', 'next_1_hours', 'next_12_hours']));
      const values = day.map(row => instant(row).air_temperature).filter(valid);
      const li = tile(i === 0 ? 'Today' : weekday.format(asTime(day[0].time)), icon, null, day[0].time);
      li.append(make('strong', values.length ? temperature(Math.min(...values)) + ' / ' + temperature(Math.max(...values)) : '—'),
        make('small', label));
      return li;
    }));
  }

  function showForecast(model) {
    const props = model.data.properties;
    const until = Date.now();
    const rows = props.timeseries.filter(row => row?.data && valid(asTime(row.time)));
    const nearest = rows.findLast((row) => asTime(row.time) <= until) || rows[0];
    const obs = instant(nearest);
    const [icon, condition] = sky(symbol(nearest, ['next_1_hours', 'next_6_hours']));
    read('icon').textContent = icon;
    read('temperature').textContent = valid(obs.air_temperature) ? temperature(obs.air_temperature) + 'C' : '—';
    read('condition').textContent = condition;
    const fields = [
      ['Feels like', valid(obs.apparent_air_temperature) ? temperature(obs.apparent_air_temperature) + 'C' : '—'],
      ['Wind', [speed(obs.wind_speed), compass(obs.wind_from_direction)].filter(Boolean).join(' ')],
      ['Rain this hour', rainfall(nearest.data.next_1_hours?.details?.precipitation_amount)],
      ['Humidity', valid(obs.relative_humidity) ? Math.round(obs.relative_humidity) + '%' : '—']
    ];
    if (valid(obs.wind_speed_of_gust)) fields.push(['Gusts', speed(obs.wind_speed_of_gust)]);
    read('metrics').replaceChildren(...fields.map(([name, value]) => {
      const group = make('div');
      group.append(make('dt', name), make('dd', value));
      return group;
    }));
    const issued = asTime(props.meta?.updated_at);
    read('valid').textContent = 'For ' + dated.format(asTime(nearest.time)) +
      (valid(issued) ? ' · Model issued ' + dated.format(issued) : '');
    hourly = rows.filter(row => asTime(row.time) >= asTime(nearest.time)).slice(0, 12);
    renderHours();
    renderWeek(rows.filter(row => asTime(row.time) >= asTime(nearest.time)));
    nowData.hidden = details.hidden = false;
    const entry = markers.get(selected);
    if (entry) entry.setTooltipContent(make('span', places[selected][0] + ' · ' + temperature(obs.air_temperature))).openTooltip();
  }

  function syncMap() {
    for (const [key, marker] of markers) {
      const active = key === selected;
      marker.getElement()?.classList.toggle('is-selected', active);
      marker.getElement()?.setAttribute('aria-pressed', String(active));
      if (active) {
        marker.setZIndexOffset(400);
        marker.setTooltipContent(make('span', places[key][0])).openTooltip();
      } else {
        marker.setZIndexOffset(0);
        marker.setTooltipContent(make('span', places[key][0])).closeTooltip();
      }
    }
  }
  async function choose(key) {
    if (!Object.hasOwn(places, key)) return;
    const id = ++request;
    selected = key;
    clearTimeout(retryTimer);
    select.value = key;
    storageSet('newsdrop-weather-place-v1', key);
    read('town').textContent = places[key][0];
    nowData.hidden = details.hidden = retry.hidden = true;
    retry.disabled = false;
    status.textContent = 'Loading forecast for ' + places[key][0] + '…';
    syncMap();
    try {
      const model = await getForecast(key);
      if (request !== id) return;
      showForecast(model);
      status.textContent = model.stale ? 'Showing a saved forecast. The latest update couldn’t be loaded.' : '';
    } catch {
      if (request !== id) return;
      status.textContent = 'The forecast is unavailable right now. You can try another place or use the Met Office links above.';
      retry.hidden = false;
      const wait = Math.max(0, (blocked.get(key) || 0) - Date.now());
      if (wait) {
        retry.disabled = true;
        retryTimer = setTimeout(() => { retry.disabled = false; }, wait);
      }
    }
  }

  function initMap() {
    const el = read('map'), note = read('map-note');
    if (!window.L) {
      note.textContent = 'The map couldn’t load. You can still choose a place above.';
      return;
    }
    try {
      el.hidden = false;
      map = L.map(el, {scrollWheelZoom: false, zoomSnap: 0.25, minZoom: 8, maxZoom: 15, tapHold: false});
      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        referrerPolicy: 'origin', maxZoom: 15, updateWhenIdle: true
      }).addTo(map);
      const guide = note.textContent;
      tiles.on('tileerror', () => { note.textContent = 'Some map tiles couldn’t load. Try a pin or choose a place above.'; });
      tiles.on('load', () => {
        if (el.querySelector('.leaflet-tile-loaded')) note.textContent = guide;
      });
      bounds = L.latLngBounds([[50.563, -1.565], [50.788, -1.088]]);
      const fit = () => map.fitBounds(bounds, {padding: [15, 18], animate: false});
      fit();
      for (const [key, [label, lat, lon]] of Object.entries(places)) {
        const icon = L.divIcon({className: 'wx-marker', html: '<span aria-hidden="true">•</span>', iconSize: [30,30], iconAnchor: [15,15]});
        const marker = L.marker([lat, lon], {title: label, icon, keyboard: true}).addTo(map);
        marker.getElement().setAttribute('aria-label', 'Forecast for ' + label);
        marker.bindTooltip(make('span', label), {direction: 'top', offset: [0,-15], className: 'wx-map-label'});
        marker.on('click', () => choose(key));
        markers.set(key, marker);
      }
      reset.hidden = false;
      reset.addEventListener('click', fit);
    } catch {
      if (map) map.remove();
      markers.clear();
      el.hidden = true;
      note.textContent = 'The map couldn’t load. You can still choose a place above.';
    }
  }

  for (const [key, [label]] of Object.entries(places)) {
    const opt = make('option', label);
    opt.value = key;
    select.append(opt);
  }
  select.addEventListener('change', () => choose(select.value));
  retry.addEventListener('click', () => choose(selected));
  for (const button of intents) {
    button.addEventListener('click', () => {
      view = button.dataset.view;
      for (const control of intents) control.setAttribute('aria-pressed', String(control === button));
      renderHours();
    });
  }
  read('app').hidden = false;
  initMap();
  const preferred = storageGet('newsdrop-weather-place-v1');
  choose(Object.hasOwn(places, preferred) ? preferred : 'newport');
})();
