const ALL = 511;
const rows = Array.from({length:9}, (_,r) => Array.from({length:9}, (_,c) => 9*r+c));
const cols = Array.from({length:9}, (_,c) => Array.from({length:9}, (_,r) => 9*r+c));
const boxes = Array.from({length:9}, (_,b) => Array.from({length:9}, (_,n) =>
  (3*Math.floor(b/3)+Math.floor(n/3))*9 + 3*(b%3) + n%3));
export const units = [...rows,...cols,...boxes];
const peers = Array.from({length:81}, (_,i) => units.filter(group => group.includes(i)));
const boxOf = i => 3*Math.floor(i/27) + Math.floor(i%9/3);
const bit = n => 1 << (n-1);
const digit = mask => 32 - Math.clz32(mask);
const count = new Uint8Array(512);
for (let n=1;n<512;n++) count[n]=count[n>>1]+(n&1);

export function uniqueCount(values) {
  const grid = values.slice();
  const r=new Int32Array(9), c=new Int32Array(9), b=new Int32Array(9);
  for (let i=0;i<81;i++) if (grid[i]) {
    const x=Math.floor(i/9),y=i%9,z=boxOf(i),m=bit(grid[i]);
    if ((r[x]|c[y]|b[z])&m) return 0;
    r[x]|=m;c[y]|=m;b[z]|=m;
  }
  let visits=0;
  function solve() {
    if (++visits>12000) return 2;
    let best=-1, opts=0, few=10;
    for (let i=0;i<81;i++) if (!grid[i]) {
      const m=ALL&~(r[Math.floor(i/9)]|c[i%9]|b[boxOf(i)]), n=count[m];
      if (!n) return 0;
      if (n<few) {best=i;opts=m;few=n;if(n===1)break;}
    }
    if (best<0) return 1;
    const x=Math.floor(best/9),y=best%9,z=boxOf(best);
    let total=0;
    while (opts && total<2) {
      const m=opts&-opts;opts^=m;
      grid[best]=digit(m);r[x]|=m;c[y]|=m;b[z]|=m;
      total+=solve();
      grid[best]=0;r[x]^=m;c[y]^=m;b[z]^=m;
    }
    return Math.min(total,2);
  }
  return solve();
}

export function logicalTier(values) {
  const grid=values.slice();
  let usedHidden=false;
  for (;;) {
    const masks=new Int32Array(81);
    let remaining=0;
    for(let i=0;i<81;i++) if(!grid[i]) {
      remaining++;
      let used=0;
      for(const group of peers[i]) for(const j of group) if(grid[j]) used|=bit(grid[j]);
      masks[i]=ALL&~used;
    }
    if (!remaining) return usedHidden ? 'medium' : 'easy';
    const forced=masks.findIndex(m=>m && !(m&(m-1)));
    if (forced>=0) {grid[forced]=digit(masks[forced]);continue;}
    let found=false;
    outer:for(const group of units) {
      let once=0,twice=0;
      for(const i of group) {twice|=once&masks[i];once|=masks[i];}
      const only=once&~twice;
      if (!only) continue;
      for(const i of group) if (masks[i]&only) {
        const n=masks[i]&only;grid[i]=digit(n&-n);found=true;usedHidden=true;break outer;
      }
    }
    if (!found) return 'hard';
  }
}

function rng(key) {
  let state=2166136261;
  for(const ch of key) state=Math.imul(state^ch.charCodeAt(0),16777619);
  return () => {
    state=(state+0x6D2B79F5)|0;
    let t=Math.imul(state^(state>>>15),1|state);
    t^=t+Math.imul(t^(t>>>7),61|t);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
function shuffle(values, random) {
  const a=values.slice();
  for (let i=a.length-1;i>0;i--) {
    const j=Math.floor(random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
const sequence=n=>Array.from({length:n},(_,i)=>i);
const order=random=>shuffle([0,1,2],random).flatMap(b=>shuffle([0,1,2],random).map(i=>3*b+i));
function solved(random) {
  const digits=shuffle(sequence(9),random).map(i=>i+1);
  const rs=order(random),cs=order(random);
  return rs.flatMap(r=>cs.map(c=>digits[(r*3+Math.floor(r/3)+c)%9]));
}
export const levels={easy:40,medium:31,hard:26};
export function buildPuzzle(day,level) {
  if (!Object.hasOwn(levels,level)) throw new Error('Unknown difficulty');
  const random=rng('NewsDropSudoku-v1|' + day + '|' + level),target=levels[level];
  let closest=null;
  for(let attempt=0;attempt<24;attempt++) {
    const solution=solved(random),givens=solution.slice();
    let remaining=81;
    for(const i of shuffle(sequence(81),random)) {
      const n=givens[i];givens[i]=0;
      if(uniqueCount(givens)===1) remaining--;
      else givens[i]=n;
      if(remaining===target) break;
    }
    const tier=logicalTier(givens);
    const rank={easy:0,medium:1,hard:2};
    const cost=10*Math.abs(rank[level]-rank[tier])+remaining-target;
    const candidate={givens,solution,tier,cost};
    if (!closest || cost<closest.cost) closest=candidate;
    if(cost===0)break;
  }
  return closest;
}
