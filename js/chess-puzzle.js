import { Chess } from './chess-rules.js';

const byId = id => document.getElementById('chess-' + id);
const board = byId('board'), levels = byId('levels'), play = byId('play'), hint = byId('hint');
const status = byId('status'), promo = byId('promote'), reset = byId('reset');
const source = byId('source'), next = byId('next');
const names = {daily:'Daily Puzzle',easy:'Easy',medium:'Medium',hard:'Hard'};
const indices = {easy:0,medium:0,hard:0};
let bank, daily, active, request = 0;
const types = {p:['pawn','♟'],n:['knight','♞'],b:['bishop','♝'],r:['rook','♜'],q:['queen','♛'],k:['king','♚']};
let model, game, side, files, ranks, selection, indicated, last, focus, moveIndex, phase, promotion, replyTimer;
let squares = [];
const opening = 'Pick a piece and its destination.';
const who = color => color === 'w' ? 'White' : 'Black';

function move(chess, uci) {
  return chess.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
}

function validate(data) {
  const p = data?.puzzle;
  if (!p || !/^[a-zA-Z0-9]{5,12}$/.test(p.id) || !Array.isArray(p.solution) ||
      !p.solution.length || p.solution.length > 30 || !p.solution.every(m => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) throw new Error('Invalid puzzle');
  let chess;
  if (typeof p.fen === 'string') chess = new Chess(p.fen);
  else {
    const history = new Chess();
    history.loadPgn(data.game.pgn);
    const plies = history.history({verbose:true});
    if (!Number.isInteger(p.initialPly) || !plies[p.initialPly]) throw new Error('Position missing');
    chess = new Chess(plies[p.initialPly].after);
  }
  const fen = chess.fen();
  for (const step of p.solution) move(chess, step);
  return {id:p.id, fen, rating:Number.isFinite(p.rating) ? p.rating : null, moves:p.solution,
    last:/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(p.lastMove) ? p.lastMove : ''};
}

function render(refocus = false) {
  squares.forEach((button, i) => {
    const sq = button.dataset.square, piece = game.get(sq);
    button.tabIndex = sq === focus ? 0 : -1;
    button.setAttribute('aria-pressed', String(sq === selection));
    button.setAttribute('aria-label', sq + (piece ? ', ' + who(piece.color) + ' ' + types[piece.type][0] : ', empty'));
    button.classList.toggle('is-hint', sq === indicated);
    button.classList.toggle('is-move', Boolean(last && (sq === last.slice(0,2) || sq === last.slice(2,4))));
    const token = button.firstElementChild;
    token.textContent = piece ? types[piece.type][1] + '\uFE0E' : '';
    token.classList.toggle('white', piece?.color === 'w');
    if (sq === focus && refocus && i >= 0) button.focus({preventScroll:true});
  });
  hint.disabled = phase !== 'user' || Boolean(promotion);
}

function message(msg) {
  status.textContent = msg;
}

function squareButton(file, rank, r, c) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.square = file + rank;
  button.className = (r+c)%2 === 0 ? 'light' : 'dark';
  const piece = document.createElement('span');
  piece.className = 'chess-piece';
  piece.setAttribute('aria-hidden','true');
  button.append(piece);
  for (const [condition, cls, value] of [[r===7,'file',file],[c===0,'rank',rank]]) {
    if (!condition) continue;
    const label = document.createElement('span');
    label.className = 'chess-coord chess-' + cls;
    label.setAttribute('aria-hidden','true');
    label.textContent = value;
    button.append(label);
  }
  return button;
}

function restart() {
  clearTimeout(replyTimer);
  game = new Chess(model.fen);
  const turn = game.turn();
  if (side !== turn) squares = [];
  side = turn;
  files = side === 'w' ? 'abcdefgh' : 'hgfedcba';
  ranks = side === 'w' ? '87654321' : '12345678';
  focus = files[0] + ranks[0];
  selection = indicated = promotion = null;
  last = model.last;
  moveIndex = 0;
  phase = 'user';
  if (!squares.length) {
    squares = [...ranks].flatMap((rank,r) => [...files].map((file,c) => squareButton(file,rank,r,c)));
    board.replaceChildren(...squares);
  }
  byId('info').textContent = names[active] + ' · ' + who(side) + ' to move' + (model.rating === null ? '' : ' · Puzzle rating ' + model.rating);
  promo.hidden = true;
  render();
  message(who(side) + ' to move. ' + opening);
}

function attempt(from, to, promote = '') {
  if (from + to + promote !== model.moves[moveIndex]) {
    message('Not the puzzle move. Try another.');
    selection = indicated = null;
    render(true);
    return;
  }
  last = model.moves[moveIndex++];
  move(game, last);
  selection = indicated = null;
  if (moveIndex >= model.moves.length) {
    phase = 'solved';
    message('Puzzle solved. Nicely played!');
  } else {
    phase = 'reply';
    message('Correct. Reply coming…');
    replyTimer = setTimeout(() => {
      last = model.moves[moveIndex++];
      move(game, last);
      phase = moveIndex >= model.moves.length ? 'solved' : 'user';
      message(phase === 'solved' ? 'Puzzle solved. Nicely played!' : 'Correct. ' + who(side) + ' to move again.');
      render();
    }, 320);
  }
  render(true);
}

board.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-square]');
  if (!btn) return;
  const sq = btn.dataset.square;
  focus = sq;
  if (phase !== 'user' || promotion) { render(); return; }
  const piece = game.get(sq);
  if (piece?.color === side) {
    selection = selection === sq ? null : sq;
    render();
  } else if (selection) {
    const legal = game.moves({square:selection,verbose:true}).filter(m => m.to === sq);
    if (!legal.length) { message('That move isn’t legal. Try another square.'); render(); return; }
    if (legal.some(m => m.promotion)) {
      promotion = {from:selection,to:sq};
      promo.hidden = false;
      render();
      promo.querySelector('button').focus();
    } else attempt(selection, sq);
  } else render();
});

board.addEventListener('keydown', ev => {
  const offsets = {ArrowUp:-8, ArrowDown:8, ArrowRight:1, ArrowLeft:-1};
  if (!(ev.key in offsets)) return;
  const i = squares.indexOf(ev.target);
  if (i < 0) return;
  ev.preventDefault();
  const next = i + offsets[ev.key];
  if (next < 0 || next > 63 || (ev.key === 'ArrowRight' && i%8 === 7) || (ev.key === 'ArrowLeft' && i%8 === 0)) return;
  focus = squares[next].dataset.square;
  render(true);
});

promo.addEventListener('click', ev => {
  const b = ev.target.closest('[data-promote]');
  if (!b || !promotion) return;
  const {from,to} = promotion;
  promotion = null;
  promo.hidden = true;
  if (b.dataset.promote) attempt(from,to,b.dataset.promote);
  else render(true);
});

hint.addEventListener('click', () => {
  if (phase !== 'user') return;
  indicated = model.moves[moveIndex].slice(0,2);
  const piece = game.get(indicated);
  message('Hint: start with the ' + types[piece.type][0] + ' on ' + indicated + '.');
  render();
});
reset.addEventListener('click', restart);

async function getDaily() {
  if (daily) return daily;
  const key = 'newsdrop-lichess-daily-1';
  let cached;
  try { cached = JSON.parse(localStorage.getItem(key)); } catch { /* Storage can be unavailable. */ }
  if (cached && Date.now() - cached.time < 3600000 && Date.now() >= cached.time) {
    try { return daily = validate(cached.data); } catch { /* Get a fresh copy. */ }
  }
  const res = await fetch('https://lichess.org/api/puzzle/daily',{credentials:'omit',signal:AbortSignal.timeout(12000)});
  if (!res.ok) throw new Error('Puzzle unavailable');
  const data = await res.json();
  daily = validate(data);
  try { localStorage.setItem(key,JSON.stringify({time:Date.now(),data})); } catch { /* Continue without caching. */ }
  return daily;
}

async function getPractice(level) {
  if (!bank) {
    bank = fetch(new URL('./chess-practice.v1.json', import.meta.url),{signal:AbortSignal.timeout(10000)})
      .then(r => { if (!r.ok) throw new Error('Practice puzzles unavailable'); return r.json(); })
      .catch(error => { bank = null; throw error; });
  }
  const puzzles = (await bank)[level];
  const [id,fen,lastMove,rating,...solution] = puzzles[indices[level] % puzzles.length];
  return validate({puzzle:{id,fen,lastMove,rating,solution}});
}

async function choose(level, advance = false) {
  if (!advance && level === active && !play.hidden) return;
  const token = ++request;
  clearTimeout(replyTimer);
  active = level;
  if (advance) indices[level]++;
  levels.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.chessLevel === level)));
  phase = 'loading';
  play.hidden = true;
  next.hidden = true;
  source.href = level === 'daily' ? 'https://lichess.org/training/daily' : 'https://lichess.org/training';
  message('Loading ' + names[level] + '…');
  try {
    const puzzle = await (level === 'daily' ? getDaily() : getPractice(level));
    if (token !== request) return;
    model = puzzle;
    source.href = 'https://lichess.org/training/' + model.id;
    next.hidden = level === 'daily';
    play.hidden = false;
    restart();
    if (advance) next.focus({preventScroll:true});
  } catch {
    if (token === request) message(names[level] + ' couldn’t load. Select it again to retry or play on Lichess.');
  }
}
levels.hidden = false;
levels.addEventListener('click', event => {
  const button = event.target.closest('[data-chess-level]');
  if (button) choose(button.dataset.chessLevel);
});
next.addEventListener('click', () => { if (active && active !== 'daily') choose(active,true); });
