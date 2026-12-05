(() => {
  'use strict';
  const signs = [
    ['Aries','♈'],['Taurus','♉'],['Gemini','♊'],['Cancer','♋'],
    ['Leo','♌'],['Virgo','♍'],['Libra','♎'],['Scorpio','♏'],
    ['Sagittarius','♐'],['Capricorn','♑'],['Aquarius','♒'],['Pisces','♓']
  ];
  const el = id => document.getElementById('horoscope-' + id);
  const picker = el('signs'), status = el('status'), reading = el('reading');
  if (!picker || !status || !reading) return;
  const date = el('date'), text = el('text'), name = el('sign-name'), glyph = el('glyph');
  const memo = new Map();
  const freshFor = 30 * 60 * 1000;
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:'UTC'
  });
  let revision = 0;
  let selected = '';
  const buttons = [];
  for (const [sign, symbol] of signs) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'nd-sign';
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-controls', reading.id);
    const icon = document.createElement('span');
    icon.className = 'nd-sign-glyph';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = symbol + '\uFE0E';
    const label = document.createElement('span');
    label.textContent = sign;
    button.append(icon, label);
    button.addEventListener('click', () => choose(sign, symbol));
    buttons.push([button, sign]);
    picker.append(button);
  }
  picker.hidden = false;

  async function requestReading(sign) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('https://api.cosmyday.com/content/daily/' + sign.toLowerCase(), {
        credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal
      });
      if (!response.ok) throw new Error('Unavailable');
      const result = await response.json();
      if (typeof result?.sign !== 'string' || result.sign.toLowerCase() !== sign.toLowerCase() ||
          typeof result?.content !== 'string' || !result.content.trim() || result.content.length > 12000 ||
          typeof result?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(result.date)) throw new Error('Invalid response');
      const day = new Date(result.date + 'T00:00:00Z');
      if (!Number.isFinite(+day) || day.toISOString().slice(0,10) !== result.date) throw new Error('Invalid date');
      return { ...result, day };
    } finally {
      clearTimeout(timer);
    }
  }

  function show(result, sign, symbol) {
    const paragraphs = result.content.trim().split(/\n\s*\n/);
    if (paragraphs.length > 1 && !paragraphs[0].includes(':') &&
        paragraphs[0].trim().toLowerCase().endsWith(sign.toLowerCase())) paragraphs.shift();
    const fragment = document.createDocumentFragment();
    for (const paragraph of paragraphs) {
      const p = document.createElement('p');
      const split = paragraph.indexOf(':');
      if (split > 0 && split < 32) {
        const label = document.createElement('strong');
        label.textContent = paragraph.slice(0,split+1);
        p.append(label, ' ' + paragraph.slice(split+1).trim());
      } else {
        p.textContent = paragraph;
      }
      fragment.append(p);
    }
    text.replaceChildren(fragment);
    name.textContent = sign;
    glyph.textContent = symbol + '\uFE0E';
    date.dateTime = result.date;
    date.textContent = dateFormat.format(result.day);
    reading.hidden = false;
    status.classList.add('nd-loaded');
    status.textContent = sign + ' reading loaded below.';
  }

  async function choose(sign, symbol) {
    const id = ++revision;
    selected = sign;
    for (const [button, value] of buttons) button.setAttribute('aria-pressed', String(sign === value));
    reading.hidden = true;
    status.classList.remove('nd-loaded');
    status.textContent = 'Loading ' + sign + '…';
    try {
      let record = memo.get(sign);
      if (!record || Date.now() - record.at >= freshFor) {
        record = { at:Date.now(), value:requestReading(sign) };
        memo.set(sign, record);
        record.value.catch(() => { if (memo.get(sign) === record) memo.delete(sign); });
      }
      const result = await record.value;
      if (id === revision) show(result, sign, symbol);
    } catch {
      if (id === revision) status.textContent = 'Couldn’t load ' + sign + '. Tap the sign to try again.';
    }
  }
  document.addEventListener('visibilitychange', () => {
    const entry = memo.get(selected);
    if (!document.hidden && entry && !reading.hidden && Date.now() - entry.at >= freshFor) {
      const sign = signs.find(([key]) => key === selected);
      if (sign) choose(...sign);
    }
  });
})();
