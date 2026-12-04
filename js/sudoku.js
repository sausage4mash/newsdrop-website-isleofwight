import { buildPuzzle, units } from './sudoku-engine.js?v=1';

const el = name => document.getElementById('sudoku-' + name);
const board=el('board'), digits=el('digits'), buttons=[], keys=[];
const difficulty=[...el('levels').querySelectorAll('button')];
const stamp=new Date();
const dateParts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'})
  .formatToParts(stamp);
const part=type=>dateParts.find(p=>p.type===type).value;
const day=[part('year'),part('month'),part('day')].join('-');
const cache=new Map();
const related=Array.from({length:81},(_,i)=>new Set(units.filter(g=>g.includes(i)).flat()));
let level, game, active=-1, pencil=false, checked=new Set();
const noteBits=n=>Array.from({length:9},(_,i)=>i+1).filter(d=>n&(1<<(d-1)));
const storageKey = () => 'newsdrop-sudoku-v1:' + day + ':' + level;
const squareLabel = i => 'Row ' + (Math.floor(i/9)+1) + ', column ' + (i%9+1);
function notify(message) { el('status').textContent=message; }
function cannotSave() { el('save').textContent='Your browser isn’t saving progress. Keep this tab open to continue later.'; }
function save() {
  try { localStorage.setItem(storageKey(),JSON.stringify({values:game.values,notes:game.notes})); }
  catch { cannotSave(); }
}
function newGame(mode) {
  const puzzle=buildPuzzle(day,mode);
  return {...puzzle,values:puzzle.givens.slice(),notes:Array(81).fill(0),history:[]};
}
function restore() {
  try {
    const raw=JSON.parse(localStorage.getItem(storageKey()));
    if (!Array.isArray(raw?.values)||raw.values.length!==81||!Array.isArray(raw.notes)||raw.notes.length!==81) return;
    for (let i=0;i<81;i++) if (!game.givens[i]) {
      if (Number.isInteger(raw.values[i])&&raw.values[i]>=0&&raw.values[i]<=9) game.values[i]=raw.values[i];
      if (!game.values[i]&&Number.isInteger(raw.notes[i])&&raw.notes[i]>=0&&raw.notes[i]<=511) game.notes[i]=raw.notes[i];
    }
  } catch { /* A bad or unavailable save does not stop the puzzle. */ }
}
function duplicates(values) {
  const conflicts=new Set();
  for(const group of units) {
    const seen=new Map();
    for(const i of group) if(values[i]) {
      const v=values[i];
      if(seen.has(v)) {conflicts.add(seen.get(v));conflicts.add(i);}
      else seen.set(v,i);
    }
  }
  return conflicts;
}
function completed() { return game.values.every((n,i)=>n===game.solution[i]); }
function fillLabel(i) {
  if (game.givens[i]) return ', given ' + game.values[i];
  if (game.values[i]) return ', ' + game.values[i];
  return game.notes[i] ? ', pencil marks ' + noteBits(game.notes[i]).join(', ') : ', empty';
}
function render(refocus=false) {
  if (!game) return;
  const conflicts=duplicates(game.values), won=completed(), editable=active>=0&&!game.givens[active]&&!won;
  for (let i=0;i<81;i++) {
    const b=buttons[i], given=Boolean(game.givens[i]), v=game.values[i], marks=game.notes[i];
    b.tabIndex=i===active?0:-1;
    b.classList.toggle('given',given);
    b.classList.toggle('peer',active>=0&&related[active].has(i));
    b.classList.toggle('duplicate',conflicts.has(i)||checked.has(i));
    b.setAttribute('aria-pressed',String(i===active));
    b.setAttribute('aria-label',squareLabel(i)+fillLabel(i)+(conflicts.has(i)?', repeated number':checked.has(i)?', check this number':''));
    const desc=v?'v'+v:'n'+marks;
    if (b.dataset.drawn!==desc) {
      b.dataset.drawn=desc;
      b.replaceChildren();
      if(v) b.textContent=v;
      else if(marks) {
        const notes=document.createElement('span');
        notes.className='sudoku-note-grid';
        notes.setAttribute('aria-hidden','true');
        for(let n=1;n<=9;n++){
          const mark=document.createElement('span');
          mark.textContent=marks&(1<<(n-1))?n:'';
          notes.append(mark);
        }
        b.append(notes);
      }
    }
  }
  for(const key of keys) key.disabled=!editable||(pencil&&Boolean(game.values[active]));
  el('pencil').setAttribute('aria-pressed',String(pencil));
  el('pencil').disabled=won;
  el('erase').disabled=!editable||(!game.values[active]&&!game.notes[active]);
  el('undo').disabled=!game.history.length;
  el('check').disabled=won;
  el('reset').disabled=!game.values.some((v,i)=>v&&!game.givens[i])&&!game.notes.some(Boolean);
  if(refocus) buttons[active].focus({preventScroll:true});
}
function choose(mode) {
  level=mode;
  checked.clear();
  pencil=false;
  if(!cache.has(level)) {
    game=newGame(level);
    restore();
    cache.set(level,game);
  } else game=cache.get(level);
  active=game.givens.findIndex(n=>!n);
  el('confirm').hidden=true;
  for(const b of difficulty) b.setAttribute('aria-pressed',String(b.dataset.level===level));
  render();
  notify(completed()?'Puzzle complete. Nicely done!':mode[0].toUpperCase()+mode.slice(1)+' Sudoku ready.');
}
function update(nextValue, nextNotes) {
  const i=active;
  if(i<0||game.givens[i]||completed()||(game.values[i]===nextValue&&game.notes[i]===nextNotes)) return;
  game.history.push([i,game.values[i],game.notes[i]]);
  game.values[i]=nextValue;game.notes[i]=nextNotes;
  checked.clear();
  save();
  render();
  if(completed()) notify('Puzzle complete. Nicely done!');
  else if(duplicates(game.values).has(i)) notify('That number repeats in this row, column or box.');
  else notify('');
}
function number(n) {
  if(pencil) {
    if(!game.values[active]) update(0,game.notes[active]^(1<<(n-1)));
  } else update(n,0);
}
function markMode() {
  pencil=!pencil;
  render();
  notify(pencil?'Pencil marks on.':'Pencil marks off.');
}

for(let i=0;i<81;i++){
  const b=document.createElement('button');
  b.type='button';b.dataset.cell=i;
  buttons.push(b);board.append(b);
}
for(let n=1;n<=9;n++){
  const b=document.createElement('button');
  b.type='button';b.dataset.number=n;b.textContent=n;
  keys.push(b);digits.append(b);
}
board.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-cell]');
  if(!b)return;
  active=Number(b.dataset.cell);
  render(true);
});
board.addEventListener('keydown',ev=>{
  const i=Number(ev.target.dataset.cell);
  if(!Number.isInteger(i)||ev.altKey||ev.metaKey||ev.ctrlKey)return;
  let next=i;
  if(ev.key==='ArrowUp'&&i>=9) next=i-9;
  else if(ev.key==='ArrowDown'&&i<72) next=i+9;
  else if(ev.key==='ArrowLeft'&&i%9>0) next=i-1;
  else if(ev.key==='ArrowRight'&&i%9<8) next=i+1;
  else if(/^[1-9]$/.test(ev.key)) {ev.preventDefault();number(Number(ev.key));}
  else if(ev.key==='Backspace'||ev.key==='Delete'||ev.key==='0') {ev.preventDefault();update(0,0);}
  else if(ev.key.toLowerCase()==='p'&&!completed()) {ev.preventDefault();markMode();}
  if(ev.key.startsWith('Arrow')) ev.preventDefault();
  if(next!==i) {active=next;render(true);}
});
for(const b of keys) b.addEventListener('click',()=>number(Number(b.dataset.number)));
for(const b of difficulty) b.addEventListener('click',()=>choose(b.dataset.level));
el('pencil').addEventListener('click',markMode);
el('erase').addEventListener('click',()=>update(0,0));
el('undo').addEventListener('click',()=>{
  if(!game.history.length)return;
  const [i,v,n]=game.history.pop();active=i;game.values[i]=v;game.notes[i]=n;
  checked.clear();save();render(true);notify('Last edit undone.');
});
el('check').addEventListener('click',()=>{
  checked=new Set(game.values.flatMap((n,i)=>n&&!game.givens[i]&&n!==game.solution[i]?[i]:[]));
  const empty=game.values.filter(n=>!n).length;
  render();
  notify(checked.size ? checked.size+' '+(checked.size===1?'number needs':'numbers need')+' another look.' :
    empty+' '+(empty===1?'square':'squares')+' left. No mistakes in the numbers entered.');
});
el('reset').addEventListener('click',()=>{el('confirm').hidden=false;el('reset-no').focus();});
el('reset-no').addEventListener('click',()=>{el('confirm').hidden=true;el('reset').focus();});
el('reset-yes').addEventListener('click',()=>{
  game.values=game.givens.slice();game.notes.fill(0);game.history=[];
  checked.clear();pencil=false;active=game.givens.findIndex(n=>!n);
  el('confirm').hidden=true;save();render(true);notify('Puzzle reset.');
});
el('date').textContent=new Intl.DateTimeFormat('en-GB',{
  timeZone:'Europe/London',weekday:'long',day:'numeric',month:'long',year:'numeric'
}).format(stamp);
el('game').hidden=false;
choose('easy');
