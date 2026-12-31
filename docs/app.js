'use strict';
{
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const r2=x=>Math.round((x+Number.EPSILON)*100)/100;
const f=(x,d=2)=>x.toLocaleString('en-US',{maximumFractionDigits:d});
// What the eye button hides, only on the screen: 0 nothing, 1 the main amounts on top, 2 the amount of every box, 3 every amount.
// mo() writes a main amount, bo() the amount of a box or godam fabric, lo() any other amount. List PDF, Excel and backup always hold the real numbers.
let hid=0;const HID='••••',mo=x=>hid&1?HID:f(x),bo=x=>hid&2?HID:f(x),lo=x=>hid===3?HID:f(x);
const hm=t=>hid===3||hid===2&&['shop','godams','fabric','discounts'].includes(page)?String(t).replace(/(AED |amount )[−-]?[\d.,]*\d( \+ [−-]?[\d.,]*\d)*/g,'$1'+HID):t;
const sum=a=>a.reduce((s,x)=>s+x,0);

// ---- reading numbers: 8.5, 8,5, 1,148, and Persian or Arabic digits
function clean(s){return String(s).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/٫/g,'.').replace(/٬/g,'').replace(/،/g,',').replace(/[−–]/g,'-').replace(/\s/g,'')}
function num(s){
  s=clean(s);
  if(/^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(s))s=s.replace(/,/g,'');else if(/^\d*,\d+$/.test(s))s=s.replace(',','.');
  return /^(\d+\.?\d*|\.\d+)$/.test(s)?+s:NaN;
}
// "4x25" is four rolls of 25; "56+11.5-2" gives m [56,11.5] and d [2]. In the metres, d was sold and is kept as -2
function terms(s){
  s=clean(s);const out={m:[],d:[]},re=/([+-]?)([^+-]+)/g;let x,len=0;
  while(x=re.exec(s)){len+=x[0].length;const M=/^(\d{1,3})[x×*](.+)$/i.exec(x[2]),v=num(M?M[2]:x[2]);if(!(v>0))return null;for(let n=M?+M[1]:1;n>0;n--)(x[1]==='-'?out.d:out.m).push(v)}
  return len&&(len===s.length||(len===s.length-1&&/[+-]$/.test(s)))?out:null;
}

const metres=s=>{const t=terms(s);return t&&[...t.m,...t.d.map(x=>-x)]},plus=m=>(m||[]).filter(x=>x>=0),sold=m=>(m||[]).filter(x=>x<0).map(x=>-x);
// a box or a godam fabric with pc counts pieces: the same numbers and the same price, only another word
const un=(x,o)=>o?.pc?(Math.abs(x)===1?' piece':' pieces'):' m',qU=(x,o)=>f(x)+un(x,o);
const below=(have,off,o)=>`Only ${qU(Math.max(0,r2(have)),o)} are here, so you cannot take off ${f(r2(off))}.`;

// ---- calculation
// what can be on the scale with the fabric: [short name, for one, for more, its weight in the saved weights]
const KIND={p:['Patti','patti','patti','pw'],r:['Roll 58″','Roll 58″','Roll 58″','rw'],q:['Roll 44″','Roll 44″','Roll 44″','qw']};
const kinds=(n,k)=>f(n)+(k==='p'?' patti':' × '+KIND[k][0]);
const tare=w=>w.r*(w.rw||0)+w.p*(w.pw||0)+(w.q||0)*(w.qw||0);
const net=w=>w.x??Math.max(0,w.k-tare(w));
const sangKg=b=>!(b.sk>0)?0:!b.sc?b.sk:b.se==null?0:Math.max(0,Math.round((b.sk-b.sc*b.se)*1e6)/1e6); // fabric only: without its rolls or patti
function calc(b){
  const dk=sum(b.dk||[]),da=sum(b.da||[]),sg=sangKg(b),q=b.sm>0&&sg>0?b.sm/sg:0,kg=sum(b.w.map(net))-dk,wm=kg*q,gross=sum(b.m)+wm,off=sum(b.d),met=r2(gross-off),amt=sum(b.a),offM=r2(off+dk*q);
  return{q,kg,wm,gross,off,met,amt,dk,da,offM,dv:r2(offM*(b.p||0)+da),total:r2(met*(b.p||0)+amt-da)};
}
const hasOff=b=>b.d.length||b.dk?.length||b.da?.length;

// ---- data: every change goes to this device at once, then online. Each account has its own drawer on the device.
const NS='u.'+SB.uid+'.',nsk=k=>k==='sb.look'?k:NS+k;
const LS={get(k,d){try{return JSON.parse(localStorage.getItem(nsk(k)))??d}catch{return d}},set(k,v){if(LS.off)return false;try{localStorage.setItem(nsk(k),JSON.stringify(v));return true}catch{return false}},del(k){try{localStorage.removeItem(nsk(k))}catch{}},keys(p){const o=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(NS+p))o.push(k.slice((NS+p).length))}}catch{}return o}};
const blank=o=>({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),c:Date.now(),t:0,n:'',p:null,m:[],w:[],a:[],d:[],sm:null,sk:null,cm:false,ca:false,tab:'m',y:Y,...own(),...o});
const boxes=new Map();for(const id of LS.keys('sb.d.')){const b=LS.get('sb.d.'+id);if(b)boxes.set(b.id,b)}
// 'sb.b.<id>' marks a page that is not online yet, and holds the online copy it was changed from
const dirty=new Set(LS.keys('sb.b.').filter(id=>boxes.has(id)));
const base=new Map(),rev=new Map();for(const[id,b]of boxes){base.set(id,dirty.has(id)?LS.get('sb.b.'+id,null):JSON.stringify(b));const r=LS.get('sb.r.'+id,0);if(r)rev.set(id,r)}
let Y=LS.get('sb.year',new Date().getFullYear()),FI=LS.get('sb.file','main'),page='home';const inF=d=>(d.f||'main')===FI;
let cur=null,edit=null,view='all',busy=false,online=false,slow=false,failed=false,tooBig=false;
const wt={get rw(){return boxes.get('weights')?.rw??null},get pw(){return boxes.get('weights')?.pw??null},get qw(){return boxes.get('weights')?.qw??null}}; // kg of one empty Roll 58″, patti and Roll 44″
const live=(y=Y)=>[...boxes.values()].filter(b=>!b.del&&!b.k&&b.y===y&&inF(b));
// a box can have its own weights in b.ew; without one it uses the usual weight
const ewOf=b=>b?.ew&&Object.keys(b.ew).length?b.ew:null,wv=k=>ewOf(cur)?.[k]??wt[k];
const used=b=>b.n||b.p!=null||b.m.length||b.w.length||b.a.length||hasOff(b)||b.sm||b.sk||b.sc;
const copy=x=>JSON.parse(JSON.stringify(x));

const noRoom=new Set(),kept=(id,ok)=>{ok?noRoom.delete(id):noRoom.add(id);return ok}; // pages this device could not write down
const localOk=()=>![...noRoom].some(id=>dirty.has(id));
// ---- last changes: a small diary, one for each kind of page and year, on all devices
// Lists are written down at once. Boxes and pages that save while typing are written down when you leave them, so one change is one line.
const seen=new Map(),liveWas=new Map(),LIVE=['final','share','people','decor'];
const isBox=b=>!b.k&&Array.isArray(b.m)&&Array.isArray(b.w),isLive=b=>isBox(b)||LIVE.includes(b.k);
const tracked=b=>isLive(b)||Array.isArray(b.rows)&&(b.k==='godam'||b.k==='custom'||b.k==='assets'||b.k==='list'&&b.l!=='count');
const seeNow=b=>{if(tracked(b))seen.set(b.id,JSON.stringify(b))};
for(const b of boxes.values())seeNow(b);
const logId=b=>(b.f?b.f+'~':'')+(b.sy||b.y||'all')+'-log-'+(isBox(b)?'shop':b.k==='godam'?'godams':b.k==='custom'?'x-'+b.id:b.k==='list'?b.l:b.k);
const rowName=r=>r.n||r.a||(r.d?mon(r.d):'')||'No name';
const rowsOf=d=>d.k==='final'?[...(d.have||[]),...(d.owe||[])]:d.k==='decor'?[...(d.rows||[]),...(d.offs||[]).map(r=>({...r,a:r.a||'Taken off'}))]:d.k==='share'?(d.rows||[]).map(r=>({...r,a:r.n,n:undefined})):d.rows||[];
const unit=(d,v)=>v==null?'':d.k==='people'?f(v)+'%':'AED '+f(v);
const onIt=w=>['r','p','q'].map(k=>w[k]?', '+kinds(w[k],k):'').join('');
const rollsT=(m,o)=>{const g=sold(m),n=plus(m).length,t=runs(plus(m))+un(n===1?plus(m)[0]:2,o)+(g.length?g.map(x=>' − '+f(x)).join('')+(o?.pc?' sold':' m sold'):'');return n>1?(t.length<50?t:qU(sum(m),o))+(o?.pc?'':' ('+n+' rolls)'):t},kgT=w=>f(w.k)+' kg'+onIt(w)+(w.x!=null?', fabric '+f(w.x)+' kg':'');
const listD=d=>d.k==='list'?LISTS[d.l]:LISTS[d.k]||{f:[['a','Name'],['b','Note'],['d','Date']]};
// the exact thing, in the words you know it by
const rowTitle=(r,d)=>isBox(d)?(r.n||'Box without a name')+(r.p!=null?', price '+f(r.p,3):''):r.m?(r.n||'No name')+(r.p?', price '+f(r.p,3):''):listD(d).m?mon(r.d)+(r.a?', '+r.a:''):rowName(r)+(d.k==='final'?(d.owe||[]).some(z=>z.i===r.i)?' (what we owe)':' (what we have)':d.k==='share'?', share of '+d.sy:d.k==='decor'&&r.y?', '+r.y:d.l==='staff'&&r.o?r.v<0?', added to the salary':', took money':d.l==='left'?r.o?', paid to them':', profit of '+r.y:'');
const rowText=(r,d)=>isBox(d)?[r.m.length?rollsT(r.m,r):'',r.w.map(kgT).join(' + '),r.a.length?'amount '+r.a.map(x=>f(x)).join(' + '):'','total AED '+f(calc(r).total)].filter(Boolean).join(', '):r.m?(r.m.length?rollsT(r.m,r)+', ':'')+'total AED '+f(gv(r)):[unit(d,r.o&&r.v<0?-r.v:r.v),...listD(d).f.filter(([k])=>k==='b'||k==='mn'||k==='d'&&!listD(d).m).map(([k,l])=>r[k]?l+' '+r[k]:''),d.l==='staff'&&r.d?dayT(r.d):'',d.l==='staff'&&r.b||''].filter(Boolean).join(', ');
// which one of a row of numbers was changed, added or removed
function partDiff(a,b,name,t){
  a=(a||[]).slice(0,300);b=(b||[]).slice(0,300);const n=a.length,m=b.length,S=(x,y)=>JSON.stringify(x)===JSON.stringify(y),L=Array.from({length:n+1},()=>new Uint16Array(m+1)),out=[];
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=S(a[i],b[j])?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  let i=0,j=0;while(i<n||j<m){
    if(i<n&&j<m&&S(a[i],b[j])){i++;j++;continue}const A=[],B=[];
    while((i<n||j<m)&&!(i<n&&j<m&&S(a[i],b[j])))if(j>=m||i<n&&L[i+1][j]>=L[i][j+1])A.push(i++);else B.push(j++);
    const k=Math.min(A.length,B.length);for(let q=0;q<k;q++)out.push([name+' '+(B[q]+1),t(a[A[q]]),t(b[B[q]])]);
    for(const q of A.slice(k))out.push([name==='Sold'?'Sold, taken away again':name+' '+(q+1)+' removed',t(a[q])]);for(const q of B.slice(k))out.push([name==='Sold'?'Sold':name+' '+(q+1)+' added',t(b[q])]);
  }
  return out;
}
// every field that changed: [name of the field, before, now]
function rowDiff(o,n,d){
  const out=[],add=(l,a,b)=>{if((a||'')!==(b||''))out.push([l,a||'empty',b||'empty'])},M=x=>qU(x,n),P=x=>x==null?'':f(x,3);
  if(isBox(d)||n.m||o.m){
    add('Name',o.n,n.n);add('Price',P(o.p),P(n.p));if(!!o.pc!==!!n.pc)add('Counted in',o.pc?'pieces':'metres',n.pc?'pieces':'metres');out.push(...partDiff(plus(o.m),plus(n.m),n.pc?'Number':'Roll',M),...partDiff(sold(o.m),sold(n.m),'Sold',M));
    if(isBox(d)){out.push(...partDiff(o.w,n.w,'Weighing',kgT).filter(([,x,y])=>x!==y),...partDiff(o.a,n.a,'Amount',x=>'AED '+f(x)),...partDiff(o.d,n.d,'Discount',M),...partDiff(o.dk,n.dk,'Discount',x=>f(x)+' kg'),...partDiff(o.da,n.da,'Discount',x=>'AED '+f(x)));
      {const T=b=>['p','r','q'].filter(z=>b.ew?.[KIND[z][3]]!=null).map(z=>KIND[z][0]+' '+f(b.ew[KIND[z][3]],3)+' kg').join(', ');add('Own weight for this box',T(o),T(n))}add('Sang metres',P(o.sm),P(n.sm));add('Sang kg',P(o.sk),P(n.sk));{const T=b=>b.sc?kinds(b.sc,b.sg)+(b.se!=null?', '+f(b.se,3)+' kg each':''):'';add('On the scale with the sang',T(o),T(n))}
      add('Total','AED '+f(calc(o).total),'AED '+f(calc(n).total));if(!!o.cm!==!!n.cm)out.push([n.cm?'Ticked: metres checked':'Tick taken off: metres checked']);if(!!o.ca!==!!n.ca)out.push([n.ca?'Ticked: amount right':'Tick taken off: amount right'])}
    else{if(o.m?.length!==n.m?.length||sold(n.m).length)add(n.pc?'All pieces':'All metres',M(gm(o)),M(gm(n)));add('Total','AED '+f(gv(o)),'AED '+f(gv(n)))}
  }else{
    const D=listD(d),lb=k=>D.f.find(z=>z[0]===k)?.[1];
    add(d.k==='final'?'Name of the line':lb('a')||'Name',o.a,n.a);add(d.k==='people'?'Share':n.o?'Amount':D.v||'Amount',unit(d,o.v),unit(d,n.v));if(n.o&&d.l==='staff')add('Note',o.b,n.b);
    add('Money in the shop',o.cap==null?'':'AED '+f(o.cap),n.cap==null?'':'AED '+f(n.cap));add(lb('b')||'Note',o.b,n.b);add(lb('d')||'Date',mon(o.d),mon(n.d));add('How many months',o.mn&&f(o.mn),n.mn&&f(n.mn));add('Paid by',o.how,n.how);add('Cheque number',o.no,n.no);
  }
  const F0=new Map((o.files||[]).map(x=>[x.i,x])),F1=new Map((n.files||[]).map(x=>[x.i,x]));for(const x of F1.values())if(!F0.has(x.i))out.push(['File added',x.n]);for(const x of F0.values())if(!F1.has(x.i))out.push(['File removed',x.n]);
  return out.length>12?[...out.slice(0,11),['and '+(out.length-11)+' more']]:out;
}
function track(b){
  if(!tracked(b))return;const was=seen.get(b.id)||null;seeNow(b);if(track.off)return;
  if(track.undo){liveWas.delete(b.id);const L=boxes.get(logId(b)),e=L&&!L.del&&L.rows.at(-1);if(e&&Date.now()-e.at<6e4){let n=L.rows.length;while(n&&L.rows[n-1].at===e.at&&(!e.g||L.rows[n-1].g===e.g))n--;L.rows=L.rows.slice(0,n);save(L)}return}
  if(isLive(b)){if(!liveWas.has(b.id))liveWas.set(b.id,was);return}
  diary(b,was&&JSON.parse(was));
}
const namesT=m=>m.slice(0,8).map(e=>e.n).join(' · ')+(m.length>8?' and '+(m.length-8)+' more':'');
function flushLive(but){for(const[id,w]of[...liveWas])if(id!==but){liveWas.delete(id);const b=boxes.get(id);if(b)diary(b,w&&JSON.parse(w))}}
function diary(b,o){
  const E=[],g=b.k==='godam',put=(w,r,x)=>E.push({w,r:r.i||r.id,n:rowTitle(r,b),...(Array.isArray(x)?{c:x}:{x})}),off=x=>!x||x.del;
  if(isBox(b)){if(off(o)&&off(b))return;if(off(o)){if(used(b))put('add',b,rowText(b,b))}else if(b.del)put('del',o,rowText(o,o));else{const x=rowDiff(o,b,b);if(x.length)put('chg',b,x)}}
  else{
    if(g&&!o)E.push({w:'gadd',n:b.n});else if(o&&!!o.del!==!!b.del){if(g)E.push({w:b.del?'gdel':'gadd',n:b.n})}else if(g&&o.n!==b.n)E.push({w:'chg',n:'Godam '+b.n,c:[['Name of the godam',o.n,b.n]]});
    if(b.k==='share'&&(o?.profit??null)!==(b.profit??null))E.push({w:'chg',n:'Profit of '+b.sy,c:[['Profit',o?.profit==null?'empty':'AED '+f(o.profit),b.profit==null?'empty':'AED '+f(b.profit)]]});
    if(!b.del&&!o?.del){const O=new Map(rowsOf(o||{k:b.k}).map(r=>[r.i,r])),R=rowsOf(b),N=new Set(R.map(r=>r.i)),quiet=b.k==='final'||b.k==='share';
      for(const r of R){const q=O.get(r.i);if(!q){if(!(quiet&&r.v==null))put('add',r,rowText(r,b))}else{const x=eq(q,r)?[]:rowDiff(q,r,b);if(x.length)put('chg',r,x)}}
      for(const r of O.values())if(!N.has(r.i)&&!(quiet&&r.v==null))put('del',r,rowText(r,b))}
  }
  if(!E.length)return;
  const id=logId(b),p=boxes.get(id),L=p&&!p.del?p:{id,k:'log',t:p?.t||0,...(b.y?{y:b.y}:{}),...(b.f?{f:b.f}:{}),rows:[]},at=Date.now();
  let list=E;for(const w of['add','del']){const m=E.filter(e=>e.w===w);if(m.length>5)list=[...list.filter(e=>e.w!==w),{w,n:m.length+' lines',x:namesT(m)}]}
  for(const e of list)L.rows.push({i:rid(),at,dv:/Mobi|Android|iPhone|iPad/.test(navigator.userAgent)?'phone':'computer',...(g?{g:b.id}:{}),...e});
  if(L.rows.length>200)L.rows=L.rows.slice(-120);save(L);
}
function persist(b){if(b)kept(b.id,LS.set('sb.d.'+b.id,b));status()}
function save(b){
  b.t=Math.max(Date.now(),(b.t||0)+1);boxes.set(b.id,b);track(b);
  const mark=dirty.has(b.id)&&!noRoom.has(b.id)||LS.set('sb.b.'+b.id,base.get(b.id)??null);dirty.add(b.id); // the mark first: a page without it would never go online
  persist(b);if(!mark){noRoom.add(b.id);status()}jot(b.id);clearTimeout(save.h);save.h=setTimeout(sync,250);
}
const settled=(id,json,r)=>{base.set(id,json);rev.set(id,r);LS.set('sb.r.'+id,r)};
const clean1=id=>{dirty.delete(id);LS.del('sb.b.'+id);jot(id)};
// The browser writes localStorage down only after some seconds. A second note in its database is written at once, so a crash loses nothing.
const jot=id=>{if(!LS.off)ddb('readwrite',s=>dirty.has(id)?s.put({b:copy(boxes.get(id)),o:base.get(id)??null},id):s.delete(id),'u').catch(()=>{})};
async function jotted(){
  let K,V;try{[K,V]=[await ddb('readonly',s=>s.getAllKeys(),'u'),await ddb('readonly',s=>s.getAll(),'u')]}catch{return}
  let ch=false;K.forEach((id,n)=>{const{b,o}=V[n],now=boxes.get(id);if(now&&dirty.has(id)&&now.t>=b.t||now&&!dirty.has(id)&&(now.t>b.t||eq(now,b)))return jot(id);
    boxes.set(id,b);seeNow(b);dirty.add(id);base.set(id,o);LS.set('sb.b.'+id,o);persist(b);ch=true});
  if(ch&&!cur){pickYear();render()}
}

// ---- two devices changed the same page. Different lines or fields: both stay. The same field: the newer one stays and the other is shown to you.
const eq=(a,b)=>{if(a===b||(a??null)===(b??null))return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const k=new Set([...Object.keys(a),...Object.keys(b)]);for(const x of k)if(!eq(a[x],b[x]))return false;return true};
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x),lines=x=>Array.isArray(x)&&x.every(r=>obj(r)&&r.i);
function merge3(b,m,t,mineNew,path,out){
  if(eq(m,t)||eq(t,b))return m;if(eq(m,b))return t;
  if(obj(m)&&obj(t)){const o={};for(const k of new Set([...Object.keys(t),...Object.keys(m)])){const v=merge3(obj(b)?b[k]:undefined,m[k],t[k],mineNew,[...path,k],out);if(v!==undefined)o[k]=v}return o}
  if(lines(m)&&lines(t)&&(m.length||t.length)){
    const by=a=>new Map((lines(a)?a:[]).map(r=>[r.i,r])),B=by(b),M=by(m),T=by(t),ids=(a,o)=>a.filter(r=>o.has(r.i)&&B.has(r.i)).map(r=>r.i).join();
    const moved=lines(b)&&ids(t,M)===ids(b.filter(r=>T.has(r.i)),M),first=moved?m:t,rest=moved?t:m,out1=[];
    for(const i of new Set([...first,...rest].map(r=>r.i))){const x=M.get(i),y=T.get(i),z=B.get(i);
      if(x&&y)out1.push(merge3(z,x,y,mineNew,[...path,{i}],out));
      else if(!z||!eq(x||y,z))out1.push(x||y)} // added, or removed on one side but changed on the other: it stays
    return out1;
  }
  if(!['t','tab','nb','c'].includes(path.at(-1)))out.push({p:path,kept:(mineNew?m:t)??null,lost:(mineNew?t:m)??null});
  return mineNew?m:t;
}
function join2(b,m,t){
  const out=[],M={...m},T={...t};delete M.nb;delete T.nb;
  if(!b?.del&&!!M.del!==!!T.del){const alive=M.del?T:M,x=copy(alive),y=copy(b||{});delete x.t;delete y.t;if(b&&!eq(x,y)){delete M.del;delete T.del}} // deleted here, changed there: keep it
  const r=merge3(b,M,T,m.t>=t.t,[],out);r.t=Math.max(m.t||0,t.t||0);return{r,out};
}
function mergeRows(a,b){for(const k of['rows','have','owe','offs'])if(b[k]?.length){const res=k==='have'||k==='owe',mine=(a[k]||[]).filter(x=>!res||x.v!=null),h=new Set(mine.map(x=>x.i));a[k]=[...b[k].filter(x=>!h.has(x.i)&&!(res&&mine.some(z=>z.a===x.a))),...mine]}}
let noCur=false,dbFull=false;
const flying=new Map(),KEEP=['clash','pin','bkp']; // pages that are not shop numbers
function arrive(id,data,r){ // a page as it is online now. Returns true when the screen has to change
  if((rev.get(id)||0)>=r)return false;const json=JSON.stringify(data),mine=boxes.get(id);let n=data,out=[];
  if(mine&&dirty.has(id)){
    const fl=flying.get(id),b0=base.get(id);let b=b0?JSON.parse(b0):null;
    if(fl&&eq(JSON.parse(fl),data))b=data; // our own change did arrive, only the answer was lost
    if(!b&&mine.nb){n=copy(data);mergeRows(n,mine);n.t=Math.max(data.t||0,mine.t||0)}else({r:n,out}=join2(b,copy(mine),data));
    const x=copy(n),y=copy(data);delete x.t;delete y.t;const same1=eq(x,y);if(same1)n=data;
    boxes.set(id,n);seeNow(n);persist(n);if(same1)clean1(id);else if(!LS.set('sb.b.'+id,json))noRoom.add(id);
  }else{boxes.set(id,n);seeNow(n);persist(n)}
  if(!noRoom.has(id))settled(id,json,r);else{base.set(id,json);rev.set(id,r);LS.del('sb.r.'+id);LS.del('sb.cur');noCur=true}if(dirty.has(id))jot(id); // no room on this device: ask for everything again next time
  if(cur?.id===id){cur=boxes.get(id);edit=null;cur.del?leave():fill(true)}
  if(out.length&&!KEEP.includes(id)){const c=boxes.get('clash')||{id:'clash',k:'clash',t:0,rows:[]};c.rows=[...c.rows,...out.map(o=>({i:rid(),id,...o,at:Date.now()}))].slice(-200);save(c);toast('Changed on two devices. Look at the first page.')}
  return true;
}
const T=()=>SB.c.from('docs');
addEventListener('offline',status);
async function pull(){
  const all1=Date.now()-LS.get('sb.full',0)>864e5; // once a day everything is compared, not only what is new
  let from=all1?null:LS.get('sb.cur',null),ch=false,last=from;const lap=from&&new Date(Date.parse(from)-12e4).toISOString();
  for(let a=0;;a+=500){
    let q=T().select(lap?'id,rev,updated_at':'id,data,rev,updated_at').order('updated_at').order('id').range(a,a+499);if(lap)q=q.gte('updated_at',lap);q=q.retry(false);
    const{data,error}=await q;if(error)throw error;
    if(lap){ // first only the list of what is new, then those pages. So asking often costs almost nothing.
      const need=data.filter(d=>(rev.get(d.id)||0)<d.rev).map(d=>d.id);
      for(let i=0;i<need.length;i+=40){const r=await T().select('id,data,rev').in('id',need.slice(i,i+40)).retry(false);if(r.error)throw r.error;for(const d of r.data)ch=arrive(d.id,d.data,d.rev)||ch}
      if(data.length)last=data.at(-1).updated_at;
    }else for(const d of data){ch=arrive(d.id,d.data,d.rev)||ch;last=d.updated_at}
    if(data.length<500)break;
  }
  if(last!==from&&!noCur)LS.set('sb.cur',last);if(all1&&!noCur)LS.set('sb.full',Date.now());
  if(!online){online=true;for(const b of boxes.values())delete b.nb;if(locked()||page==='home')ch=true}
  if(ch)redraw();
}
async function push(){
  const now=[...dirty].filter(id=>boxes.has(id)),fresh=now.filter(id=>!rev.get(id));tooBig=false;let ch=false;
  const sent=id=>{const j=JSON.stringify(boxes.get(id));flying.set(id,j);return JSON.parse(j)};
  const done=(id,r)=>{const j=flying.get(id);flying.delete(id);settled(id,j,r);tell();if(JSON.stringify(boxes.get(id))===j)clean1(id);else{LS.set('sb.b.'+id,j);jot(id)}};
  const again=async id=>{const{data,error}=await T().select('data,rev').eq('id',id).retry(false).maybeSingle();if(error)throw error;if(data){if((rev.get(id)||0)>data.rev)rev.set(id,0);ch=arrive(id,data.data,data.rev)||ch}else{rev.delete(id);LS.del('sb.r.'+id)}flying.delete(id)};
  const bad=e=>{if(e.code==='23514'){tooBig=true;return}throw e};
  for(let a=0;a<fresh.length;a+=40){
    const part=fresh.slice(a,a+40),{data,error}=await T().upsert(part.map(id=>({id,data:sent(id)})),{onConflict:'user_id,id',ignoreDuplicates:true,defaultToNull:false}).select('id,rev');
    if(error){if(part.length>1&&error.code==='23514'){for(const id of part){const r=await T().insert({id,data:sent(id)}).select('id,rev');if(r.error)r.error.code==='23505'?await again(id):bad(r.error);else done(id,r.data[0].rev)}continue}bad(error);continue}
    const ok=new Set(data.map(d=>d.id));for(const d of data)done(d.id,d.rev);for(const id of part)if(!ok.has(id))await again(id);
  }
  for(const id of now){if(fresh.includes(id)||!dirty.has(id))continue;
    const{data,error}=await T().update({data:sent(id)}).eq('id',id).eq('rev',rev.get(id)).select('rev');
    if(error)bad(error);else if(data.length)done(id,data[0].rev);else await again(id);
  }
  if(ch)redraw();
}
// news from another device waits while a name is half typed, so the letters stay
const typing=()=>{const a=document.activeElement;return!!a&&$('pg').contains(a)&&a.matches('input:not([data-keep]),textarea[data-nt]')&&a.value!==a.defaultValue};
function redraw(){pickYear();if(typing()){redraw.late=true;return}redraw.late=false;render()}
addEventListener('focusout',()=>setTimeout(()=>{if(redraw.late&&!typing())redraw()}));
// ---- the devices of one account call each other: "something is new". Only the call goes this way, never a number; each device then asks the database.
let near=false;const line=SB.c.channel('sb-'+SB.uid);
function tell(){clearTimeout(tell.h);tell.h=setTimeout(()=>{if(near)line.send({type:'broadcast',event:'new',payload:{}}).catch(()=>{})},30)}
line.on('broadcast',{event:'new'},()=>{if(document.hidden||failed)return;clearTimeout(line.h);line.h=setTimeout(sync,60)});
const listen=()=>line.subscribe(s=>{const was=near;near=s==='SUBSCRIBED';if(near&&!was)sync();else if(was&&!near&&!busy&&!failed){clearTimeout(sync.h);sync.h=setTimeout(sync,2e3)}}); // back on the line: ask for what was missed
let wait=4000,asleep=false;
const sleepH=`<div class="sleep">${$('asleep').innerHTML}</div>`;
async function sync(){
  if(busy){sync.more=true;return}busy=true;sync.more=false;status();if(!sync.j){sync.j=true;await jotted()}
  try{await pull();await push();await syncFiles();failed=dbFull=false;daily();wait=4000;if(asleep){asleep=false;if(page==='home')render()}}catch(e){failed=true;dbFull=e?.code==='25006';wait=Math.min(wait*2,6e4);SB.asleep(e).then(z=>{if(z!==asleep){asleep=z;if(page==='home')render()}status()})}
  busy=false;status();clearTimeout(sync.h);
  const left=[...dirty].length||pending().length;
  sync.h=setTimeout(sync,failed?wait:sync.more?100:left&&!tooBig?600:document.hidden?3e5:near?2e4:6e3);
}
const pending=()=>LS.keys('sb.fp.');
const things=n=>n+(n===1?' change is':' changes are');
function status(){
  const n=dirty.size+pending().length,off=failed||navigator.onLine===false;
  const t=!localOk()?'Not saved! Keep this page open':asleep?(n?things(n)+' only on this device':'The online service is asleep'):!online&&!boxes.size?(slow||failed?'Your numbers have not loaded. Check the internet.':'Loading your numbers…'):tooBig?'One page is too big to go online. Remove a file or the logo.':!n&&online&&!failed&&navigator.onLine!==false?'Saved online':!n?'No internet. You can keep working.':off?things(n)+' only on this device':'Saving online…';
  const c=t==='Saved online'?'sok':t==='Saving online…'||t.startsWith('Loading')?'':'swarn';
  if(!n)status.since=0;else if(!status.since){status.since=Date.now();for(const w of[5100,20100])setTimeout(status,w)}
  const age=status.since?Date.now()-status.since:0,bad=!localOk()||tooBig||n&&(dbFull||(off||asleep)&&age>5e3),slow1=n&&age>2e4;
  for(const i of['st','st2','st3','st5'])if($(i)){$(i).textContent=i==='st5'&&n&&c==='swarn'?'Not saved online yet':t;$(i).title=t;$(i).classList.toggle('sok',c==='sok');$(i).classList.toggle('sgo',!!n&&c!=='swarn'||t.startsWith('Loading'));$(i).classList.toggle('swarn',c==='swarn'&&!!n)}
  const B=$('sbar'),K=bad?'sbad':slow1?'swait':'',big=!K?'':!localOk()||tooBig?t:bad?'NOT saved online: '+n+(n===1?' change':' changes')+' only here':'Still not saved online… please wait';
  if(B.dataset.k!==K||B.textContent!==big){B.dataset.k=K;B.textContent=big;$('app').classList.toggle('sbon',!!K)}if($('st4'))$('st4').textContent=big;
  document.title=(bad?'NOT SAVED - ':'')+'Sange bezan';
  const u=$('unsent');if(u){u.hidden=localOk()&&!(n&&!asleep&&(off||dbFull));if(!u.hidden)u.innerHTML=!localOk()?'<h2>This device has no room left</h2><p>Keep this page open until it says "Saved online". Then remove old photos or apps from this device.</p>':dbFull?'<h2>The online space is full</h2><p>New changes stay only on this device. Save a backup and tell the person who runs the app.</p>':`<h2>${things(n)} only on this device</h2><p>They go online by themselves when the internet is back. Until then do not sign out, and do not clear this browser.</p>`}
}
addEventListener('beforeunload',e=>{if(!LS.off&&!SB.going&&(dirty.size||pending().length))e.preventDefault()});
SB.busy=()=>!!(dirty.size||pending().length||cur||ed2||openP||$('dlg').open||[...document.querySelectorAll('#pg [data-keep],#lock input')].some(e=>e.value)); // an update waits for this
SB.keep=()=>ui();
SB.stop=()=>{ui();clearTimeout(sync.h);clearTimeout(save.h);busy=true;LS.off=true;SB.c.removeAllChannels();if($('dlg').open)$('dlg').close();$('toast').hidden=true}; // the app was opened in another window of this browser

// ---- the things that were changed on two devices
const VN={n:'Name',a:'Name',p:'Price',m:'Metres',w:'Kg',v:'Amount',d:'Date or discount',b:'Phone or note',dk:'Discount in kg',da:'Discount in AED',sm:'Sang metres',sk:'Sang kg',sc:'Rolls or patti with the sang',sg:'Roll or patti',se:'Weight of one empty',ew:'Own weight for this box',rw:'Weight of a Roll 58″',pw:'Weight of a patti',qw:'Weight of a Roll 44″',cm:'Metres checked',ca:'Amount right',del:'Deleted',how:'Paid by',no:'Cheque number',profit:'Profit',cap:'Money in the shop',logo:'Logo',name:'Shop name',x:'Done',mn:'How many months',y:'Year',pc:'Counted in pieces'};
const vText=(k,v)=>v==null||v===''||Array.isArray(v)&&!v.length?'empty':v===true?'yes':v===false?'no':hid===3&&['v','cap','profit','da','a'].includes(k)&&(typeof v==='number'||Array.isArray(v))?HID:k==='logo'?'a picture':k==='sg'&&KIND[v]?KIND[v][1]:k==='ew'?['p','r','q'].filter(z=>v[KIND[z][3]]!=null).map(z=>KIND[z][0]+' '+f(v[KIND[z][3]],3)+' kg').join(', ')||'empty':k==='w'&&Array.isArray(v)?v.map(x=>f(net(x))).join(' + '):k==='m'&&Array.isArray(v)?runs(v):Array.isArray(v)?v.map(x=>typeof x==='object'?'…':typeof x==='number'?f(x):x).join(' + '):typeof v==='number'?f(v):String(v);
const KN={notes:'Notes',set:'Shop name and logo',weights:'Weight of roll and patti',steps:'Steps',people:'Partners'};
const docName=(id,d)=>!d?'Page':d.k?(KN[d.k]||d.n||d.name||sName(id.replace(/^.*~/,'').replace(/^\d{4}-/,'').replace(/^(share)-\d{4}$/,'$1'))||'Page')+(d.y||d.sy?' '+(d.y||d.sy):''):'Box '+(d.n||'without a name')+(d.y?' '+d.y:'');
function clashText(c){
  const d=boxes.get(c.id);let o=d,n=docName(c.id,d);
  for(const s of c.p){if(typeof s==='object'){o=(o||[]).find?.(r=>r.i===s.i);if(o)n+=', '+(o.a||o.n||'line')}else o=o?.[s]}
  const k=[...c.p].reverse().find(s=>typeof s==='string');return{n,k:VN[k]||'Value',kept:vText(k,c.kept),lost:vText(k,c.lost)};
}
const clashes=()=>boxes.get('clash')?.rows||[];
const clashH=()=>clashes().length?`<button class="go big clash" data-a="clash">${ico('M12 4L2.500 20h19zM12 10v4M12 17v.01')}<span>Changed on two devices<small>${clashes().length===1?'1 thing needs':clashes().length+' things need'} your look</small></span><i aria-hidden="true">›</i></button>`:'';
function clashAsk(){
  const d=$('dlg'),draw1=()=>{const R=clashes();if(!R.length){d.close();render();return}
    d.innerHTML=`<h2>Changed on two devices</h2><p>The newer one was kept. Choose the other one if it is right.</p><div class="cls">${R.map(c=>{const t=clashText(c);return`<div data-c="${esc(c.i)}"><b><bdi>${esc(t.n)}</bdi></b><p>${esc(t.k)}: kept <strong><bdi>${esc(t.kept)}</bdi></strong>, the other was <strong><bdi>${esc(t.lost)}</bdi></strong></p><div class="acts"><button class="sec" data-k="0">Keep it</button><button class="sec" data-k="1">Use the other</button></div></div>`}).join('')}</div><div class="acts"><button id="dno">Close</button></div>`;
    $('dno').onclick=()=>{d.close();render()};
    d.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const i=b.closest('[data-c]').dataset.c,D=boxes.get('clash'),c=D.rows.find(r=>r.i===i);
      if(b.dataset.k==='1'){const x=boxes.get(c.id);let o=x;for(const s of c.p.slice(0,-1))o=typeof s==='object'?o?.find?.(r=>r.i===s.i):o?.[s];const l=c.p.at(-1);if(o&&typeof l==='string'){o[l]=c.lost;save(x)}}
      D.rows=D.rows.filter(r=>r.i!==i);save(D);draw1()})};
  draw1();if(clashes().length)d.showModal();
}

// ---- your account
const accH=()=>`<div class="mid2"><h2>Your account</h2><p class="note" style="margin:0 0 12px"><bdi>${esc(SB.email)}</bdi></p><div class="acts pt0"><button class="sec" data-a="apin">${pinD()?'Change PIN':'Choose a PIN'}</button><button class="sec" data-a="apass">Change password</button><button class="sec" data-a="aout">Sign out</button><button class="sec" data-a="aall">Sign out on all devices</button></div><p class="note">Signing out also removes your numbers from this device. They stay in your account.</p><p class="note">App version: ${SB_VERSION}</p><div class="acts pt0"><button class="sec" data-a="upd">Look for a new version</button></div></div>`;
const unsentN=()=>dirty.size+pending().length;
const wipeOut=async scope=>{const{error}=await SB.c.auth.signOut({scope});if(error&&scope==='global')return toast('No connection. Try again when the internet is back.');
  clearTimeout(sync.h);clearTimeout(save.h);busy=true;LS.off=true;for(const k of LS.keys(''))LS.del(k);try{(await FDB).close();indexedDB.deleteDatabase(DBN)}catch{}try{(await DDB).close();indexedDB.deleteDatabase(DDN)}catch{}location.replace(location.pathname)};
// before leaving: what is not online yet is lost with signing out, so wait for it or save a backup first
function signOut(scope){
  flushLive();const d=$('dlg');let kind='',leave=false;
  const draw1=()=>{
    if(!d.open||!d.querySelector('#so'))return clearInterval(tm);const n=unsentN(),k=n?'n'+n+(leave?'w':'')+(failed||navigator.onLine===false):'ok';
    if(!n&&leave){clearInterval(tm);d.close();return void wipeOut(scope)}if(k===kind)return;kind=k;
    $('so').innerHTML=n?`<h2>Wait! Not saved online yet</h2><p class="sbig">${things(n)} only on this device. If you sign out now, ${n===1?'it is':'they are'} lost for ever.</p><p>${leave?'Waiting… You are signed out by itself when everything is saved.':failed||navigator.onLine===false?'There is no connection now. Go near the internet and wait, or save a backup file first.':'It takes only a moment.'}</p><div class="sos">${leave?'':'<button class="pri" id="sw">Wait until it is saved, then sign out</button>'}<button class="sec" id="sb1">Save a backup first</button><button class="sec" id="dno">Stay signed in</button><button class="del" id="sx">Sign out and lose ${n===1?'it':'them'}</button></div>`
      :`<h2>Sign out${scope==='global'?' on all devices':''}?</h2><p class="sbig ok1">✓ Everything is saved online.</p>${scope==='global'?'<p>Changes that are not online yet on your other devices would be lost. Look there first.</p>':''}${hasData()&&Date.now()-bkAt()>OLD?`<p>${bkAt()?'Your last backup file was saved '+daysAgo(bkAt())+'.':'You have no backup file yet.'} It is good to save one first.</p>`:''}<div class="sos"><button class="sec" id="sb1">Save a backup first</button><button class="pri" id="sy">Sign out</button><button class="sec" id="dno">Stay signed in</button></div>`;
    $('dno').onclick=()=>d.close();$('sb1').onclick=()=>{d.close();withPin(backupAsk)};
    if($('sw'))$('sw').onclick=()=>{leave=true;wait=4000;sync();draw1()};if($('sy'))$('sy').onclick=()=>{d.close();unsentN()?signOut(scope):wipeOut(scope)};if($('sx'))$('sx').onclick=()=>{d.close();wipeOut(scope)};
  };
  if(d.open)d.close();d.innerHTML='<div id="so"></div>';d.showModal();const tm=setInterval(draw1,400);draw1();if(unsentN())sync();
}
function savedAsk(){
  const n=unsentN(),d=$('dlg');d.innerHTML=`<h2>${n?things(n)+' not online yet':'Everything is saved online'}</h2><p>${n?'Keep the app open until the dot is green. Then it is safe to close it or to sign out.':'It is safe to close the app.'}</p><p class="note"><b>Green dot:</b> saved online. <b>Yellow dot:</b> saving now, wait a moment. A big coloured line comes only when something could not be saved online.</p><p class="note">On a phone the browser gives no warning when you close the app, so look for the green dot first. What you typed stays on this phone and goes online the next time you open the app.</p><div class="acts"><button class="sec" id="sb1">Save a backup</button><button class="pri" id="dno">OK</button></div>`;
  $('dno').onclick=()=>d.close();$('sb1').onclick=()=>{d.close();withPin(backupAsk)};d.showModal();if(n){wait=4000;sync()}
}
async function newPass(){
  const d=$('dlg');d.innerHTML='<form id="pwf"><h2>Change password</h2><label>Password now<input id="pw0" type="password" autocomplete="current-password" required></label><label>New password, at least 12 letters and numbers<input id="pw1" type="password" autocomplete="new-password" minlength="12" required></label><p class="err" id="pwe"></p><div class="acts"><button type="button" id="dno">Cancel</button><button class="pri">Save</button></div></form>';
  $('dno').onclick=()=>d.close();d.showModal();
  $('pwf').onsubmit=async e=>{e.preventDefault();$('pwe').textContent='';
    const a=await SB.c.auth.signInWithPassword({email:SB.email,password:$('pw0').value});if(a.error){$('pwe').textContent=a.error.code==='invalid_credentials'?'The password now is not right.':'No connection. Try again.';return}
    const b=await SB.c.auth.updateUser({password:$('pw1').value});if(b.error){$('pwe').textContent=b.error.code==='same_password'?'This is already your password.':b.error.code==='weak_password'?'This password is too easy.':'It did not work. Try again.';return}
    d.close();toast('Password changed')}
}

// ---- PIN: a lock on the screen, for somebody who holds this phone or computer. The account itself is protected by the password.
// Only a slow hash is kept, never the PIN. After 5 wrong tries only the password opens it.
const TRIES=5,AWAY=3e5,isPriv=p=>p==='final'||p==='share'||isP(p);
let openP=false,lkPass=false,pinThen=null,wrong=0;
const pinD=()=>{const d=boxes.get('pin');return d?.h&&!d.del?d:null};
const pinKnown=()=>!!pinD()||online||!!LS.get('sb.cur',null); // a new device must ask online first if there is a PIN
const locked=()=>isPriv(page)&&!openP;
const tries=()=>Math.max(wrong,LS.get('sb.pinf',0));
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function pinHash(p,salt){
  const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:6e5},k,256));
}
const pinBad=(p,q)=>!/^\d{6}$/.test(p)?'A PIN is 6 numbers.':/^(\d)\1{5}$/.test(p)||'012345678901234'.includes(p)||'987654321098765'.includes(p)?'This PIN is too easy. Choose another one.':p!==q?'The two PINs are not the same.':'';
const triesOff=()=>{wrong=0;LS.del('sb.pinf')};
async function pinSet(p){const s=hex(crypto.getRandomValues(new Uint8Array(16)));save({id:'pin',k:'pin',t:boxes.get('pin')?.t||0,s,h:await pinHash(p,s)});triesOff()}
async function pinCheck(p){
  if(tries()>=TRIES)return false;wrong=tries()+1;LS.set('sb.pinf',wrong); // counted before the answer, so closing the page does not help
  const d=pinD();if(!d||await pinHash(p,d.s)!==d.h)return false;triesOff();return true;
}
async function passCheck(pw){
  const{error:e}=await SB.c.auth.signInWithPassword({email:SB.email,password:pw});
  if(!e){triesOff();return''}
  return e.code==='invalid_credentials'?'The password is not right.':e.status===429?'Too many tries. Wait a few minutes and try again.':NONET;
}
const NONET='The password needs the internet. Check it and try again.';
const pinIn=(id,l)=>`<label>${l}<input class="pin" id="${id}" data-keep inputmode="numeric" maxlength="6" autocomplete="off" enterkeyhint="done"></label>`;
// where: 'app' when the app opens, 'page' for the result and the profile, 'dlg' for a button
function lockForm(w){
  const m=!pinD()?'new':lkPass||tries()>=TRIES?'pass':'pin',go1=t=>`<p class="err" role="alert"></p><button class="pri">${t}</button>`;
  return`<form class="lkf" data-w="${w}" data-m="${m}">${m==='new'?`<h2>Choose a PIN</h2><p class="note">6 numbers. It opens the result, the Shop profile and the app on this account's phones and computers. If you forget it, your password opens them.</p>${pinIn('lk_n1'+w,'New PIN')}${pinIn('lk_n2'+w,'The same PIN again')}${go1('Save the PIN')}`
    :m==='pin'?`<h2>Enter your PIN</h2>${pinIn('lk_p'+w,'PIN')}${go1('Open')}<button type="button" class="lnk" data-lk="pass">I forgot it, use my password</button>`
    :`<h2>Enter your password</h2><p class="note">${tries()>=TRIES?'The PIN was wrong '+TRIES+' times. ':''}Use the password of <bdi>${esc(SB.email)}</bdi>.</p><label>Password<input id="lk_w${w}" data-keep type="password" autocomplete="current-password" required></label>${go1('Open')}${tries()>=TRIES?'':'<button type="button" class="lnk" data-lk="pin">Use the PIN</button>'}`}${w==='app'?'<button type="button" class="lnk" data-lk="out">Sign out</button>':w==='dlg'?'<button type="button" class="lnk" data-lk="no">Cancel</button>':''}</form>`;
}
const lockPage=()=>`<div class="scroll"><section class="hero slim"><h1><bdi>${esc(sName(page))}</bdi></h1></section><div class="abox">${pinKnown()?lockForm('page'):'<h2>One moment</h2><p class="note">This device is asking online for your PIN. It needs the internet the first time.</p>'}</div></div>`;
const pinH=()=>pinKnown()&&!pinD()?`<button class="go big" data-a="pset">${ico('M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 15v2')}<span>Choose a PIN<small>It locks the result and the Shop profile</small></span><i aria-hidden="true">›</i></button>`:'';
function lockApp(){
  if(!pinD())return;openP=false;lkPass=false;if($('dlg').open)$('dlg').close();$('toast').hidden=true;$('app').hidden=true;
  $('lock').innerHTML=`${LOGO('lg')}<p id="st4" role="status"></p><div class="abox">${lockForm('app')}</div>`;$('lock').hidden=false;$('lock').querySelector('input').focus();status();if(isPriv(page))render();
}
function pinAsk(fn){pinThen=fn;lkPass=false;const d=$('dlg');d.innerHTML=lockForm('dlg');d.showModal()}
const withPin=fn=>openP||!pinD()?fn():pinAsk(fn);
function lockOk(w,byPass){
  lkPass=false;
  if(w==='app'){$('lock').hidden=true;$('lock').innerHTML='';$('app').hidden=false}
  if(w==='dlg'){$('dlg').close();const fn=pinThen;pinThen=null;fn?.()}else if(isPriv(page)){openP=true;render.p='';render()}
  if(byPass)toast('Open. To choose a new PIN, go to Shop profile, Your account.');
}
document.addEventListener('submit',async e=>{
  const F1=e.target.closest('.lkf');if(!F1)return;e.preventDefault();e.stopPropagation();if(F1.dataset.busy)return;F1.dataset.busy=1;
  const{w,m}=F1.dataset,I=[...F1.querySelectorAll('input')],say=t=>{const el=document.querySelector(`.lkf[data-w="${w}"] .err`);if(el)el.textContent=t},v=clean(I[0].value);
  try{
    if(m==='new'){const b=pinBad(v,clean(I[1].value));if(b)return say(b);await pinSet(v);toast('PIN saved');return lockOk(w)}
    if(m==='pass'){const b=await passCheck(I[0].value);return b?say(b):lockOk(w,true)}
    if(!/^\d{6}$/.test(v))return say('A PIN is 6 numbers.');
    if(await pinCheck(v))return lockOk(w);
    const f1=document.querySelector(`.lkf[data-w="${w}"]`);if(!f1)return;
    if(tries()>=TRIES)f1.outerHTML=lockForm(w);else{f1.querySelector('input').value='';const n=TRIES-tries();say(`This PIN is not right. ${n} ${n===1?'try':'tries'} left.`)}
    document.querySelector(`.lkf[data-w="${w}"] input`).focus();
  }finally{delete F1.dataset.busy}
},true);
document.addEventListener('input',e=>{const t=e.target;if(t.matches('.lkf[data-m=pin] .pin')&&/^\d{6}$/.test(clean(t.value)))t.form.requestSubmit()});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-lk]');if(!b)return;const k=b.dataset.lk,F1=b.closest('.lkf'),w=F1.dataset.w;
  if(k==='out')return signOut('local');if(k==='no'){pinThen=null;return $('dlg').close()}
  lkPass=k==='pass';F1.outerHTML=lockForm(w);document.querySelector(`.lkf[data-w="${w}"] input`).focus();
});
function newPin(){
  if(!pinD())return pinAsk(()=>render());
  const d=$('dlg');d.innerHTML=`<form id="pnf"><h2>Change PIN</h2><label>Password of your account<input id="pn0" type="password" autocomplete="current-password" required></label>${pinIn('pn1','New PIN, 6 numbers')}${pinIn('pn2','The same PIN again')}<p class="err" id="pne" role="alert"></p><div class="acts"><button type="button" id="dno">Cancel</button><button class="pri">Save</button></div></form>`;
  $('dno').onclick=()=>d.close();d.showModal();
  $('pnf').onsubmit=async e=>{e.preventDefault();const p=clean($('pn1').value),b=pinBad(p,clean($('pn2').value))||await passCheck($('pn0').value);if(b){$('pne').textContent=b;return}await pinSet(p);d.close();toast('PIN changed')};
}

// ---- the list
// metres or kg without a price count as 0 in the total. A box with only a whole amount needs no price.
const onlyA=b=>!b.m.length&&!b.w.length&&(b.a.length>0||b.tab==='a');
const noPrice=b=>!b.p&&!onlyA(b),priceT=b=>onlyA(b)?'Amount':b.p!=null?f(b.p,3):'No price';
const counts=all=>{const todo=all.filter(b=>!b.ca).length,np=all.filter(noPrice).length;$('cnt').textContent=all.length+(all.length===1?' box':' boxes')+(todo?', '+todo+' not checked':'');$('vnp').textContent='No price'+(np?' ('+np+')':'')};
function card(b){
  const c=calc(b),q=b.m.length||b.w.length,parts=[...plus(b.m).map(x=>f(x)),...(b.w.length?[f(sum(b.w.map(net)))+' kg']:[])],gone=sold(b.m),off=[...b.d.map(x=>qU(x,b)),...(b.dk||[]).map(x=>f(x)+' kg'),...(b.da||[]).map(x=>'AED '+bo(x))];
  return`<button class="box${cur?.id===b.id?' on':''}" data-id="${esc(b.id)}"><span class="bt"><b dir="auto">${esc(b.n)||'No name'}</b><span class="pr">${priceT(b)}</span></span><span class="ms">${parts.join(' + ')}${gone.length?' − '+gone.map(x=>f(x)).join(' − ')+' sold':''}</span>${off.length?`<span class="off">− ${off.join(' − ')}</span>`:''}<span class="bb"><strong class="${b.ca?'ha':''}">${bo(c.total)}</strong>${q?`<span class="mt${b.cm?' hm':''}">${qU(c.met,b)}</span>`:''}</span></button>`;
}
function found(){
  const q=$('q').value.trim(),v=num(q),ql=clean(q).toLowerCase(),qn=q.toLowerCase();let a=live();
  if(view==='todo')a=a.filter(b=>!(b.cm||!(b.m.length||b.w.length))||!b.ca);
  if(view==='noprice')a=a.filter(noPrice);
  const s=$('sort').value;
  a.sort(s==='price'?(x,y)=>(x.p??-1)-(y.p??-1):s==='name'?(x,y)=>x.n.localeCompare(y.n):(x,y)=>y.c-x.c);
  if(q){
    const rank=b=>v===v&&b.p===v?0:v===v&&b.p!=null&&String(b.p).startsWith(String(v))?1:b.n.toLowerCase().includes(qn)||clean(b.n).toLowerCase().includes(ql)?2:9;
    a=a.map(b=>[rank(b),b]).filter(x=>x[0]<9).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);
  }
  return a;
}
function draw(){
  const all=live(),q=$('q').value.trim();
  $('gt').textContent=mo(sum(all.map(b=>calc(b).total)));$('sh1').textContent=sName('shop');
  counts(all);
  document.querySelectorAll('[data-v]').forEach(e=>e.setAttribute('aria-pressed',e.dataset.v===view));
  let h;
  {
    const a=found(),v=num(q);
    h=a.length?`<div class="grid">${a.map(card).join('')}</div>`:!all.length?`<div class="empty"><h2>Start your first box</h2><p>Type the fabric name, the price and the metres. Press Next box to go on.</p><button class="pri" data-do="new">New box</button></div>`:q?`<div class="empty"><h2>No box found</h2><p>Nothing matches “<bdi>${esc(q)}</bdi>”.</p><button class="pri" data-do="q">New box with this ${v===v?'price':'name'}</button></div>`:`<div class="empty"><h2>${view==='noprice'?'Every box has a price':'All boxes are checked'}</h2></div>`;
  }
  $('body').innerHTML=h;lastUp();
}
function patch(b){ // while typing, change only what moved
  const e=$('body').querySelector(`[data-id="${b.id}"]`);
  if(e){e.outerHTML=card(b);const all=live();$('gt').textContent=mo(sum(all.map(x=>calc(x).total)));counts(all)}else draw();
}

// ---- one box
let dm='d',useR=LS.get('sb.useR',false);
const arr=(k,b=cur)=>k==='d'?(b[dm]??=[]):b[k];
const F={m:['im'],w:['wk','wr','wp','wq','wx'],a:['ia'],d:['id']};
function open(b,focus){sameO=null;clearTimeout(up.h);flushLive(b.id);cur=b;edit=null;dm=b.a.length&&!b.m.length&&!b.w.length||b.tab==='a'?'da':'d';clearFields();$('app').classList.add('open');if(here()!=='box'){history.pushState(null,'','#box');trail.push('box')}if(page!=='shop'){page='shop';shell()}$('names').innerHTML=[...new Set(live().map(x=>x.n).filter(Boolean))].map(n=>`<option value="${esc(n)}">`).join('');fill();$('in').scrollTop=0;draw();ui();if(focus)$(focus).focus()}
function clearFields(){$('sgm').hidden=true;$('sgb').setAttribute('aria-expanded',false);for(const k in F){F[k].forEach(i=>$(i).value='');$('e'+k).textContent=''}$('perr').textContent='';$('wx').placeholder=''}
function put(i,v){if(document.activeElement!==$(i))$(i).value=v??''}
function fill(){
  put('n',cur.n);put('p',cur.p);put('sm',cur.sm);put('sk',cur.sk);put('rw',wv('rw'));put('pwt',wv('pw'));put('qwt',wv('qw'));put('sc',cur.sc);
  document.querySelectorAll('#tabs [data-t]').forEach(e=>e.setAttribute('aria-pressed',e.dataset.t===(cur.tab==='m'&&cur.pc?'c':cur.tab)));
  $('imu').textContent=cur.pc?'How many pieces':'Metres';$('dmu').textContent=cur.pc?'From pieces':'From metres';$('tm').textContent=cur.pc?'Pieces checked':'Metres checked';$('imn').textContent=cur.pc?'The price is for one piece. Sold some? Write it with a minus, like −3.':'Sold some of it? Write it with a minus, like −11. It only lowers the metres and is not a discount.';
  $('pm').hidden=cur.tab!=='m';$('pw').hidden=cur.tab!=='w';$('pa').hidden=cur.tab!=='a';
  $('p').closest('label').hidden=cur.tab==='a'; // the amount is already the total. A price typed before stays in the box.
  parts();
}
function parts(){
  const b=cur,c=calc(b),chip=(k,a,t)=>a.map((x,i)=>`<button data-k="${k}" data-i="${i}" class="${edit?.k===k&&edit.i===i?'ed1':''}">${t(x)}</button>`).join('');
  $('cm').innerHTML=chip('m',b.m,x=>x<0?`− ${f(-x)} sold`:f(x));$('ca').innerHTML=chip('a',b.a,x=>bo(x));if(dm==='dk'&&!b.w.length)dm='d';
  $('cd').innerHTML=[['d',b.pc?' pieces':' m'],['dk',' kg'],['da',' AED']].map(([D,u])=>(b[D]||[]).map((x,i)=>`<button data-k="d" data-dm="${D}" data-i="${i}" class="${edit?.k==='d'&&dm===D&&edit.i===i?'ed1':''}">− ${D==='da'?bo(x):f(x)}${u}</button>`).join('')).join('');
  document.querySelectorAll('[data-dm2]').forEach(e=>{e.setAttribute('aria-pressed',e.dataset.dm2===dm);e.hidden=e.dataset.dm2==='dk'&&!b.w.length});
  const rOn=useR||edit?.k==='w'&&(b.w[edit.i]?.r||b.w[edit.i]?.p||b.w[edit.i]?.q||b.w[edit.i]?.x!=null);$('ur').checked=useR;document.querySelectorAll('.ro').forEach(e=>e.hidden=!rOn);$('pw').classList.toggle('slim',!rOn);if(rOn)cntUp();sangUp();
  $('cw').innerHTML=chip('w',b.w,w=>`<span>${f(w.k)} kg${onIt(w)}</span><strong>${f(net(w))} kg</strong>`);
  $('wn').textContent=b.w.length?(c.wm?`${c.dk?f(c.kg+c.dk)+' − '+f(c.dk)+' = ':''}${f(c.kg)} kg ÷ ${f(sangKg(b),3)} × ${f(b.sm)} = ${f(c.wm)} metres`:`${f(c.kg)} kg. ${b.sm>0&&b.sk>0?'The sang needs the weight of one empty '+KIND[b.sg]?.[1]+'.':'Type the sang to get the metres.'}`):'Sang is the sample roll: how many metres, and how many kg it weighs.';
  const S1=sum(sold(b.m));$('calc').innerHTML=(b.m.length||b.w.length||b.d.length?`<span class="${b.cm?'hm':''}">${c.off||S1?f(c.gross+S1)+(S1?' − '+f(S1)+' sold':'')+(c.off?' − '+f(c.off):'')+' = ':''}${qU(c.met,b)}</span><span>× ${f(b.p||0,3)}${b.a.length?' + '+bo(c.amt):''}${c.da?' − '+bo(c.da):''} =</span>`:c.da?`<span>${bo(c.amt)} − ${bo(c.da)} =</span>`:'')+`<strong class="${b.ca?'ha':''}">${bo(c.total)}</strong>`;
  const ro=(b.pc?0:plus(b.m).length)+sum(b.w.map(w=>w.r+(w.q||0)));$('calc').innerHTML+=ro>1?`<small>${f(ro)} rolls</small>`:'';
  $('ed').textContent=c.met<0||c.kg<0||c.total<0?c.gross<0?`More ${b.pc?'pieces':'metres'} are sold than what is in this box. Check the minus numbers.`:'The discount is more than what is in this box.':'';
  $('tm').setAttribute('aria-pressed',b.cm);$('ta').setAttribute('aria-pressed',b.ca);
  for(const k in F){const on=edit?.k===k;document.querySelector(`[data-rem="${k}"]`).hidden=!on;document.querySelector(`[data-add="${k}"]`).textContent=on?'Save':k==='d'?'Take off':'Add'}
  longList('cm',b.m.length,b.pc?plus(b.m).length+' numbers, '+qU(sum(b.m),b):plus(b.m).length+(plus(b.m).length===1?' roll, ':' rolls, ')+f(sum(b.m))+' m',8);
  longList('cw',b.w.length,b.w.length+' weighings, '+f(sum(b.w.map(net)))+' kg',3);longList('ca',b.a.length,b.a.length+' amounts, AED '+bo(sum(b.a)),6);longList('cd',$('cd').children.length,$('cd').children.length+' discounts',6);
  other();same();
}
// many numbers in one box: the list stays small and scrolls inside itself with the newest in sight, so the input never moves away
const listN={},allOpen=new Set();
function longList(id,n,t,few){
  const el=$(id),many=n>few,was=listN[id],mine=was?.b===cur.id;if(mine&&n>was.n)allOpen.delete(id);if(!mine)allOpen.delete(id);
  const full=allOpen.has(id),kg=id==='cw',box=kg?$('pw').querySelector('.k3'):el.closest('#pm,#pa,.disc').querySelector('.add');let h=$('h_'+id);
  if(!h){h=document.createElement('div');h.id='h_'+id;h.className='lh';kg?el.before(h):box.append(h)}
  el.classList.toggle('many',many&&!full);h.hidden=!many;h.innerHTML=many?`<b>${t}</b><button type="button" class="lnk" data-all="${id}" aria-expanded="${full}">${full?'Make it small':'Show all'}</button>`:'';
  const on=el.querySelector('.ed1');if(many&&!full){if(on)el.scrollTop=on.offsetTop-el.offsetTop-el.clientHeight/2;else el.scrollTop=!mine||n>was.n?el.scrollHeight:was.s}
  if(mine&&n===was.n+1&&el.lastElementChild)el.lastElementChild.classList.add('newest');
  if(!full&&mine&&n>was.n&&(kg?$('pw'):box).contains(document.activeElement))sight();
  listN[id]={b:cur.id,n,s:el.scrollTop};el.onscroll=()=>{if(listN[id])listN[id].s=el.scrollTop};
}
// with the keyboard open there is little room: the input goes to the top, so the numbers under it stay in sight
function sight(){
  const id={m:'cm',w:'cw',a:'ca'}[cur?.tab],el=$(id);if(!id||!el.children.length||!$(F[cur.tab][0]).closest('#pm,#pw,#pa').contains(document.activeElement))return;
  const v=visualViewport,end=(v?v.height+v.offsetTop:innerHeight)-4,I=$('in'),box=id==='cw'?$('pw').querySelector('.k3'):el.parentNode.querySelector('.add'),r=el.getBoundingClientRect();
  if(r.bottom>end||r.top<I.getBoundingClientRect().top+box.offsetHeight-20)I.scrollTop+=box.getBoundingClientRect().top-I.getBoundingClientRect().top;
}
// On a wide screen the boxes stand beside the open box. With the keyboard up, what is above them folds away, so they stay in sight.
function room(){
  const v=visualViewport;if(v&&v.scale>1.05)return;const wide=innerWidth>=900,A=$('app'),kb=wide&&v?Math.round(innerHeight-v.height-v.offsetTop):0,was=A.classList.contains('low');
  A.style.setProperty('--kb',(kb>120?kb:0)+'px');A.classList.toggle('low',wide&&(v?.height??innerHeight)<=540);
  if(!was&&A.classList.contains('low')&&cur){const e=$('body').querySelector('.box.on');if(e){const a=e.getBoundingClientRect(),b=$('body').getBoundingClientRect();if(a.top<b.top+10)$('body').scrollTop+=a.top-b.top-10;else if(a.bottom>b.bottom-10)$('body').scrollTop+=Math.min(a.top-b.top-10,a.bottom-b.bottom+10)}}
}
(window.visualViewport||window).addEventListener('resize',()=>{room();if(cur)sight()});
// what this box has under the other two buttons, so nothing seems gone
function other(){
  const b=cur,L=[['m',b.m.length&&(b.pc?'Pieces: ':'Metres: ')+runs(b.m)],['w',b.w.length&&'Kg: '+b.w.map(w=>f(net(w))).join(' + ')],['a',b.a.length&&'Whole amount: '+b.a.map(x=>bo(x)).join(' + ')]].filter(([k,t])=>t&&k!==b.tab);
  $('oth').hidden=!L.length;$('oth').innerHTML=L.map(([k,t])=>`<button data-t="${k==='m'&&b.pc?'c':k}"><small>Also in this box</small><span>${t}</span></button>`).join('');
}
let sameO=null; // the box whose list of same prices is open
function same(){
  const s=cur.p==null||cur.tab==='a'?[]:live().filter(x=>x.id!==cur.id&&x.p===cur.p&&(!!x.pc===!!cur.pc||!x.m.length&&!x.w.length)),el=$('same');
  el.hidden=!s.length||Date.now()-cur.c>36e5;
  if(el.hidden)return;const on=sameO===cur.id;
  el.innerHTML=`<button type="button" class="smh" data-same aria-expanded="${on}"><span>Price ${f(cur.p,3)} already has ${s.length===1?'a box':s.length+' boxes'}</span>${ico('M6 9l6 6 6-6')}</button>${on?`<p>Tap a box to add this one to it.</p><div class="sml">${s.map(x=>`<button data-join="${esc(x.id)}"><bdi>${esc(x.n)||'No name'}</bdi>, ${qU(calc(x).met,x)}</button>`).join('')}</div>`:''}`;
}
// the small box beside Sang kg
const kindOf=b=>b.sc&&KIND[b.sg]?b.sg:LS.get('sb.sg','p');
// Under Kg on scale stands only the count of the kind chosen beside Sang kg. An old weighing that is being changed also shows its own kinds.
const CNT={r:'wr',p:'wp',q:'wq'};
function cntUp(){
  const k=kindOf(cur),o=edit?.k==='w'?cur.w[edit.i]:null,to=$(CNT[k]);let mv=false;
  for(const z in CNT){const e=$(CNT[z]),on=z===k||!!o?.[z];e.closest('label').hidden=!on;if(!on&&e.value){if(!to.value)to.value=e.value;e.value='';mv=true}} // a number already typed goes with the choice
  if(mv){hintNet();ui()}
}
function sangUp(){
  const own=ownW();for(const e of $('wtabs').children)e.setAttribute('aria-pressed',(e.dataset.wm==='box')===own);$('wsum').textContent=own?'Weight of one empty roll or patti, only this box':'Weight of one empty roll or patti';$('wnote').textContent=own?'Only for this box: its sang and all its weights use this. Other boxes stay the same.':'The usual weight, for the sang of this box and the next ones you add in any box. What you added before stays the same.';
  const b=cur,k=kindOf(b),K=KIND[k],D=$('wts'),on=!!b.sc;$('sgt').textContent=K[0];$('sc').setAttribute('aria-label',K[2]+' on the scale with the sang');
  D.hidden=!on&&!document.querySelector('.ro:not([hidden])');if(on&&b.se==null)D.open=true;
  $('sn2').hidden=!on;$('sn2').classList.toggle('err',on&&(b.se==null||b.sk>0&&!sangKg(b)));
  if(on)$('sn2').innerHTML=b.se==null?`Write the weight of one empty ${K[1]} below.`:!(b.sk>0)?`${kinds(b.sc,k)}, ${f(b.se,3)} kg each`:!sangKg(b)?`${kinds(b.sc,k)} of ${f(b.se,3)} kg is more than the sang weighs.`:`${f(b.sk,3)} kg − ${kinds(b.sc,k)} = <strong>${f(sangKg(b),3)} kg</strong> of fabric`;
}
function changed(tick){if(!tick)cur.cm=cur.ca=false;save(cur);parts();patch(cur)}
function readW(){
  const v=i=>$(i).value.trim()===''?0:num($(i).value),k=v('wk'),r=v('wr'),p=v('wp'),q=v('wq'),o=edit?.k==='w'?cur.w[edit.i]:null,E=ewOf(cur),rw=E?.rw??o?.rw??wt.rw,pw=E?.pw??o?.pw??wt.pw,qw=E?.qw??o?.qw??wt.qw,x=$('wx').value.trim()===''?null:num($('wx').value);
  return{k,r,p,rw,pw,...(q?{q,qw}:{}),x};
}
function add(k,quiet){ // returns false when what is typed cannot be used
  const err=t=>{$('e'+k).textContent=t;return false};
  if(F[k].every(i=>!$(i).value.trim()))return true;
  if(k==='w'){
    const w=readW();if(!useR&&edit?.k!=='w'){w.r=w.p=0;delete w.q;delete w.qw;w.x=null}if(!(w.k>0))return err('Type the kg on the scale as a number.');
    if(!(w.r>=0&&w.p>=0&&(w.q??0)>=0)||(w.x!=null&&!(w.x>=0)))return err('Use numbers only, like 12 or 0.5.');
    const no=w.x==null&&['r','p','q'].find(z=>w[z]>0&&w[KIND[z][3]]==null);if(no){$('wts').open=true;return err('First write the weight of one empty '+KIND[no][1]+' below.')}
    if(w.x==null&&w.k-tare(w)<0)return err('The rolls and patti weigh more than the total kg.');
    if(edit?.k===k)cur.w[edit.i]=w;else cur.w.push(w);
  }else if(k==='m'){
    const t=metres($('im').value);if(!t||edit?.k===k&&t.length!==1)return err(cur.pc?'Use a number, like 20. For sold pieces write −3.':'Use a number, like 12 or 8.5. For sold metres write −11.');
    const M=[...cur.m];edit?.k===k?M.splice(edit.i,1,...t):M.push(...t);const c=calc(cur);if(sold(t).length&&r2(sum(M)+c.wm)<0)return err(below(sum(plus(M))-sum(sold(M))+sum(sold(t))+c.wm,sum(sold(t)),cur));cur.m=M;
  }else if(edit?.k===k){const v=num($(F[k][0]).value);if(!(v>0))return err('Use a number, like 12 or 8.5.');arr(k)[edit.i]=v}
  else{
    const t=terms($(F[k][0]).value);if(!t||t.d.length)return err('Use a number, like 12 or 8.5.');
    arr(k).push(...t.m);
  }
  F[k].forEach(i=>$(i).value='');$('wx').placeholder='';$('e'+k).textContent='';edit=null;changed();ui();
  if(!quiet)$(F[k][0]).focus();return true;
}
function flush(){for(const k in F)if(!add(k,true)){if(k!=='d'&&cur.tab!==k){cur.tab=k;fill()}$(F[k][0]).focus();return false}return true}
function close(){tickFor(cur);flushLive();cur=null;edit=null;$('app').classList.remove('open');ui();draw()}
const fresh=o=>{const t0=cur?cur.pc&&cur.tab==='m'?'c':cur.tab:LS.get('sb.tab','m'),b=blank({tab:t0==='c'?'m':t0,...(t0==='c'&&!o?.tab?{pc:1}:{}),...o});if(b.tab==='a'&&o?.p!=null)b.tab='m';open(b,o?.p!=null&&!o.n?'n':o?.n?(b.tab==='a'?'ia':'p'):'n')};
let undoF=null;
function toast(t,fn){$('tt').textContent=t;undoF=fn;$('undo').hidden=!fn;$('toast').hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>$('toast').hidden=true,7000)}

// ---- what is half typed also survives a reload
const uiState=()=>cur?{y:Y,f:FI,b:cur,edit,v:Object.fromEntries(Object.values(F).flat().map(i=>[i,$(i).value]))}:null;
function ui(){LS.set('sb.ui',uiState())}


// ---- events
$('new').onclick=()=>{if(!cur||flush())fresh()};
$('next').onclick=nextBox;
const leave=()=>up(trail.at(-2)||'shop');
$('done').onclick=()=>{if(flush())leave()};
$('q').oninput=draw;$('sort').onchange=draw;
document.querySelectorAll('[data-v]').forEach(e=>e.onclick=()=>{view=e.dataset.v;draw();$('body').scrollTop=0});
$('body').onclick=e=>{
  const b=e.target.closest('[data-id]'),d=e.target.closest('[data-do]')?.dataset.do;
  if(b){if(cur&&!flush())return;open(boxes.get(b.dataset.id),null)}
  if(d==='new')fresh();
  if(d==='q'){if(cur&&!flush())return;const q=$('q').value.trim(),v=num(q);$('q').value='';fresh(v===v?{p:v}:{n:q})}
};
$('n').oninput=()=>{cur.n=$('n').value;save(cur);patch(cur)};
for(const[i,k]of[['p','p'],['sm','sm'],['sk','sk']])$(i).oninput=()=>{
  const s=$(i).value.trim(),v=num(s),E=$(k==='p'?'perr':'ew');
  if(s===''){cur[k]=null;E.textContent=''}else if(v===v&&(v>0||k==='p')){cur[k]=v;E.textContent=''}else{E.textContent='Use a number, like 12 or 8.5.';return}
  changed();
};
// "Only this box": the weight goes to this box alone, with its sang and everything already weighed in it. "All boxes": the usual weight, for the next ones.
let ewOn=null;const ownW=()=>!!ewOf(cur)||ewOn===cur?.id,WK=[['rw','rw','r'],['pwt','pw','p'],['qwt','qw','q']];
function useW(k,z,v){if(cur.sc&&cur.sg===z)cur.se=v;for(const w of cur.w)if(w[z]>0)w[k]=v}
for(const[i,k,z]of WK)$(i).oninput=()=>{
  const v=num($(i).value);if(!(v>=0))return;
  if(ownW()){cur.ew={...cur.ew,[k]:v};useW(k,z,v);hintNet();return changed()}
  save({id:'weights',k:'weights',t:0,...boxes.get('weights'),[k]:v});hintNet();if(cur.sc&&cur.sg===z){cur.se=v;changed()}
};
$('wtabs').onclick=e=>{
  const m=e.target.closest('[data-wm]')?.dataset.wm,b=cur;if(!m||(m==='box')===ownW())return;
  if(m==='box'){ewOn=b.id;parts();const i={r:'rw',p:'pwt',q:'qwt'}[kindOf(b)];$(i).focus();$(i).select();return}
  ewOn=null;if(!ewOf(b))return parts();
  const old=JSON.parse(JSON.stringify({w:b.w,se:b.se??null,ew:b.ew,cm:b.cm,ca:b.ca})),E=b.ew;b.ew=null;for(const[,k,z]of WK)if(E[k]!=null&&wt[k]!=null)useW(k,z,wt[k]);changed();fill();hintNet();
  toast('This box has the usual weight again',()=>{Object.assign(b,old);save(b);if(cur===b){fill();hintNet()}draw()});
};
const sangSet=(n,k)=>{cur.sc=n;cur.sg=n?k:null;cur.se=n?wv(KIND[k][3]):null;changed()};
$('sc').oninput=()=>{const s=$('sc').value.trim(),v=num(s);$('ew').textContent='';if(!s||v===0)return sangSet(null);if(!(v>0))return $('ew').textContent='Use a number, like 2 or 3.';cur.sc&&cur.se!=null?(cur.sc=v,changed()):sangSet(v,kindOf(cur))};
const sgMenu=on=>{$('sgm').hidden=!on;$('sgb').setAttribute('aria-expanded',on);if(on)$('sgm').innerHTML=['p','r','q'].map(k=>{const w=wv(KIND[k][3]);return`<button type="button" data-sg="${k}" aria-pressed="${k===kindOf(cur)}"><span>${KIND[k][0]}</span><small>${w==null?'no weight yet':f(w,3)+' kg'}</small></button>`}).join('')};
$('sgb').onclick=()=>sgMenu($('sgm').hidden);
$('sgm').onclick=e=>{const k=e.target.closest('[data-sg]')?.dataset.sg;if(!k)return;LS.set('sb.sg',k);sgMenu(false);cur.sc?sangSet(cur.sc,k):parts();$('sc').focus();$('sc').select()};
document.addEventListener('pointerdown',e=>{if(!$('sgm').hidden&&!e.target.closest('.sgc'))sgMenu(false)});
$('in').addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('sgm').hidden){e.stopPropagation();sgMenu(false);$('sgb').focus()}});
function hintNet(){const w=readW();$('wx').placeholder=w.k>0&&w.r>=0&&w.p>=0&&(w.q??0)>=0?f(Math.max(0,w.k-tare(w)),3):''}
for(const k in F)F[k].forEach(i=>$(i).oninput=()=>{$('e'+k).textContent='';if(k==='w')hintNet();ui()});
const nxt={n:()=>$(cur.tab==='a'?'ia':'p').focus(),p:()=>$(cur.tab==='w'?(cur.sm?'wk':'sm'):F[cur.tab][0]).focus(),sm:()=>$('sk').focus(),sk:()=>{$('sc').focus();$('sc').select()},sc:()=>{if(cur.sc&&cur.se==null){$('wts').open=true;$({r:'rw',p:'pwt',q:'qwt'}[cur.sg]).focus()}else $('wk').focus()},rw:()=>$('wk').focus(),pwt:()=>$('wk').focus(),qwt:()=>$('wk').focus(),wk:()=>$('wk').value.trim()||!cur.w.length?($('pw').classList.contains('slim')?add('w'):$(CNT[kindOf(cur)]).focus()):nextBox(),wr:()=>add('w'),wp:()=>add('w'),wq:()=>add('w'),wx:()=>add('w'),im:()=>$('im').value.trim()||!cur.m.length?add('m'):nextBox(),ia:()=>add('a'),id:()=>add('d')};
$('in').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&nxt[e.target.id]){e.preventDefault();nxt[e.target.id]()}});
$('in').addEventListener('click',e=>{
  const al=e.target.closest('[data-all]');if(al){const id=al.dataset.all;allOpen.has(id)?allOpen.delete(id):allOpen.add(id);if(listN[id])listN[id].s=1e6;parts();return}
  if(e.target.closest('[data-same]')){sameO=sameO===cur.id?null:cur.id;same();$('same').querySelector('[data-same]').focus({preventScroll:true});return}
  const g=s=>e.target.closest(s),t=g('[data-t]'),a=g('[data-add]'),r=g('[data-rem]'),c=g('[data-k]'),j=g('[data-join]');
  if(t){if(!flush())return;const was=cur.tab,b=cur;let k=t.dataset.t;
    if(k==='m'||k==='c'){const pc=k==='c'?1:0;k='m';if(pc!==(b.pc||0)){ // the numbers and the price stay as they are
      if(pc&&b.w.length)return toast('This box also has kg, so it cannot be in pieces. Make a new box for the pieces.');const had=b.m.length;b.pc=pc;
      if(had)toast(`Now ${qU(calc(b).met,b)}. The price and the total are the same.`,()=>{b.pc=pc?0:1;save(b);if(cur===b)fill();draw()})}}
    else if(k==='w'&&b.pc){if(b.m.length)return toast('This box is in pieces. For kg make a new box, or tap Metres first.');b.pc=0}
    cur.tab=k;LS.set('sb.tab',t.dataset.t);if(cur.tab==='a'&&onlyA(cur))dm='da';else if(was==='a'&&cur.tab!=='a')dm='d';if(used(cur)){save(cur);patch(cur)}fill();if(cur[cur.tab].length&&matchMedia('(pointer:coarse)').matches)document.activeElement.blur();else{$(cur.tab==='w'&&!cur.sm?'sm':F[cur.tab][0]).focus();sight()}}
  if(a)add(a.dataset.add);
  const d2=g('[data-dm2]');if(d2){if(!add('d',true))return;dm=d2.dataset.dm2;parts();$('id').focus()}
  if(c){
    const k=c.dataset.k,i=+c.dataset.i,D=c.dataset.dm||dm;if(edit?.k!==k||edit.i!==i||D!==dm){if(!flush())return}dm=D;
    edit={k,i,dm};const x=arr(k)[i];
    if(k==='w'){$('wk').value=x.k;$('wr').value=x.r||'';$('wp').value=x.p||'';$('wq').value=x.q||'';$('wx').value=x.x??'';hintNet()}else $(F[k][0]).value=x;
    parts();ui();$(F[k][0]).focus();$(F[k][0]).select();
  }
  if(r&&edit){
    const{k,i}=edit,b=cur,L=arr(k,b),[x]=L.splice(i,1);edit=null;F[k].forEach(z=>$(z).value='');$('wx').placeholder='';changed();ui();
    toast('Removed',()=>{L.splice(i,0,x);save(b);if(cur===b){edit=null;parts()}draw()});
  }
  if(j){
    if(!flush())return;const o=boxes.get(j.dataset.join),b=cur;
    if(!!b.pc!==!!o.pc&&(o.m.length||o.w.length)){$('perr').textContent='One is in pieces and the other is not, so they cannot be joined.';return}
    if(b.w.length&&o.w.length&&o.sm&&b.sm&&(o.sm!==b.sm||sangKg(o)!==sangKg(b))){$('perr').textContent='These two boxes have a different sang, so they cannot be joined.';return}
    const old=JSON.parse(JSON.stringify(o)),moved=JSON.parse(JSON.stringify(b));
    if(b.sm&&!o.sm){o.sm=b.sm;o.sk=b.sk;if(b.sc||o.sc){o.sc=b.sc;o.sg=b.sg;o.se=b.se}}
    if(!o.m.length&&!o.w.length&&b.pc)o.pc=1;for(const k of['m','w','a','d','dk','da'])if(b[k]?.length)(o[k]??=[]).push(...b[k]);
    if(b.m.length||b.w.length||b.a.length||b.d.length)o.cm=o.ca=false;
    o.tab=b.tab;if(boxes.has(b.id)){b.del=true;save(b)}save(o);open(o,b.tab==='w'?'wk':F[b.tab][0]);
    toast('Now in the box you chose',()=>{old.t=o.t;save(old);moved.t=b.t;save(moved);open(moved,null)});
  }
});
$('ur').onchange=()=>{useR=$('ur').checked;LS.set('sb.useR',useR);if(!useR&&edit?.k!=='w')$('wr').value=$('wp').value=$('wq').value=$('wx').value='';parts();$('wk').focus()};
$('tm').onclick=()=>{if(!flush())return;cur.cm=!cur.cm;changed(true)};
$('ta').onclick=()=>{if(!flush())return;cur.ca=!cur.ca;changed(true)};
$('del').onclick=()=>{const b=cur;for(const k in F)F[k].forEach(i=>$(i).value='');if(!boxes.has(b.id))return leave();b.del=true;save(b);leave();toast('Box deleted',()=>{b.del=false;save(b);draw()})};
$('undo').onclick=()=>{$('toast').hidden=true;flushLive(cur?.id);track.undo=true;try{undoF?.()}finally{track.undo=false}};
// ================= files, years, steps and the other pages =================
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const mon=d=>/^\d{4}-\d\d$/.test(d||'')?MON[+d.slice(5)-1]+' '+d.slice(0,4):d||'';
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const LISTS={
  expenses:{f:[['a','What for'],['d','Date']],up:1},
  people:{f:[['a','Name']],v:'Share %',opt:1},
  assets:{f:[['a','Name'],['d','Date'],['b','Note']],up:1},
  cash:{f:[['a','Where is it']]},
  customers:{f:[['a','Name'],['b','Phone'],['d','Date']]},
  workers:{f:[['a','Name']]},
  partners:{f:[['a','Name']]},
  bills:{f:[['d','Month'],['b','How many bills']],m:1},
  cheques:{f:[['d','Month'],['a','Note']],m:1},
  bank:{f:[['a','Bank name']],v:'Closing balance'},
  discx:{f:[['a','Name']]},
  rent:{f:[['a','What for'],['d','First month'],['mn','How many months']],m:1,v:'Amount paid'},
  staff:{f:[['a','Name']],v:'Salary for the whole year',opt:1},
  left:{f:[['a','Name'],['b','Note']]}
};
// name, short description, Farsi name, icon
const STEP={
  shop:['Shop fabric','Boxes, godam, price list, discounts and rolls','پارچه های مغازه','M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'],
  godams:['Godams','Type the rolls, or bring in Excel or PDF','گدام ها','M3 10l9-6 9 6v10H3zM8 20v-7h8v7M8 16.500h8'],
  cash:['Cash','Safe, cashier and drawers','نقدی','M3 6h18v12H3zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M6 9v.01M18 15v.01'],
  customers:['Customers who owe us','Name, phone, date and amount','طلب های متفرقه','M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 20c1-4 4-5 8-5s7 1 8 5'],
  workers:['Workers who owe us','Name and amount','بدهکاری کارگران','M9 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M2 20c.6-4 3-5 7-5s6.400 1 7 5M16 5.500a3.200 3.200 0 0 1 0 6M18 15c2.400.5 3.600 2 4 5'],
  partners:['Taken by partners','Money each partner took','برداشت شرکا','M12 3v9h9A9 9 0 1 1 12 3M15.500 3.700A9 9 0 0 1 20.300 8.500h-4.800z'],
  bills:['Supplier bills','What is left to pay, month by month','بیل های باقی مانده','M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6'],
  cheques:['Cheques not passed','By month, until the bank passes them','چک های پاس نشده','M3 6h18v12H3zM6 10h6M6 14h4M14 15c1-2 2-2 2.500-.5S18 15 19 13.500'],
  bank:['Bank statement','Balance of each bank, with the statement file','صورت حساب بانک','M3 9l9-5 9 5zM5 9v8M10 9v8M14 9v8M19 9v8M3 20h18'],
  expenses:['Expenses','Normal costs of the shop','هزینه ها','M3 7h15a3 3 0 0 1 3 3v10H3zM3 7l11-4v4M21 12h-5v4h5'],
  final:['Result','The official balance of the year','نتیجه','M5 3h14v18H5zM8 7h8M8 11h3M13 11h3M8 14h3M13 14h3M8 17.500h8M12 10v5.500'],
  share:['Share the profit','How much to each partner, and how it was paid','تقسیم سود','M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 12V3M12 12l7.800 4.500M12 12l-7.800 4.500'],
  profile:['Shop profile','','','M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9c0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0M10 20v-5h4v5'],
  people:['Partners','Their names and their share','','M9 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M2 20c.6-4 3-5 7-5s6.400 1 7 5M16 5.500a3.200 3.200 0 0 1 0 6M18 15c2.400.5 3.600 2 4 5'],
  history:['Past years','Profit, shares and cheques of every year','','M12 7v5l3.500 2M4.500 9A8 8 0 1 1 4 13M4 4v5h5'],
  assets:['Fixed assets','Loans and amounts that do not change','دارایی های ثابت','M12 3l8 3v6c0 5-3.500 7.500-8 9-4.500-1.500-8-4-8-9V6zM9 12l2 2 4-4.500'],
  decor:['Decor','What we paid, and what is left after each year','دکور','M6 11V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v4M4.500 10.500A2 2 0 0 1 6.500 12.500V15h11v-2.500a2 2 0 1 1 3.300 1.500L20 19H4l-.8-5a2 2 0 0 1 1.300-3.500zM6.500 19v2M17.500 19v2']
};
STEP.rent=['Rent paid ahead','Rent already paid for months after the year','اجاره پیش پرداخت','M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4'];
STEP.staff=['Salaries at year end','A file for each employee: salary, what they took, what remains','حقوق آخر سال','M12 4a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M5 20c.6-4 3-5.500 7-5.500s6.400 1.500 7 5.500M18 4v5M15.500 6.500h5'];
STEP.left=['Profit left in the shop','Profit of past years that partners did not take','سود برداشت نشده','M4 8h16v11H4zM4 8l3-4h10l3 4M12 11v5M9.500 13.500h5'];
STEP.rolls=['Rolls and weight','How many rolls, their kg, with and without them','','M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 12v.01'];
STEP.notes=['Notes','Write anything now, finish it later','','M5 3h10l4 4v14H5zM15 3v4h4M8 11h8M8 14.500h8M8 18h5'];
STEP.back=['Get back lost data','Deleted things, earlier versions, a whole earlier day','','M4 5v5h5M4.500 10A8 8 0 1 1 4 13M12 8v4.500l3 2'];
const BASE=['shop','godams','cash','customers','workers','partners','bills','cheques','bank','expenses','rent','staff','left','decor','assets'],AFTER=['final','share'],PROF=['profile','people','history','assets','decor','back'];
const TT={pieces:'Metres or pieces',prices:'Price list',notes:'Notes',rolls:'Rolls and weight',fabric:'Fabric list',discounts:'Discount list',count:'Checklist',discx:'Other discounts'};
const FOLDER='M3 6h7l2 2h9v11H3z',CAL='M4 5h16v15H4zM4 10h16M8 3v4M16 3v4';
const ico=p=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
const HAVE=[['Bank balance','bank'],['Cash','cash'],['Fabric in shop and godams','fabric'],['Customers who owe us','customers'],['Workers who owe us','workers'],['Taken by partners','partners'],['Rent paid ahead'],['Decor paid','decor:paid']];
const OWE=[['Cheques not passed','cheques'],['Supplier bills','bills'],['Capital'],['Owed to partners'],['Decor taken off','decor:off']];

const pre=(x=FI)=>x==='main'?'':x+'~',own=()=>FI==='main'?{}:{f:FI};
const get=(id,make)=>{id=pre()+id;const d=boxes.get(id);return d&&!d.del?d:{id,t:d?.t||0,y:Y,rows:[],nb:!online||undefined,...own(),...make}};
const list=l=>get(Y+'-'+l,{k:'list',l});
const all=k=>[...boxes.values()].filter(d=>d.k===k&&!d.del&&d.y===Y&&inF(d)).sort((a,b)=>a.c-b.c);
const customs=()=>all('custom'),godams=()=>all('godam');
const vsum=d=>r2(sum(d.rows.map(r=>r.v||0)));
const runs=(m,w='')=>{const o=[],g=sold(m);for(const x of plus(m))o.at(-1)?.[0]===x?o.at(-1)[1]++:o.push([x,1]);return o.map(([x,n])=>n>1?n+w+' × '+f(x):f(x)).join(' + ')+(g.length?g.map(x=>' − '+f(x)).join('')+' sold':'')};
const gm=r=>r2(sum(r.m)),gv=r=>r2(gm(r)*(r.p||0));
const godF=()=>godams().filter(g=>g.rows.length),godN=g=>/^(godam|store|گدام|انبار)/i.test(g.n.trim())?g.n:'Godam '+g.n;
const gsum=g=>r2(sum(g.rows.map(gv)));
const shopT=()=>r2(sum(live().map(b=>calc(b).total)));
const godT=()=>r2(sum(godams().map(gsum)));
// decor runs through all the years, so it is one page for the whole file
const decor=()=>get('decor',{k:'decor',y:undefined,offs:[]});
const upTo=(a,y=Y)=>r2(sum((a||[]).filter(r=>r.y<=y).map(r=>r.v||0)));
const decT=()=>{const d=decor(),p=upTo(d.rows),o=upTo(d.offs);return{p,o,l:r2(p-o),now:r2(sum((d.offs||[]).filter(r=>r.y===Y).map(r=>r.v)))}};
const isAuto=s=>!!s?.startsWith('decor:');
function srcT(k){
  if(k==='fabric')return r2(shopT()+godT());
  if(k==='decor:paid')return decT().p;if(k==='decor:off')return decT().o;if(k==='decor:last')return r2(decT().p-upTo(decor().offs,Y-1));if(k==='decor:now')return decT().now;
  if(k==='rent')return rentT();if(k==='left')return leftR().l;if(k==='staffT')return staffR().t;if(k==='staffS')return staffR().v;if(k==='staffP')return staffR().they;if(k==='staffM')return staffR().we;
  if(k==='assets')return vsum(get('assets',{k:'assets',y:undefined}));
  if(k.startsWith('c-')){const d=boxes.get(k.slice(2));return d?vsum(d):0}
  const[l,row]=k.split(':'),d=list(l);return row?d.rows.find(r=>r.i===row)?.v||0:vsum(d);
}
// ---- rent paid ahead, salaries at the end of the year, and profit the partners left in the shop
const upDocs=(l,y=Y)=>[...boxes.values()].filter(d=>d.k==='list'&&d.l===l&&!d.del&&d.y<=y&&inF(d)).sort((a,b)=>a.y-b.y);
const rentOf=(r,y=Y)=>{const n=r.mn||0,at=+(r.d||'').slice(0,4)*12+ +(r.d||'').slice(5),u=Math.max(0,Math.min(n,y*12+13-at)),l=n-u;return{u,l,v:n?r2((r.v||0)*l/n):0}};
const rentR=()=>upDocs('rent').flatMap(d=>d.rows.map(r=>({r,y:d.y,...rentOf(r)}))).filter(x=>x.y===Y||x.l>0);
const rentT=()=>r2(sum(rentR().map(x=>x.v)));
// every employee has a file: the salary, what was added to it (a line below zero) and what they took
const staffR=()=>{const R=list('staff').rows,by=new Map();for(const r of R)if(r.o){by.has(r.w)||by.set(r.w,[]);by.get(r.w).push(r)}
  const P=R.filter(r=>!r.o).map(p=>{const o=by.get(p.i)||[],t=r2(sum(o.map(r=>Math.max(0,r.v||0)))),add=r2(sum(o.map(r=>Math.max(0,-(r.v||0)))));return{p,o,t,add,l:r2((p.v||0)+add-t)}}),S=k=>r2(sum(P.map(k)));
  return{P,v:S(x=>(x.p.v||0)+x.add),t:S(x=>x.t),they:S(x=>Math.max(0,-x.l)),we:S(x=>Math.max(0,x.l)),l:S(x=>x.l)}};
const isE=k=>/^e-/.test(k),emp=(k=page)=>staffR().P.find(x=>x.p.i===k.slice(2)),dayT=d=>/^\d{4}-\d\d-\d\d$/.test(d||'')?+d.slice(8)+' '+mon(d.slice(0,7)):d||'';
const lKey=r=>r.w||'n:'+(r.a||'').trim().toLowerCase();
function leftR(){ // what comes from the years before, what was added and paid this year, and what is left
  const M=new Map();for(const d of upDocs('left'))for(const r of d.rows){const k=lKey(r);let x=M.get(k);if(!x)M.set(k,x={k,id:r.w||r.i,n:r.a,w:r.w,open:0,ins:[],o:[]});if(d.y<Y)x.open=r2(x.open+(r.o?-1:1)*(r.v||0));else(r.o?x.o:x.ins).push(r)}
  const P=[...M.values()].map(x=>({...x,n:people().rows.find(p=>p.i===x.w)?.a||x.n,l:r2(x.open+sum(x.ins.map(r=>r.v||0))-sum(x.o.map(r=>r.v||0)))})).filter(x=>x.open||x.ins.length||x.o.length),S=k=>r2(sum(P.map(k)));
  return{P,open:S(x=>x.open),add:S(x=>sum(x.ins.map(r=>r.v||0))),paid:S(x=>sum(x.o.map(r=>r.v||0))),l:S(x=>x.l)};
}
// their lines on the result. A line gets its name and the total beside it; the amount is taken only with "Use it", so no result changes alone.
const RL=[['have','rent','Rent paid ahead',/rent|اجاره/i],['have','staffP','Owed by employees'],['owe','staffM','Owed to employees'],['owe','left','Owed to partners',/owed to partners|profit left/i]];
// the first way of the salaries: all they took on top, all salaries below. A line that already has its amount stays until the new way is chosen.
const OLDL={staffP:['staffT','Taken by employees from their salary'],staffM:['staffS','Salaries of employees']},lnOf=(F,k,s)=>F[k].find(r=>r.s===s||OLDL[s]&&r.s===OLDL[s][0]),isStaff=s=>/^staff[TSPM]$/.test(s||'');
function staffPut(F,use){for(const[k,s,a]of RL.filter(x=>isStaff(x[1]))){let l=lnOf(F,k,s);if(!l)F[k].push(l={i:rid(),a,s,v:null});if(l.s!==s){l.s=s;if(l.a===OLDL[s][1])l.a=a}if(use)l.v=srcT(s)}}
const oldPay=F=>[...F.have,...F.owe].some(r=>(r.s==='staffT'||r.s==='staffS')&&r.v!=null);
function resLines(){const F=final(),st=staffR();let ch=false;
  if((st.v||st.t)&&!oldPay(F)&&RL.some(([k,s])=>isStaff(s)&&lnOf(F,k,s)?.s!==s)){staffPut(F);ch=true}
  for(const[k,s,a,re]of RL){if(isStaff(s)||F[k].some(r=>r.s===s)||!srcT(s))continue;const o=re&&F[k].find(r=>!r.s&&re.test(r.a));if(o)o.s=s;else F[k].push({i:rid(),a,s,v:null});ch=true}if(ch)save(F)}
const resLeft=()=>{const F=final();return RL.filter(([k,s,,re])=>{const t=srcT(s),l=lnOf(F,k,s)||re&&F[k].find(r=>!r.s&&re.test(r.a));return t>0&&(!l||l.v==null)}).map(x=>x[2])};
const lv=r=>isAuto(r.s)?srcT(r.s):r.v||0;
const final=()=>get(Y+'-final',{k:'final',have:HAVE.map(([a,s],i)=>({i:'h'+i,a,s:s||null,v:null})),owe:OWE.map(([a,s],i)=>({i:'o'+i,a,s:s||null,v:null}))});
const fT=d=>{const h=r2(sum(d.have.map(lv))),o=r2(sum(d.owe.map(lv)));return{h,o,r:r2(h-o)}};
const boxOff=()=>live().filter(hasOff).sort((a,b)=>a.c-b.c).map(b=>{const c=calc(b);return[b.n||'No name',c.offM?qU(c.offM,b):null,c.offM?b.p||0:null,c.dv]});
const discRows=()=>[...list('discx').rows.map(r=>[r.a||'Reduced invoice',null,null,r.v||0]),...boxOff()];
const setD=(x=FI)=>boxes.get(pre(x)+'settings')||{id:pre(x)+'settings',k:'set',t:0,name:'',logo:'',...(x==='main'?{}:{f:x})};
const files=()=>[{id:'main',n:setD('main').file||'Sange bezan'},...[...boxes.values()].filter(d=>d.k==='file'&&!d.del).sort((a,b)=>a.c-b.c)];
const fname=()=>files().find(x=>x.id===FI)?.n||'Sange bezan';
const years=()=>[...new Set([...boxes.values()].filter(d=>!d.del&&d.y&&d.k!=='log'&&inF(d)).map(d=>d.y))].sort((a,b)=>b-a);
function pickYear(){const a=years();if(a.length&&!a.includes(Y))Y=a[0]}

// ---- the steps of this year: order, own names, removed ones
function stepD(){
  const d=get(Y+'-steps',{k:'steps'}),keys=[...BASE,...customs().map(c=>'x-'+c.id)],ok=k=>keys.includes(k)||AFTER.includes(k),rows=d.rows.filter(r=>ok(r.i));
  for(const k of[...keys,...AFTER])if(!rows.some(r=>r.i===k))rows.push({i:k,n:null});
  return{...d,rows};
}
const sName=k=>{if(TT[k])return TT[k];if(isPt(k))return ptn(k)?.a||'Partner';if(isE(k))return emp(k)?.p.a||'Employee';if(/^h-\d{4}$/.test(k))return'Profit and shares '+k.slice(2);if(PROF.includes(k)&&!BASE.includes(k))return STEP[k][0];const r=stepD().rows.find(r=>r.i===k);return r?.n||(k.startsWith('x-')?boxes.get(k.slice(2))?.n:STEP[k]?.[0])||''};
const sIcon=k=>ico(STEP[k]?.[3]||FOLDER);
const inShop=r=>r.i!=='godams'||!shown().some(z=>z.i==='shop'); // the godams are a tab of Shop fabric, so the menu and the steps do not repeat them
const shown=()=>stepD().rows.filter(r=>!r.h&&!AFTER.includes(r.i));

let ed2=null,pend=[],god=null,gq='',half={},calcO=false,cg='m',cOrd=false;
const TOP=['home','steps','edit','profile'],TABS=['count','shop','godams','fabric','prices','discounts','rolls'],TABN={count:'Checklist',shop:'Boxes',godams:'Godam',fabric:'Fabric list',prices:'Price list',discounts:'Discounts',rolls:'Rolls'};
let inYr=true;const yrP=p=>inYr&&(p==='decor'||p==='assets')&&years().length>0; // opened as a step of the year
const parent=p=>yrP(p)?'steps':p==='pieces'?'shop':isE(p)?'staff':p==='home'?null:p==='steps'||p==='profile'?'home':p.startsWith('h-')?'history':isPt(p)?'people':isP(p)?'profile':'steps';
const pName=p=>p==='home'?'Sange bezan':p==='steps'?'Year '+Y:sName(p);
const eyes=()=>{const A=$('app').classList;A.toggle('hid',hid>0);A.toggle('hid1',!!(hid&1));A.toggle('hid2',!!(hid&2));A.toggle('hid3',hid===3);for(const b of document.querySelectorAll('[data-a=eye]')){const t=hid?'Hidden':'Hide';b.title='Hide amounts';b.setAttribute('aria-label','Hide amounts. Now: '+EYE[hid][0]);const s=b.querySelector('span');if(s)s.textContent=t}};
const EYE=[['Show everything','All amounts can be seen'],['Hide the main amount','Only the big total on top'],['Hide the box amounts','Every box and godam fabric'],['Hide every amount','Totals, boxes, cash, customers and all other pages']];
function eyeAsk(){
  const d=$('dlg'),dots=n=>`<i class="ev" aria-hidden="true"><b${n&1?' class="nx"':''}></b><s${n&2?' class="nx"':''}></s><s${n&2?' class="nx"':''}></s></i>`;
  d.innerHTML=`<h2>What to hide</h2><div class="eyl">${EYE.map(([t,n],i)=>`<button type="button" data-ey="${i}" aria-pressed="${hid===i}">${dots(i)}<span>${t}<small>${n}</small></span></button>`).join('')}</div><p class="note">Metres and prices still show.</p><div class="acts"><button id="dno">Cancel</button></div>`;
  $('dno').onclick=()=>d.close();d.querySelector('.eyl').onclick=e=>{const b=e.target.closest('[data-ey]');if(!b)return;hid=+b.dataset.ey;LS.set('sb.hid',hid);d.close();eyes();render();if(cur)parts();if(page==='shop')draw()};
  d.showModal();
}
{const h=LS.get('sb.hid',0);hid=h===true?1:[1,2,3].includes(h)?h:0}eyes();$('app').classList.toggle('noside',LS.get('sb.side',false)===true);
const sdTop=()=>`<div class="sdt"><button data-a="side" title="Close the menu" aria-label="Close the menu">${ico('M4 7h16M4 12h16M4 17h16')}</button>${LOGO('lg')}</div>`;
const tabsH=()=>`<div class="stabs">${TABS.map(t=>`<button data-tab="${t}" aria-pressed="${t===page}">${TABN[t]}</button>`).join('')}</div>`;
const nb=b=>{const n=notes().rows.filter(r=>!r.x&&r.a.trim()).length;return n?b('notes').replace('</button>',`<i class="nbn">${n}</i></button>`):b('notes')};
const shell=()=>{
  const A=$('app').classList;A.toggle('shopon',page==='shop');A.toggle('topon',TOP.includes(page));A.toggle('home',page==='home');A.toggle('notot',['steps','edit','count','profile','prices','notes','pieces'].includes(page)||locked());
  if(page!=='home')$('up').innerHTML=`<span aria-hidden="true">‹</span> <bdi>${esc(pName(parent(page)))}</bdi>`;
  $('stabs').innerHTML=page==='shop'?tabsH():'';
  if(TOP.includes(page))return;const at=TABS.includes(page)||page==='pieces'?'shop':isE(page)?'staff':page,b=k=>`<button data-go="${esc(k)}"${at===k?' aria-current="page"':''}>${sIcon(k)}<bdi>${esc(sName(k))}</bdi></button>`;
  if(isP(page)&&!yrP(page)){const h=page.startsWith('h-')?'history':isPt(page)?'people':page;$('side').innerHTML=`${sdTop()}<h2>Shop profile</h2><p><bdi>${esc(setD().name)}</bdi></p>`+PROF.map(k=>`<button data-go="${k}"${h===k?' aria-current="page"':''}>${sIcon(k)}<bdi>${esc(sName(k))}</bdi></button>`).join('')+(years().length?'<hr>'+nb(b):'');return}
  $('side').innerHTML=`${sdTop()}<h2>Sange bezan</h2><p>Year ${Y}</p>${shown().filter(inShop).map(r=>b(r.i)).join('')}<hr>${AFTER.map(b).join('')}<hr>${nb(b)}${b('profile')}`;
};
const PG={back:backH,home:homeH,people:peopleH,profile:profileH,history:histH,share:shareH,steps:stepsH,edit:editH,count:countH,fabric:tableH,discounts:tableH,rent:rentH,staff:staffH,left:leftH,rolls:rollsH,prices:pricesH,notes:notesH,pieces:piecesH,godams:godH,final:finH,decor:decH,bank:listH};
const tabSee=()=>{for(const b of document.querySelectorAll('.stabs'))if(b.offsetWidth&&b.scrollWidth>b.clientWidth){const a=b.querySelector('[aria-pressed=true]');if(a)b.scrollLeft=a.offsetLeft-b.offsetLeft-(b.clientWidth-a.offsetWidth)/2}};
function render(){
  if(drag){drag.late=true;return}
  shell();if(page==='shop'){draw();tabSee();return}
  const pg=$('pg'),a=document.activeElement,keep=pg.contains(a)&&a.id?{i:a.id,s:a.selectionStart,e:a.selectionEnd}:null,sc=pg.querySelector('.scroll')?.scrollTop||0,vals=Object.fromEntries([...pg.querySelectorAll('[data-keep]')].map(e=>[e.id,e.value]));
  pg.innerHTML=(locked()?lockPage:page.startsWith('h-')?shareH:isPt(page)?partH:isE(page)?empH:PG[page]||listH)();
  if(render.p===page){for(const i in vals)if($(i))$(i).value=vals[i];pg.querySelector('.scroll').scrollTop=sc;if(keep&&$(keep.i)){$(keep.i).focus();try{$(keep.i).setSelectionRange(keep.s,keep.e)}catch{}}}
  render.p=page;lastUp();status();tabSee();
}
// ---- moving around: the phone's own Back key follows the same way
const trail=[];let after=null;
const here=()=>decodeURIComponent(location.hash.slice(1))||'home';
function route(){
  clearTimeout(up.h);
  let p=here();const box=p==='box';if(box)p='shop';
  if(!(TOP.includes(p)||TABS.includes(p)||AFTER.includes(p)||BASE.includes(p)||p==='notes'||p==='pieces'||isP(p)||isPt(p)||isE(p)||p.startsWith('x-')&&boxes.has(p.slice(2))))p='home';
  if(isPt(p)&&!ptn(p))p='people';if(isE(p)&&years().includes(Y)&&!emp(p))p='staff';
  if(p!=='home'&&!isP(p)&&!years().includes(Y))p='home';
  if(!box&&cur){if(!flush()){history.pushState(null,'','#box');return}close()}
  if(box&&!cur)history.replaceState(null,'','#shop');
  const id=box&&cur?'box':p;if(trail.at(-2)===id)trail.pop();else if(trail.at(-1)!==id)trail.push(id);
  if(!isPriv(p))openP=false;
  if(p!==page){flushLive(cur?.id);lkPass=false;ed2=null;pend=[];gq='';pcK='';calcO=false;cOrd=false}
  const moved=p!==page;if(moved&&(p==='decor'||p==='assets'))inYr=!(page==='profile'||isP(page)&&!yrP(page));page=p;if(moved)render.p='';render();if(moved||route.n===undefined)draftIn();route.n=1;const q=after;after=null;q?.();
}
const go=p=>{if(here()===p)route();else location.hash=p==='home'?'':p};
const swap=p=>{history.replaceState(null,'','#'+p);trail.pop();route()};
function up(t){ // use the real Back when it leads there, so the phone's Back key never loops
  if(trail.at(-2)===t){const n=trail.length;history.back();up.h=setTimeout(()=>{if(trail.length===n&&here()!==t)swap(t)},400)}else swap(t);
}
addEventListener('hashchange',route);
addEventListener('popstate',()=>{if(here()!==(trail.at(-1)||''))route()});

const head=(t,v,x='')=>`<header class="top"><div class="sum"><h1><bdi>${esc(t)}</bdi>${v==null?'':`<strong><small>AED</small> <span id="tot">${mo(v)}</span></strong>`}</h1><div class="acts">${x}<button class="sec" data-exp="${esc(page)}">Download</button></div></div></header>`;
// ---- 1. the years
function homeH(){
  const s=setD(),ys=years();
  return`<div class="scroll"><section class="hero ph"><svg class="fold" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true"><path fill="#fff" opacity=".07" d="M120 0C170 60 110 130 190 200H260C190 130 240 60 200 0z"/><path fill="#000" opacity=".14" d="M200 0C240 60 190 130 260 200H300C240 130 290 60 250 0z"/><path fill="#fff" opacity=".12" d="M250 0C290 60 240 130 300 200H350C300 130 340 70 310 0z"/><path fill="#000" opacity=".16" d="M310 0C340 70 300 130 350 200H380C340 130 380 60 350 0z"/><path fill="#fff" opacity=".09" d="M350 0C380 60 340 130 380 200H400V0z"/></svg>${LOGO('lg')}<div><h1>Sange bezan</h1><p id="st3" role="status"></p></div><button class="lkb" data-look>${ico("M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.600-2.200-.5-1.500.4-2.800 2-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10M7.500 12.500v.01M9.500 8v.01M14.500 8v.01")}Look</button></section><div class="mid">
  <button class="go big prof" data-go="profile">${s.logo?`<img src="${esc(s.logo)}" alt="">`:sIcon('profile')}<span><bdi>${esc(s.name)||'Shop profile'}</bdi><small>Partners, past years, fixed assets and decor</small></span><i aria-hidden="true">›</i></button>${ys.length?`<button class="go big prof" data-go="notes">${sIcon('notes')}<span>Notes<small>Write anything now, finish it later</small></span><i aria-hidden="true">›</i></button>`:''}
  <div class="sleep" id="unsent" hidden></div>${asleep?sleepH:""}${clashH()}${pinH()}${bkH()}<h2 class="pt">${ys.length?'Choose a year':'Start with a year'}</h2><div class="ys">${ys.map(y=>`<button class="yb" data-year="${y}">${ico(CAL)}${y}</button>`).join('')}<button class="yb new" data-a="year">${ico('M12 5v14M5 12h14')}New year</button></div></div></div>`;
}
// ---- 3. steps
const tile=k=>{const r=stepD().rows.find(z=>z.i===k);return`<button class="go" data-go="${esc(k)}">${sIcon(k)}<span><bdi>${esc(sName(k))}</bdi>${!r?.n&&STEP[k]?`<small>${STEP[k][1]}</small>`:''}</span><i aria-hidden="true">›</i></button>`};
function stepsH(){
  return`<div class="scroll"><section class="hero slim"><h1>Year ${Y}</h1><div class="acts"><button data-go="profile">Shop profile</button><button data-a="edit">Edit steps</button></div></section><div class="wide">${yearLastH()}<h2>Steps</h2><div class="tiles">${shown().filter(inShop).map(r=>tile(r.i)).join('')}</div><h2>After the steps</h2><div class="tiles aft">${[...AFTER,'notes'].map(tile).join('')}</div><div class="acts pt"><button class="sec" data-exp="all">Download everything</button></div></div></div>`;
}
function editH(){
  const rows=stepD().rows,on=rows.filter(r=>!r.h&&!AFTER.includes(r.i)),off=rows.filter(r=>r.h),nm=r=>`<input id="en_${esc(r.i)}" data-en="${esc(r.i)}" dir="auto" aria-label="Name of the step" autocomplete="off" value="${esc(sName(r.i))}">`;
  return`<div class="scroll"><section class="hero slim"><h1>Edit steps</h1><button data-a="up">Done</button></section><div class="mid"><p class="note">Write any name, in English or Farsi. Changes save by themselves.</p>
  <div class="acts pt0"><button class="pri" data-a="page">Add a step</button><button class="sec" data-a="fa">Use Farsi names</button><button class="sec" data-a="en">Use English names</button></div>
  ${on.map((r,n)=>`<div class="er" data-i="${esc(r.i)}">${nm(r)}<button data-a="eup" aria-label="Move up"${n?'':' disabled'}>↑</button><button data-a="edn" aria-label="Move down"${n<on.length-1?'':' disabled'}>↓</button><button class="x" data-a="ehide" aria-label="Remove ${esc(sName(r.i))}">×</button></div>`).join('')}
  <h2 class="pt">After the steps</h2>${AFTER.map(k=>`<div class="er one">${nm(rows.find(r=>r.i===k))}</div>`).join('')}
  ${off.length?`<h2 class="pt">Removed steps</h2><p class="note">Their numbers are kept. Put a step back any time.</p>${off.map(r=>`<div class="er two2" data-i="${esc(r.i)}"><bdi>${esc(sName(r.i))}</bdi><button class="sec" data-a="eshow">Put back</button></div>`).join('')}`:''}
  <div class="acts pt"><button class="del" data-a="ydel">Delete the year ${Y}</button></div></div></div>`;
}
// ---- checklist: what must be measured, and what must be weighed
const lefts=(d,g)=>d.rows.filter(r=>r.g===g&&!r.x).length;
function countH(){
  const d=list('count'),rs=d.rows.filter(r=>r.g===cg),o=[...rs.filter(r=>!r.x),...rs.filter(r=>r.x)],n=rs.length-lefts(d,cg),prev=!d.rows.length&&prevNames().length;
  return tabsH()+`<div class="scroll"><div class="mid"><div class="tabs two2t">${[['m','To measure'],['w','To weigh (kg)']].map(([g,t])=>`<button data-cg="${g}" aria-pressed="${cg===g}">${t}${lefts(d,g)?', '+lefts(d,g)+' left':''}</button>`).join('')}</div>
  <form class="add" id="cf"><label>Fabric name<input id="c_a" data-keep dir="auto" autocomplete="off" enterkeyhint="done"></label><button class="pri">Add</button></form>
  ${rs.length?`<div class="acts cbar">${cOrd?`<button class="pri" data-a="cord">Done</button>${rs.length>1?'<button class="sec" data-a="caz">Sort A to Z</button>':''}`:'<button class="sec" data-a="cord">Change the order</button>'}<button class="sec" data-exp="count">PDF to print</button></div>`:''}
  ${cOrd&&rs.length?ordH(rs):rs.length?`<div class="prog" role="img" aria-label="${n} of ${rs.length} done"><span style="width:${n/rs.length*100}%"></span></div><p class="note">${n===rs.length?'All done.':n+' of '+rs.length+' done. Tap a name to tick it, or make its box and it ticks itself.'}</p>${o.map(r=>`<div class="ck${r.x?' on':''}" data-ck="${esc(r.i)}"><button data-a="ctick" aria-pressed="${!!r.x}"><span class="tk" aria-hidden="true">${r.x?'✓':''}</span><bdi>${esc(r.a)}</bdi></button>${r.x?'':'<button class="sec" data-a="cbox">Make box</button>'}<button class="x" data-a="cdel" aria-label="Remove ${esc(r.a)}">×</button></div>`).join('')}${n?'<div class="acts pt"><button class="sec" data-a="cclr">Take off all ticks</button></div>':''}`:`<div class="empty"><h2>Nothing to ${cg==='m'?'measure':'weigh'} yet</h2><p>Write every fabric you must ${cg==='m'?'measure':'weigh'}, so none is forgotten.</p>${prev?'<button class="sec" data-a="cprev">Bring the names from last year</button>':''}</div>`}</div></div>`;
}
// your own order: drag a line, or write its new number
const ordH=rs=>`<p class="note">Hold the lines <b aria-hidden="true">≡</b> and move the fabric up or down. For a long way, tap its number and write the new place. You can also change a name here. It saves by itself.</p><div class="ords">${rs.map((r,n)=>`<div class="ord" data-ck="${esc(r.i)}"><button class="grip" id="cg_${esc(r.i)}" data-grip aria-label="Move ${esc(r.a)}. Use the up and down keys.">${ico('M4 8h16M4 12h16M4 16h16')}</button><button class="no" data-a="cnum" aria-label="Place ${n+1}, change it">${n+1}</button><input id="cn_${esc(r.i)}" data-cn="${esc(r.i)}" dir="auto" autocomplete="off" aria-label="Fabric name" value="${esc(r.a)}">${r.x?'<span class="tk" role="img" aria-label="Done">✓</span>':''}</div>`).join('')}</div>`;
function ordSave(ids){const d=list('count'),mine=d.rows.filter(r=>r.g===cg),q=[...ids.map(i=>mine.find(r=>r.i===i)).filter(Boolean),...mine.filter(r=>!ids.includes(r.i))];if(q.every((r,n)=>r===mine[n]))return;d.rows=d.rows.map(r=>r.g===cg?q.shift():r);save(d)}
const ordIds=()=>list('count').rows.filter(r=>r.g===cg).map(r=>r.i);
function ordTo(i,n){const a=ordIds().filter(x=>x!==i);a.splice(n,0,i);ordSave(a);render()}
let drag=null;
function dragAt(){ // the line goes with the finger, and the page runs on near its edges
  const{el,box,sc,y,off}=drag;el.style.transform='';const mid=y-off+el.offsetHeight/2;
  for(let p;(p=el.previousElementSibling)&&mid<p.getBoundingClientRect().top+p.offsetHeight/2;)box.insertBefore(el,p);
  for(let q;(q=el.nextElementSibling)&&mid>q.getBoundingClientRect().top+q.offsetHeight/2;)box.insertBefore(q,el);
  el.style.transform=`translateY(${y-off-el.getBoundingClientRect().top}px)`;
  const r=sc.getBoundingClientRect(),v=y<r.top+70?y-r.top-70:y>r.bottom-70?y-r.bottom+70:0;drag.v=Math.max(-14,Math.min(14,v/4));
}
function dragRun(){if(!drag)return;if(drag.v){const o=drag.sc.scrollTop;drag.sc.scrollTop+=drag.v;if(drag.sc.scrollTop!==o)dragAt()}requestAnimationFrame(dragRun)}
function dragEnd(ok){
  if(!drag)return;const{el,box}=drag;drag=null;el.classList.remove('up');el.style.transform='';
  if(ok)ordSave([...box.children].map(e=>e.dataset.ck));render();
}
$('app').addEventListener('pointerdown',e=>{
  const h=e.target.closest('[data-grip]');if(!h||drag||e.button)return;const el=h.closest('.ord');e.preventDefault();
  drag={el,box:el.parentNode,sc:el.closest('.scroll'),y:e.clientY,off:e.clientY-el.getBoundingClientRect().top,v:0,id:e.pointerId};
  el.classList.add('up');dragRun();
});
// on the window: the line moves in the page while it is held, and a moved element can lose the finger
addEventListener('pointermove',e=>{if(drag&&e.pointerId===drag.id){drag.y=e.clientY;dragAt()}});
addEventListener('pointerup',e=>{if(drag&&e.pointerId===drag.id)dragEnd(true)});
addEventListener('pointercancel',e=>{if(drag&&e.pointerId===drag.id)dragEnd(false)});
$('app').addEventListener('keydown',e=>{
  const h=e.target.closest('[data-grip]'),k=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;if(!h||!k||drag)return;e.preventDefault();
  const i=h.closest('.ord').dataset.ck,n=ordIds().indexOf(i)+k;if(n>=0&&n<ordIds().length){ordTo(i,n);$('cg_'+i)?.scrollIntoView({block:'nearest'})}
});
function prevNames(){const y=years().find(y=>y<Y),s=new Map();if(y)for(const b of live(y))if(b.n&&!b.a.length)s.set(b.n+(b.w.length?'w':'m'),{a:b.n,g:b.w.length?'w':'m'});return[...s.values()]}
function tickFor(b){if(!b?.ck||b.del||!used(b)||!(b.m.length||b.w.length||b.a.length))return false;const d=list('count'),r=d.rows.find(z=>z.i===b.ck);if(r&&!r.x){r.x=1;save(d)}return true}
function nextBox(){
  const b=cur,ck=b?.ck;if(!flush())return;
  if(ck&&boxes.has(b.id)&&tickFor(b)){const d=list('count'),g=d.rows.find(r=>r.i===ck)?.g,n=d.rows.find(r=>r.g===g&&!r.x);if(n){fresh({n:n.a,ck:n.i,tab:g});return}toast('Everything on this list is ticked')}
  fresh();
}
// ---- the last changes on the page. Lines from before the diary show when they were added; the time is in their own number.
const bornAt=i=>{const t=/^[0-9a-z]{9,}$/.test(i||'')?parseInt(i.slice(0,8),36):0;return t>17e11&&t<=Date.now()+6e4?t:0};
const priv=k=>['final','share','people','decor','assets'].includes(k);
const logKey=(p=page)=>p==='share'||p.startsWith('h-')?pre()+(p==='share'?Y:p.slice(2))+'-log-share':['people','decor','assets'].includes(p)?pre()+'all-log-'+p:pre()+Y+'-log-'+(TABS.includes(p)&&p!=='discounts'&&p!=='godams'?'shop':p==='discounts'?'discx':p);
function changes(p=page){
  const D=p==='shop'?live():p==='godams'?godams():p.startsWith('x-')?[boxes.get(p.slice(2))]:BASE.includes(p)||p==='discounts'?[list(p==='discounts'?'discx':p)]:[];
  const L=boxes.get(logKey(p)),out=L&&!L.del?L.rows.map(e=>({...e,p})):[],has=new Set(out.map(e=>e.r)),old=new Map(),many=out.filter(e=>!e.r);
  for(const d of D)for(const r of d?(isBox(d)?[d]:d.rows||[]):[]){const at=isBox(d)?(d.c>17e11&&d.c<=Date.now()+6e4&&used(d)?d.c:0):bornAt(r.i),i=r.i||r.id;if(!at||has.has(i)||many.some(e=>Math.abs(e.at-at)<5e3))continue;const g=d.k==='godam'?d.id:undefined,k=(g||'')+Math.floor(at/2e3);old.has(k)||old.set(k,[]);old.get(k).push({at,w:'add',r:i,g,p,n:rowTitle(r,d),x:rowText(r,d)})}
  for(const a of old.values())a.length>5?out.push({at:a[0].at,w:'add',g:a[0].g,p,n:a.length+' lines',x:namesT(a)}):out.push(...a);
  return out.sort((a,b)=>b.at-a.at).slice(0,100);
}
// the newest of the whole year, to go on where you stopped. The pages behind the PIN are left out.
const yearLast=()=>[...shown().map(r=>r.i).filter(k=>!priv(k)),'discounts'].flatMap(k=>changes(k).slice(0,1)).sort((a,b)=>b.at-a.at)[0];
const yearLastH=()=>{const e=yearLast();return e?`<button class="lastc wideq" data-a="lastgo" data-p="${esc(e.p)}"${e.g?` data-g1="${esc(e.g)}"`:''}>${ico(STEP.back[3])}<span><small>You stopped here: ${esc(sName(e.p))}, ${chG(e)}${agoT(e.at)}</small>${chT(e,3)}</span><i aria-hidden="true">›</i></button>`:''};
const WT={add:'Added',chg:'Changed',del:'Removed',gadd:'New godam',gdel:'Godam deleted'};
const agoT=t=>{const m=Math.floor((Date.now()-t)/6e4),h=new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});return m<1?'just now':m<60?m+' min ago':dayOf(t)===dayOf()?'today '+h:dayOf(t)===dayOf(Date.now()-864e5)?'yesterday '+h:new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' '+h};
const chT=(e,max=99)=>{const c=e.c||[];return`<b class="w${e.w}">${WT[e.w]}: <bdi>${esc(hm(e.n))}</bdi></b>${e.x?`<span class="cx"><bdi>${esc(hm(e.x))}</bdi></span>`:''}${c.slice(0,max).map(([l,a,b])=>`<span class="cx"><i>${esc(l)}${a==null?'':':'}</i> ${a==null?'':b==null?`<bdi>${esc(hm(a))}</bdi>`:`<bdi class="was">${esc(hm(a))}</bdi> → <bdi class="now">${esc(hm(b))}</bdi>`}</span>`).join('')}${c.length>max?`<span class="cx">and ${c.length-max} more, tap to see</span>`:''}`};
const chG=e=>{const g=e.g&&boxes.get(e.g);return g&&!e.w.startsWith('g')?'Godam '+esc(g.n)+', ':''};
// the last change sits in the top bar, so the page keeps its room. On a narrow bar only the clock shows.
function lastUp(){
  const b=$('lastb'),e=locked()||TOP.includes(page)||['count','fabric','prices','rolls','notes','pieces','history','back'].includes(page)||isPt(page)||isE(page)?null:changes()[0];b.hidden=!e;if(!e)return;
  const c=e.c?.[0],x=e.x||(c?c[0]+(c[1]==null?'':': '+(c[2]==null?c[1]:c[1]+' → '+c[2]))+(e.c.length>1?', and '+(e.c.length-1)+' more':''):'');
  b.innerHTML=`${ico(STEP.back[3])}<span><b class="w${e.w}">${WT[e.w]}: <bdi>${esc(e.n.replace(/, price [\d.,]+$/,''))}</bdi></b><small>${chG(e)}${agoT(e.at)}${x?' · <bdi>'+esc(hm(x))+'</bdi>':''}</small></span>`;b.title='Last changes';b.setAttribute('aria-label','Last changes. '+WT[e.w]+': '+e.n);
}
function lastAsk(){
  const d=$('dlg'),C=changes(),alive=e=>{if(page==='shop')return!!e.r&&!!boxes.get(e.r)&&!boxes.get(e.r).del;if(e.g)return!!boxes.get(e.g)&&!boxes.get(e.g).del&&(!e.r||boxes.get(e.g).rows.some(r=>r.i===e.r));return!!e.r&&!!lineEl(e.r)};
  d.innerHTML=`<h2>Last changes</h2><p>The newest is on top. Tap one to go to it.</p><div class="cls chs">${C.map((e,n)=>`<button data-n="${n}"${alive(e)?'':' disabled'}><small>${chG(e)}${agoT(e.at)}${e.dv?', on the '+esc(e.dv):''}</small>${chT(e)}</button>`).join('')}</div><div class="acts"><button id="dno">Close</button></div>`;
  $('dno').onclick=()=>d.close();d.showModal();
  d.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{const e=C[b.dataset.n];d.close();if(page==='shop'){if(cur&&!flush())return;return open(boxes.get(e.r),null)}
    if(page==='godams'){god=e.g;ed2=null;pend=[];gq='';render.p='';render();draftIn()}const t=e.r&&lineEl(e.r);if(t){t.scrollIntoView({block:'center'});t.classList.add('hit')}});
}
const lineEl=i=>{const q=CSS.escape(i);return $('pg').querySelector(`tr[data-r="${q}"],.bk [data-r="${q}"],.fin[data-i="${q}"],.sh[data-s="${q}"],[data-go="p-${q}"],[data-a="dcdel"][data-i="${q}"]`)?.closest('tr,.bk,.fin,.sh,.pt1')};
// ---- lists
const monthSel=(d,t='Month')=>{const y=+(d||'').slice(0,4)||Y,m=+(d||'').slice(5)||1;return`<label>${t}<select id="r_m">${MON.map((n,i)=>`<option value="${i+1}"${i+1===m?' selected':''}>${n}</option>`).join('')}</select></label>${yearSel('r_y',y)}`};
const yearSel=(id,y)=>`<label>Year<select id="${id}">${[...Array(12)].map((_,i)=>Y+2-i).concat(y<Y-9?[y]:[]).map(v=>`<option${v===y?' selected':''}>${v}</option>`).join('')}</select></label>`;
const def=()=>isE(page)?LISTS.staff:LISTS[page]||{f:[['a','Name']],up:1};
const ldoc=()=>isE(page)?list('staff'):page.startsWith('x-')?boxes.get(page.slice(2)):page==='people'?people():page==='assets'?get('assets',{k:'assets',y:undefined}):list(page==='discounts'?'discx':page);
function nextMonth(rows){const l=rows.at(-1)?.d;if(!l)return Y+'-01';let y=+l.slice(0,4),m=+l.slice(5)+1;if(m>12){m=1;y++}return y+'-'+String(m).padStart(2,'0')}
function formH(D,d){
  const e=ed2?d.rows.find(r=>r.i===ed2):null;
  return`<form class="form" id="rf">${D.f.map(([k,l])=>k==='d'&&D.m?monthSel(e?.d||half.d||nextMonth(d.rows),l):`<label>${l}<input id="r_${k}" data-keep dir="auto" autocomplete="off" enterkeyhint="next"${k==='b'?' inputmode="tel"':k==='mn'?' inputmode="numeric"':''} value="${esc(e?.[k]||'')}"></label>`).join('')}<label>${D.v||'Amount'}<input id="r_v" data-keep inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${e?.v??''}"></label><div class="btns">${e?'<button type="button" class="rem" data-a="rrem">Remove</button>':''}<button class="pri">${e?'Save':'Add'}</button></div><p class="err" id="rerr"></p></form>`;
}
function rowsH(D,d){
  const cols=D.f,q=gq.toLowerCase();let rs=d.rows.filter(r=>!q||(r.a||'').toLowerCase().includes(q)||clean(r.b||'').includes(clean(q))),h='';
  if(D.m){rs=[...rs].sort((a,b)=>(a.d||'').localeCompare(b.d||''));let y='';rs.forEach((r,i)=>{y=r.d.slice(0,4);h+=tr(r);if(rs[i+1]?.d.slice(0,4)!==y&&new Set(rs.map(x=>x.d.slice(0,4))).size>1)h+=`<tr class="y"><td colspan="${cols.length}">${y}</td><td>${lo(sum(rs.filter(x=>x.d.startsWith(y)).map(x=>x.v)))}</td></tr>`})}
  else h=rs.map(tr).join('');
  function tr(r){return`<tr class="t${ed2===r.i?' on':''}" data-r="${esc(r.i)}">${cols.map(([k],n)=>`<td>${n?'':'<button class="nm">'}<bdi>${esc(k==='d'&&D.m?mon(r.d):r[k]||(n?'':page==='cash'?'Cash':'No name'))}</bdi>${n?'':'</button>'}</td>`).join('')}<td>${r.v==null?'':(D.v==='Share %'?f:lo)(r.v)}</td></tr>`}
  return rs.length?`<p class="note tip">Tap a line to change, rename or remove it.${page==='cash'?' You can keep every place, or only one total.':''}</p><table class="c${cols.length+1}"><thead><tr>${cols.map(c=>`<th class="b">${c[1]}</th>`).join('')}<th class="b">${D.v||'AED'}</th></tr></thead><tbody>${h}</tbody></table>`:`<div class="empty"><h2>${q?'Nothing found':'Nothing here yet'}</h2><p>${q?'Try another name.':'Type the first line above and press Add. The total adds up by itself.'}</p></div>`;
}
const searchH=n=>n>8||gq?`<div class="pad"><input id="gq" type="search" placeholder="Find by name" aria-label="Find by name" value="${esc(gq)}"></div>`:'';
function listH(){const D=def(),d=ldoc();return head(sName(page),D.opt?null:vsum(d))+`<div class="scroll">${formH(D,d)}${D.m||page==='bank'?'':searchH(d.rows.length)}${page==='bank'?bankH(d):rowsH(D,d)}${D.up?`<div class="pad"><h2>Files</h2>${filesH(d.files,'doc','Upload a file')}</div>`:''}</div>`}
function bankH(d){
  return d.rows.length?d.rows.map(r=>`<section class="bk"><div><button class="nm t" data-r="${esc(r.i)}"><bdi>${esc(r.a)||'No name'}</bdi><small>Change name or balance</small></button><b>${lo(r.v)}</b></div>${filesH(r.files,'bank:'+r.i,'Upload statement')}</section>`).join(''):`<div class="empty"><h2>Add your first bank</h2><p>Write the bank name and the closing balance, then press Add. After that you can upload its statement as PDF, Excel or a photo.</p></div>`;
}
function tableH(){
  const tb=(H,R,c)=>`<table class="c${H.length}"><thead><tr>${H.map(h=>`<th class="${c}">${h}</th>`).join('')}</tr></thead><tbody>${R.map(r=>`<tr>${r.map((c,i)=>`<td>${i?c==null?'':i===r.length-1?bo(c):typeof c==='string'?esc(c):f(c,3):`<bdi>${esc(c)}</bdi>`}</td>`).join('')}</tr>`).join('')}</tbody></table>`,x=tables(page)[0];
  if(page==='fabric')return tabsH()+head(x.t,x.v)+`<div class="scroll">${x.rows.length?tb(x.head,x.rows,'b'):'<div class="empty"><h2>Nothing here yet</h2><p>Your fabric boxes show here.</p></div>'}</div>`;
  const d=list('discx'),B=boxOff();
  return tabsH()+head(x.t,x.v)+`<div class="scroll"><p class="note tip">This list is for information. The fabric discounts are already out of the box totals.</p>
  <div class="side1 owe d1"><h2>1. Fabric discounts</h2><b>${mo(sum(B.map(r=>r[3])))}</b></div>${B.length?tb(['Fabric','Measurement','Price','AED'],B,'lt'):'<p class="note tip">What you take off in a box comes here by itself.</p>'}
  <div class="side1 owe"><h2>2. Other discounts</h2><b>${mo(vsum(d))}</b></div><p class="note tip">Invoices you reduced, or any discount that is not from a box. You write these yourself.</p>${formH(LISTS.discx,d)}${d.rows.length?rowsH(LISTS.discx,d):''}</div>`;
}
// ---- the three pages
const goesTo=t=>`<p class="note tip">${t} On the Result page press <b>Use it</b> beside the line.</p>`;
const rentTx=(r,x)=>`${x.u===1?'1 month':x.u+' months'} used, ${x.l===1?'1 month':x.l+' months'} left after December ${Y}`;
function rentH(){
  const d=list('rent'),R=rentR(),mine=R.filter(x=>x.y===Y),old=R.filter(x=>x.y<Y),tb=(X,t)=>`<table class="c4"><thead><tr>${['What for','Paid','Months left','AED left'].map(h=>`<th class="b">${h}</th>`).join('')}</tr></thead><tbody>${X.map(x=>`<tr class="${t?'t':''}${t&&ed2===x.r.i?' on':''}"${t?` data-r="${esc(x.r.i)}"`:''}><td>${t?'<button class="nm">':''}<bdi>${esc(x.r.a||'Rent')}</bdi>${t?'</button>':''}<small class="rs2">From ${mon(x.r.d)}, ${x.r.mn===1?'1 month':x.r.mn+' months'}${t?'':', paid in '+x.y}</small></td><td>${lo(x.r.v)}</td><td>${x.l} of ${x.r.mn}</td><td>${lo(x.v)}</td></tr>`).join('')}</tbody></table>`;
  return head(sName('rent'),rentT())+`<div class="scroll"><p class="note tip">Write only rent that is already paid. The app takes off the months until December ${Y} and keeps what is left.</p>${formH(LISTS.rent,d).replace('<p class="err"','<p class="note rpv" id="rpv"></p><p class="err"')}
  ${mine.length?'<p class="note tip">Tap a line to change or remove it.</p>'+tb(mine,1):''}${old.length?`<div class="pad"><h2>Paid in an earlier year</h2></div>${tb(old,0)}`:''}${R.length?'':`<div class="empty"><h2>Nothing here yet</h2><p>Example: one cheque in October pays 5 months, AED 50,000. In December 2 months are left, AED 20,000.</p></div>`}${goesTo('It goes in <b>What we have</b>.')}</div>`;
}
function rentPv(){const e=$('rpv');if(!e)return;const r={v:num($('r_v').value),mn:num($('r_mn').value),d:$('r_y').value+'-'+$('r_m').value.padStart(2,'0')};e.textContent='';if(!(r.v>0&&Number.isInteger(r.mn)&&r.mn>0&&r.mn<=120))return;const x=rentOf(r);e.textContent=rentTx(r,x)+': AED '+f(x.v)}
$('pg').addEventListener('input',()=>{if(page==='rent')rentPv()});$('pg').addEventListener('change',()=>{if(page==='rent')rentPv()});
const lnH=(t,v,s,i)=>`<p class="ln"><bdi>${esc(t)}</bdi><b>${s}${lo(v)}</b>${i?`<button type="button" class="x" data-a="odel" data-i="${esc(i)}" aria-label="Remove ${esc(t)}">×</button>`:'<i></i>'}</p>`;
const oaH=(i,t,b)=>`<form class="form oaf" data-p="${esc(i)}"><label>${t}<input id="o_v_${esc(i)}" data-keep inputmode="decimal" autocomplete="off" enterkeyhint="next"></label><label>Date or note<input id="o_b_${esc(i)}" data-keep dir="auto" autocomplete="off" enterkeyhint="done"></label><button class="sec">${b}</button><p class="err" id="o_e_${esc(i)}"></p></form>`;
const staffPrev=()=>{const d=upDocs('staff',Y-1).at(-1),bal=p=>r2((p.v||0)-sum(d.rows.filter(r=>r.o&&r.w===p.i).map(r=>r.v||0))),h=new Set(list('staff').rows.map(r=>(r.a||'').toLowerCase()));return d?d.rows.filter(r=>!r.o&&!h.has((r.a||'').toLowerCase())).map(p=>({a:p.a,v:p.v,l:bal(p),y:d.y})):[]};
const owesT=l=>l<0?'They owe us':l>0?'We owe them':'Nothing left';
const inWork=n=>shown().some(r=>r.i==='workers')&&list('workers').rows.some(r=>r.v&&(r.a||'').trim().toLowerCase()===(n||'').trim().toLowerCase());
function staffH(){
  const d=list('staff'),R=staffR(),pv=staffPrev(),q=gq.trim().toLowerCase(),P=R.P.filter(x=>!q||(x.p.a||'').toLowerCase().includes(q));
  return head(sName('staff'),null)+`<div class="scroll"><div class="bal tw"><p>They owe us<b>${lo(R.they)}</b></p><p>We owe them<b>${lo(R.we)}</b></p></div>
  ${formH(LISTS.staff,d)}<p class="note tip">Write the name and the full salary of the year. Then tap the name to open the file and write everything they took.</p>${pv.length?`<div class="pad acts"><button class="sec" data-a="sprev">Bring the employees from last year</button></div><p class="note tip">With their salary and what was left at the end of that year.</p>`:''}
  ${searchH(R.P.length)}${P.length?`<div class="emps">${P.map(x=>`<button class="go emp" data-go="e-${esc(x.p.i)}"><span><bdi>${esc(x.p.a)||'No name'}</bdi><small>Salary ${lo(r2((x.p.v||0)+x.add))}, took ${lo(x.t)}${x.o.length?', '+(x.o.length===1?'1 line':x.o.length+' lines'):''}${inWork(x.p.a)?'. Also in '+esc(sName('workers')):''}</small></span><span class="eb${x.l<0?' neg':''}"><small>${owesT(x.l)}</small><b>${lo(Math.abs(x.l))}</b></span><i aria-hidden="true">›</i></button>`).join('')}</div>`:`<div class="empty"><h2>${q?'Nothing found':'Nobody here yet'}</h2><p>${q?'Try another name.':'Write the first employee above and press Add.'}</p></div>`}
  ${goesTo('What employees owe us goes in <b>What we have</b>, and what we owe them goes in <b>What we owe</b>.').replace('Use it','Use both')}</div>`;
}
// ---- the file of one employee. New lines are quick: the day stays, the amount is ready for the next one.
let eDay='',eK='1';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
function empH(){
  const x=emp(),p=x.p,e=ed2&&ed2!==p.i?x.o.find(r=>r.i===ed2):null,q=gq.trim().toLowerCase(),qn=num(gq),k=e?e.v<0?'-1':'1':eK,day=e?e.d||'':eDay||(new Date().getFullYear()===Y?today():'');
  const L=x.o.map((r,n)=>({r,n})).filter(({r})=>!q||(r.b||'').toLowerCase().includes(q)||Math.abs(r.v)===qn||dayT(r.d).toLowerCase().includes(q)).sort((a,b)=>(b.r.d||'').localeCompare(a.r.d||'')||b.n-a.n).map(z=>z.r),gr=new Map();for(const r of L){const m=(r.d||'').slice(0,7);gr.has(m)||gr.set(m,[]);gr.get(m).push(r)}
  return head(p.a||'Employee',null)+`<div class="scroll"><div class="bal"><p>Salary<b>${lo(p.v||0)}</b></p>${x.add?`<i aria-hidden="true">+</i><p>Added<b>${lo(x.add)}</b></p>`:''}<i aria-hidden="true">−</i><p>Took<b>${lo(x.t)}</b></p><i aria-hidden="true">=</i><p class="${x.l<0?'neg':''}">${owesT(x.l)}<b>${lo(Math.abs(x.l))}</b></p></div>
  ${inWork(p.a)?`<p class="note tip warn"><bdi>${esc(p.a)}</bdi> is also in <bdi>${esc(sName('workers'))}</bdi>. Write what they took in only one of the two pages, or it counts twice.</p>`:''}
  ${ed2===p.i?formH(LISTS.staff,list('staff')):`<form class="form" id="ef"><div class="tabs two2t"><button type="button" data-a="ek" data-k="1" aria-pressed="${k==='1'}">Took money</button><button type="button" data-a="ek" data-k="-1" aria-pressed="${k==='-1'}">Add to the salary</button></div><label>Date<input id="e_d" type="date" value="${esc(day)}"></label><label>Note<input id="e_b" data-keep dir="auto" autocomplete="off" enterkeyhint="next" value="${esc(e?.b||'')}"></label><label>Amount<input id="e_v" data-keep inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${e?f(Math.abs(e.v)):''}"></label><div class="btns">${e?'<button type="button" class="sec" data-a="ecan">Cancel</button><button type="button" class="rem" data-a="rrem">Remove</button>':''}<button class="pri">${e?'Save':'Add'}</button></div><p class="err" id="eerr"></p></form>
  <div class="pad acts"><button class="sec" data-r="${esc(p.i)}">Change the name or salary</button></div>`}
  ${searchH(x.o.length).replace(/Find by name/g,'Find a note, a date or an amount')}${L.length?`<p class="note tip">${L.length===1?'1 line':L.length+' lines'}, the newest first. Tap a line to change or remove it.</p><table class="c3 et"><thead><tr><th class="b">Date</th><th class="b">Note</th><th class="b">AED</th></tr></thead><tbody>${[...gr].map(([m,R])=>`<tr class="y"><td colspan="2">${m?mon(m):'No date'}</td><td>${(z=>(z<0?'− ':'+ ')+lo(Math.abs(z)))(r2(sum(R.map(r=>-r.v))))}</td></tr>`+R.map(r=>`<tr class="t${ed2===r.i?' on':''}" data-r="${esc(r.i)}"><td><button class="nm">${r.d?+r.d.slice(8)+' '+MON[+r.d.slice(5,7)-1]:'No date'}</button></td><td><bdi>${esc(r.b||(r.v<0?'Added to the salary':'Took'))}</bdi></td><td>${r.v<0?'+ ':'− '}${lo(Math.abs(r.v))}</td></tr>`).join('')).join('')}</tbody></table>`:`<div class="empty"><p>${q?'Nothing found.':'Nothing taken yet. Write the amount above and press Add.'}</p></div>`}</div>`;
}
function empAdd(){
  const x=emp(),v=num($('e_v').value),d=list('staff'),e=ed2&&d.rows.find(r=>r.i===ed2&&r.o);if(!(v>0)){$('eerr').textContent='Write the amount as a number, like 500.';return $('e_v').focus()}
  const k=+$('ef').querySelector('[data-a=ek][aria-pressed=true]').dataset.k,r={...e,i:e?.i||rid(),a:x.p.a,w:x.p.i,o:1,v:k*v,d:$('e_d').value,b:$('e_b').value.trim()};
  if(e)d.rows[d.rows.indexOf(e)]=r;else{d.rows.push(r);eDay=r.d}ed2=null;save(d);resLines();render.p='';const c=$('pg').querySelector('.scroll'),t=c.scrollTop;render();$('e_v').focus({preventScroll:!e});if(!e)$('pg').querySelector('.scroll').scrollTop=t;
}
const leftHas=(k,y)=>upDocs('left').find(d=>d.rows.some(r=>!r.o&&r.y===y&&lKey(r)===k));
function leftPut(p,a,y,v){const r={i:rid(),a:p?.a||a,...(p?{w:p.i}:{}),v,y},h=leftHas(lKey(r),y);if(h)return`The profit of ${y} of ${r.a} is already here${h.y<Y?', from the year '+h.y:''}.`;const d=list('left');d.rows.push(r);save(d);resLines();return''}
function leftH(){
  const R=leftR(),P=people().rows;
  return head(sName('left'),null)+`<div class="scroll"><div class="bal"><p>From before<b>${lo(R.open)}</b></p><i aria-hidden="true">+</i><p>Added<b>${lo(R.add)}</b></p><i aria-hidden="true">−</i><p>Paid<b>${lo(R.paid)}</b></p><i aria-hidden="true">=</i><p>Left<b>${lo(R.l)}</b></p></div>
  <form class="form" id="lf"><label>Name<input id="l_a" data-keep dir="auto" autocomplete="off" list="lpp" enterkeyhint="next"></label><datalist id="lpp">${P.map(p=>`<option value="${esc(p.a)}">`).join('')}</datalist><label>Profit of<select id="l_y">${[...Array(10)].map((_,i)=>`<option>${Y-1-i}</option>`).join('')}</select></label><label>Not taken, AED<input id="l_v" data-keep inputmode="decimal" autocomplete="off" enterkeyhint="done"></label><button class="pri">Add</button><p class="err" id="lerr"></p></form>
  ${P.length?'<div class="pad acts"><button class="sec" data-a="lbring">Look in the shares of past years</button></div>':''}<p class="note tip">What is left here goes to the next year by itself. When you pay someone, write it here and not also in <bdi>${esc(sName('partners'))}</bdi>.</p>
  ${R.P.map(x=>`<section class="bk ac"><div><h2><bdi>${esc(x.n)}</bdi></h2><p>Left<b>${lo(x.l)}</b></p></div>${x.open?lnH('Left from before '+Y,x.open,''):''}${x.ins.map(r=>lnH('Profit of '+r.y,r.v,x.open?'+ ':'',r.i)).join('')}${x.o.map(r=>lnH('Paid'+(r.b?', '+r.b:''),r.v,'− ',r.i)).join('')}${x.l>0?oaH(x.id,'We paid, AED','Paid'):'<p class="note">All paid.</p>'}</section>`).join('')||`<div class="empty"><h2>Nothing here yet</h2><p>Example: Ali did not take 40,000 of the profit of ${Y-1}. Add it here.</p></div>`}
  ${goesTo('It goes in <b>What we owe</b>.')}</div>`;
}
function leftAsk(){ // what the shares of past years say is not given yet
  const d=$('dlg'),S=()=>allYears().filter(y=>y<Y).sort((a,b)=>b-a).flatMap(y=>people().rows.filter(p=>p.v>0&&!leftHas(p.i,y)).map(p=>({p,y,v:r2((profitOf(y)||0)*p.v/100-vs(given(p.i,y)))})).filter(x=>x.v>=1));
  if(!S().length)return toast('Nothing more is left in the shares of past years.');
  const draw=()=>{const L=S();d.innerHTML=`<h2>Not given yet</h2><p>From the profit, the share % and the payments you wrote in past years.</p><div class="lbr">${L.map((x,n)=>`<p><span><bdi>${esc(x.p.a)}</bdi><small>Profit of ${x.y}</small></span><b>${lo(x.v)}</b><button class="sec" data-n="${n}">Add</button></p>`).join('')||'<p>All are added.</p>'}</div><div class="acts"><button id="dno" class="pri">Done</button></div>`;$('dno').onclick=()=>d.close();d.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{const x=L[b.dataset.n];leftPut(x.p,x.p.a,x.y,x.v);render.p='';render();draw()})};
  draw();d.showModal();
}
const gcur=()=>{const g=godams();return g.find(x=>x.id===god)||g[0]};
function godH(){
  const g=gcur(),all=godams(),e=g&&ed2?g.rows.find(r=>r.i===ed2):null;if(!g)return tabsH()+head(sName('godams'),0)+`<div class="scroll"><div class="empty"><h2>Make your first godam</h2><p>Give it a name. Then type the rolls, or bring in your Excel or PDF file.</p><button class="pri" data-a="gnew">New godam</button></div></div>`;
  const v=num(gq),q=gq.toLowerCase(),rs=g.rows.filter(r=>!q||r.n.toLowerCase().includes(q)||r.p===v);
  return tabsH()+head(sName('godams'),godT())+`<div class="tabsg">${all.map(x=>`<button data-g="${esc(x.id)}" aria-pressed="${x===g}"><bdi>${esc(x.n)}</bdi></button>`).join('')}<button data-a="gnew">New godam</button></div><div class="scroll">
  <div class="pad"><h2><bdi>${esc(g.n)}</bdi>: ${mo(gsum(g))}</h2><div class="acts"><button class="sec" data-a="gimp">Bring in Excel or PDF</button><button class="sec" data-a="gren">Rename</button><button class="del" data-a="gdel">Delete godam</button></div></div>
  <form class="form" id="gf"><label>Fabric name<input id="g_n" data-keep dir="auto" autocomplete="off" enterkeyhint="next" value="${esc(e?.n||'')}"></label><label>Price<input id="g_p" data-keep inputmode="decimal" autocomplete="off" enterkeyhint="next" value="${e?.p??''}"></label><div class="tabs two2t gu"><button type="button" data-a="gu" data-k="0" aria-pressed="${!gPc}">Metres</button><button type="button" data-a="gu" data-k="1" aria-pressed="${gPc}">Pieces</button></div><fieldset class="rolls${gAll?' full':''}"><legend>${gPc?'How many pieces':'Metres of each roll'} <b id="gtot"></b></legend>${[...Array(gn)].map((_,n)=>`<label><span>${n+1}</span><input id="g_r${n}" data-keep inputmode="decimal" autocomplete="off" enterkeyhint="next" aria-label="Roll ${n+1}" value="${pend[n]??''}"></label>`).join('')}</fieldset><div class="btns"><button class="pri">${e?'Save':'Add fabric'}</button><button type="button" class="sec minus" data-minus="g">− Sold</button><button type="button" class="sec" data-a="groll">More rolls</button>${gn>16?`<button type="button" class="sec rall" data-a="gall">${gAll?'Make it small':'Show all rolls'}</button>`:''}${e?'<button type="button" class="sec" data-a="gcan">Cancel</button><button type="button" class="rem" data-a="grem">Remove fabric</button>':''}</div><p class="err" id="gerr"></p></form>
  ${searchH(g.rows.length)}${rs.length?`<p class="note tip">Tap a fabric to change its rolls.</p><table class="c4"><thead><tr><th class="b">Fabric</th><th class="b rc">Rolls</th><th class="b">Measurement</th><th class="b">Price</th><th class="b">AED</th></tr></thead><tbody>${rs.map(r=>`<tr class="t${ed2===r.i?' on':''}" data-r="${esc(r.i)}"><td><button class="nm"><bdi>${esc(r.n)}</bdi></button>${r.m.length>1?`<small class="rs">${runs(r.m,r.pc?'':' rolls')}</small>`:''}</td><td class="rc">${r.m.length>1?runs(r.m,r.pc?'':' rolls'):r.m.length&&!r.pc?'1 roll':''}</td><td>${qU(gm(r),r)}</td><td>${f(r.p||0,3)}</td><td>${bo(gv(r))}</td></tr>`).join('')}</tbody></table>`:`<div class="empty"><p>${q?'Nothing found.':'No fabric in this godam yet.'}</p></div>`}</div>`;
}
const look={m:'auto',c:'blue',...LS.get('sb.look',{})};
let gn=12,gAll=false,gPc=false;
const slots=n=>gn=Math.max(12,Math.ceil((n+1)/4)*4);
const rollIn=()=>[...$('pg').querySelectorAll('.rolls input')];
// the minus button: the number keyboard of many phones has no minus
let lastRoll=null;
document.addEventListener('focusin',e=>{if(e.target.closest?.('.rolls'))lastRoll=e.target.id});
document.addEventListener('pointerdown',e=>{if(e.target.closest('[data-minus]'))e.preventDefault()}); // the keyboard stays open
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-minus]');if(!b)return;let i=$(b.dataset.minus);
  if(!i){const a=rollIn();i=a.find(x=>x.id===lastRoll);if(!i||i!==document.activeElement&&i.value.trim())i=a.find(x=>!x.value.trim())}
  if(!i){gn+=4;render();i=$('g_r'+(gn-4))}
  i.focus();const a=i.selectionStart??i.value.length,z=i.selectionEnd??a;i.setRangeText('-',a,z,'end');i.dispatchEvent(new Event('input',{bubbles:true}));
});
function rolls(){const o=[];for(const i of rollIn()){if(!i.value.trim())continue;const t=metres(i.value);if(!t){$('gerr').textContent='Use a number for the metres, like 25.5. For sold metres write −11.';i.focus();return null}o.push(...t)}
  if(r2(sum(o))<0){$('gerr').textContent=below(sum(plus(o)),sum(sold(o)),{pc:gPc});return null}return o}
function spread(i){ // 7x25.5 fills seven places
  const t=terms(i.value);if(!t||t.d.length||t.m.length<2)return false;const a=rollIn(),n=a.indexOf(i),v=a.map(x=>x.value);v.splice(n,1,...t.m);const k=v.filter((x,j)=>j<n+t.m.length||String(x).trim());pend=k;slots(k.length);const nm=$('g_n').value,p=$('g_p').value;render.p='';render();$('g_n').value=nm;$('g_p').value=p;$('g_r'+Math.min(gn-1,n+t.m.length)).focus();gsumUp();return true}
function gsumUp(){const o=rollIn().map(i=>metres(i.value)||[]).flat(),n=plus(o).length,z=sum(sold(o));if($('gtot'))$('gtot').textContent=!o.length?'':gPc?(z?f(z)+' sold, ':'')+qU(sum(o),{pc:1}):n+(n===1?' roll, ':' rolls, ')+(z?f(z)+' m sold, ':'')+f(sum(o))+' m'}
// ---- result first, the calculation behind it
function finH(){
  const d=final(),T=fT(d),D=decT(),part=(k,t,v,c)=>`<div class="side1 ${c}"><h2>${t}</h2><b data-t="${k}">${mo(v)}</b></div>${d[k].map(r=>`<div class="fin" data-l="${k}" data-i="${esc(r.i)}"><input id="fa_${esc(r.i)}" class="a" dir="auto" aria-label="Line name" value="${esc(r.a)}" autocomplete="off">${isAuto(r.s)?`<output class="v" data-auto="${r.s}">${lo(lv(r))}</output>`:`<input id="fv_${esc(r.i)}" class="v" inputmode="decimal" aria-label="Amount for ${esc(r.a)}" value="${r.v==null?'':f(r.v)}" autocomplete="off">`}<button class="x" data-a="fdel" aria-label="Remove ${esc(r.a)}">×</button>${r.s?`<div class="src">${srcH(r)}</div>`:''}</div>`).join('')}<div class="pad"><button class="sec" data-a="fadd" data-k="${k}">Add a line</button></div>`;
  return`<div class="scroll"><section class="hero"><h1><bdi>${esc(sName('final'))}</bdi> ${Y}</h1><p>AED</p><div class="res" data-t="r">${mo(T.r)}</div><div class="two"><p>What we have<b data-t="have">${mo(T.h)}</b></p><p>What we owe<b data-t="owe">${mo(T.o)}</b></p></div><div class="ratio" aria-hidden="true">${ratio(T)}</div></section>
  <div class="pad acts"><button class="pri" data-a="calc" aria-expanded="${calcO}">${calcO?'Hide the calculation':'Show the calculation'}</button><button class="sec" data-go="share">Share the profit</button><button class="sec" data-exp="final">Download</button></div>
  ${resLeft().length?`<p class="note tip rl">Not in the result yet: ${resLeft().join(', ')}. ${calcO?'Press Use it on each line.':'Press Show the calculation, then Use it on each line.'}</p>`:''}
  ${decTyped(d).map(r=>`<p class="note tip rl">Decor is already in the calculation by itself. You also typed it in the line <bdi>${esc(r.a)}</bdi>, so it may count twice.</p>`).join('')}
  ${calcO?`<section class="dq"><h2><bdi>${esc(sName('decor'))}</bdi></h2><div class="add"><label>Take off this year (${Y})<input id="doff" inputmode="decimal" autocomplete="off" value="${D.now?f(D.now):''}"></label><div class="left">Left<b id="dleft">${lo(D.l)}</b></div></div><p class="err" id="derr2"></p></section>${part('have','What we have',T.h,'')}${part('owe','What we owe',T.o,'owe')}<div class="end">What we have minus what we owe<strong data-t="r">${mo(T.r)}</strong></div>`:''}</div>`;
}
function srcH(r){if(r.s==='decor:last'){const b=r2(sum((decor().rows||[]).filter(z=>z.y===Y).map(z=>z.v||0)));return`Left from ${Y-1}: ${lo(r2(srcT(r.s)-b))}${b?`, new decor in ${Y}: ${lo(b)}`:''}. It changes by itself with the ${esc(sName('decor'))} page`}if(isStaff(r.s)){const S=staffR(),ok=(r.s==='staffP'&&r.v===S.they||r.s==='staffM'&&r.v===S.we);return ok?'Same as the total of the employee files':`${r.s==='staffT'||r.s==='staffS'?'Written the first way. ':''}Employee files: they owe us ${lo(S.they)}, we owe them ${lo(S.we)} <button data-a="fuse">Use both</button>`}if(isAuto(r.s))return'Changes by itself with the '+esc(sName('decor'))+' page';const t=srcT(r.s);return r.v!=null&&r2(r.v)===t?'Same as the total in the app':`Total in the app: ${lo(t)} <button data-a="fuse">Use it</button>`}
const ratio=T=>{if(hid&1)return'';const m=Math.max(T.h,T.o,1);return`<span><i style="width:${Math.max(0,T.h/m*100)}%"></i></span><span class="o"><i style="width:${Math.max(0,T.o/m*100)}%"></i></span>`};
function finTot(d){const T=fT(d),v={have:T.h,owe:T.o,r:T.r};$('pg').querySelector('.ratio').innerHTML=ratio(T);$('pg').querySelectorAll('[data-t]').forEach(e=>e.textContent=mo(v[e.dataset.t]));$('pg').querySelectorAll('[data-auto]').forEach(e=>e.textContent=lo(srcT(e.dataset.auto)))}
// what is taken off this year; the lines on the result follow by themselves
function setOff(v){
  const d=decor(),D=decT(),others=r2(D.now-(d.offs.find(r=>r.i==='y'+Y)?.v||0)),room=r2(D.l+D.now-others);if(v>room)return'Only '+lo(room)+' is left in decor.';
  d.offs=d.offs.filter(r=>r.i!=='y'+Y);if(v-others>0)d.offs.push({i:'y'+Y,y:Y,v:r2(v-others)});save(d);decLines();return'';
}
// Two ways to show decor on the result, never both: all years together, or last year's decor with only what is taken off this year. Both leave the same.
const DEC2=[['have','decor:last','Decor of last year'],['owe','decor:now','Decor taken off']],DEC1=[['have','decor:paid','Decor paid'],['owe','decor:off','Decor taken off']];
const decNew=F=>DEC2.some(([k,s])=>F[k].some(r=>r.s===s));
function decWay(W){const d=final();undoable(d,'Decor lines changed',()=>{for(const[k,s,a]of W){const at=d[k].findIndex(r=>isAuto(r.s)),L=d[k].filter(r=>!isAuto(r.s));L.splice(at<0?L.length:at,0,{i:rid(),a,s,v:null});d[k]=L}})}
const decTyped=F=>F.have.concat(F.owe).some(r=>isAuto(r.s))?F.have.concat(F.owe).filter(r=>!r.s&&r.v&&/decor|دکور/i.test(r.a)):[];
function decLines(){const F=final(),D=decT();let ch=false;for(const[k,s,a,v]of decNew(F)?DEC2.map(x=>[...x,1]):[['have','decor:paid','Decor paid',D.p],['owe','decor:off','Decor taken off',D.o]])if(v&&!F[k].some(r=>r.s===s)){F[k].push({i:rid(),a,s,v:null});ch=true}if(ch)save(F);return ch}
function decH(){
  const d=decor(),DY=yrP('decor')?Y:years()[0]||new Date().getFullYear(),D=(()=>{const p=upTo(d.rows,DY),o=upTo(d.offs,DY);return{p,o,l:r2(p-o)}})(),tb=(k,a,t,none)=>`<section class="dc"><h2>${t}</h2>${a.length?`<table><tbody>${[...a].sort((x,y)=>x.y-y.y).map(r=>`<tr><td><bdi>${esc(r.a||(k==='offs'?'Taken off':'Paid'))}</bdi></td><td>${r.y}</td><td>${k==='offs'?'− ':''}${lo(r.v)}</td><td><button class="x" data-a="dcdel" data-k="${k}" data-i="${esc(r.i)}" aria-label="Remove">×</button></td></tr>`).join('')}</tbody></table>`:`<p class="note">${none}</p>`}<form class="form dcf" data-k="${k}"><label>${k==='offs'?'Note':'What for'}<input id="d_a_${k}" data-keep dir="auto" autocomplete="off"></label>${yearSel('d_y_'+k,DY)}<label>Amount<input id="d_v_${k}" data-keep inputmode="decimal" autocomplete="off"></label><button class="pri">${k==='offs'?'Take off':'Add'}</button><p class="err" id="d_e_${k}"></p></form></section>`;
  return head(sName('decor'),null)+`<div class="scroll"><div class="bal"><p>Paid<b>${mo(D.p)}</b></p><i aria-hidden="true">−</i><p>Taken off<b>${mo(D.o)}</b></p><i aria-hidden="true">=</i><p>Left in ${DY}<b>${mo(D.l)}</b></p></div>${tb('rows',d.rows,'What we paid','Write what the shop paid for decor, for example 100,000.')}${tb('offs',d.offs||[],'What we took off each year','Nothing taken off yet. You can also do it on the Result page.')}</div>`;
}

// ================= light, dark and colours: chosen per device =================
const LOOKS=[['blue','Blue','#1c3aa9'],['green','Green','#0c5f47'],['plum','Plum','#6b2467'],['copper','Copper','#8f4316'],['black','Black','#20232c']];
const MODES=[['auto','Same as phone'],['light','Light'],['dark','Dark']];
const lookH=()=>`<div class="modes" role="group" aria-label="Light or dark">${MODES.map(([k,t])=>`<button data-mode="${k}" aria-pressed="${look.m===k}"><span class="mp ${k}"></span>${t}</button>`).join('')}</div><div class="cols" role="group" aria-label="Colour">${LOOKS.map(([k,t,c])=>`<button data-col="${k}" aria-pressed="${look.c===k}"><span style="background:${c}"></span>${t}</button>`).join('')}</div>`;
function lookAsk(){const d=$('dlg');d.innerHTML=`<h2>Look of the app</h2><div class="lk">${lookH()}</div><div class="acts"><button class="pri" id="lkok">Done</button></div>`;d.showModal();$('lkok').onclick=()=>d.close()}
document.addEventListener('click',e=>{
  if(e.target.closest('button[data-look]'))return lookAsk();
  const b=e.target.closest('button[data-mode],button[data-col]');if(!b)return;
  if(b.dataset.mode)look.m=b.dataset.mode;else look.c=b.dataset.col;
  LS.set('sb.look',look);window.sbLook(look);
  document.querySelectorAll('.lk').forEach(x=>x.innerHTML=lookH());
  document.querySelector(`dialog[open] .lk [data-${b.dataset.mode?'mode':'col'}="${b.dataset.mode||b.dataset.col}"],.lk [data-${b.dataset.mode?'mode':'col'}="${b.dataset.mode||b.dataset.col}"]`)?.focus();
});
// ================= one partner: what they have, and every share they were given =================
const isPt=k=>/^p-/.test(k);
const ptn=(k=page)=>people().rows.find(r=>'p-'+r.i===k);
const shName=r=>people().rows.find(p=>p.i===r.w)?.a||r.n||'';
const given=(w,y)=>(y?[y]:shareYears()).flatMap(y=>shareD(y).rows.filter(r=>r.w===w&&r.v!=null).map(r=>({...r,y}))).sort((a,b)=>b.y-a.y);
const vs=a=>r2(sum(a.map(r=>r.v)));
const ava=n=>`<span class="av" aria-hidden="true">${esc([...(n||'?').trim()][0]||'?')}</span>`;
function peopleH(){
  const P=people().rows,D=LISTS.people;
  return head('Partners',null)+`<div class="scroll">${formH(D,people())}${P.length?`<p class="note tip">Tap a partner to change what they have and see every share they were given.</p><div class="pts">${P.map(p=>{const g=given(p.i);return`<button class="pt1" data-go="p-${esc(p.i)}">${ava(p.a)}<span><bdi>${esc(p.a)||'No name'}</bdi><small>${[p.v!=null?f(p.v)+'% share':'',p.cap!=null?'AED '+lo(p.cap)+' in the shop':''].filter(Boolean).join(', ')||'Share not written yet'}</small></span><span class="gv"><small>Given</small><b>${lo(vs(g))}</b></span><i aria-hidden="true">›</i></button>`}).join('')}</div>`:'<div class="empty"><h2>No partners yet</h2><p>Write a name above and press Add.</p></div>'}</div>`;
}
function partH(){
  const p=ptn();if(!p)return peopleH();
  const g=given(p.i),ys=[...new Set([...allYears().filter(y=>shareD(y).rows.some(r=>r.w===p.i)||p.v>0&&profitOf(y)>0)])];
  return`<div class="scroll"><section class="hero ptop">${ava(p.a)}<div><h1><bdi id="pt_h">${esc(p.a)||'No name'}</bdi></h1><p>Partner</p></div><div class="two"><p>Share<b id="pt_v">${p.v==null?'Not written':f(p.v)+'%'}</b></p><p>Given, all years<b id="pt_g">${mo(vs(g))}</b></p></div></section>
  <section class="card"><h2>What they have</h2><div class="sg3"><label>Name<input id="pp_a" data-pf="a" dir="auto" autocomplete="off" value="${esc(p.a||'')}"></label><label>Share %<input id="pp_v" data-pf="v" inputmode="decimal" autocomplete="off" value="${p.v==null?'':f(p.v)}"></label><label>Money in the shop, AED<input id="pp_cap" data-pf="cap" inputmode="decimal" autocomplete="off" value="${p.cap==null?'':f(p.cap)}"></label></div><p class="err" id="pperr"></p><p class="note">Saved as you type. The share % is used when you split a profit. The money in the shop is only a note, it does not change the result.</p></section>
  <div class="sbar"><h2>Shares given</h2><div class="acts"><button class="pri" data-a="pshare">Add a share</button><button class="sec" data-exp="${esc(page)}">Download</button></div></div>
  ${ys.length?ys.map(y=>{const m=shareD(y).rows.filter(r=>r.w===p.i),t=vs(m.filter(r=>r.v!=null)),pr=profitOf(y)||0,due=p.v>0?r2(pr*p.v/100):null;return`<section class="card yr1"><div class="yh"><button data-go="h-${y}">${y}<i aria-hidden="true">›</i></button><p>Profit<b>${lo(pr)}</b></p>${due!=null?`<p>Their part<b data-due="${y}">${lo(due)}</b></p>`:''}<p>Given<b data-giv="${y}">${lo(t)}</b></p>${due!=null?`<p>Left<b data-lft="${y}">${lo(r2(due-t))}</b></p>`:''}</div>${m.map(r=>payH(y,r)).join('')||'<p class="note">Nothing given for this year yet.</p>'}</section>`}).join(''):'<div class="empty"><h2>No shares yet</h2><p>Press Add a share, or share the profit of a year. Both show here.</p></div>'}
  <div class="pad"><button class="del" data-a="prem">Remove this partner</button></div></div>`;
}
const payH=(y,r,title='')=>`<div class="sh" data-s="${esc(r.i)}" data-y="${y}">${title}<div class="sg"><label>Amount<input id="sv_${y}_${esc(r.i)}" data-sf="v" inputmode="decimal" autocomplete="off" value="${r.v==null?'':f(r.v)}"></label><label>Paid by<select id="sh_${y}_${esc(r.i)}" data-sf="how">${HOW.map(h=>`<option${h===r.how?' selected':''}>${h}</option>`).join('')}</select></label><label>Cheque number<input id="so_${y}_${esc(r.i)}" data-sf="no" autocomplete="off" value="${esc(r.no||'')}"></label><label>Date<input id="sd_${y}_${esc(r.i)}" data-sf="d" autocomplete="off" value="${esc(r.d||'')}"></label></div>${filesH(r.files,'share'+y+':'+r.i,'Add cheque photo')}${title?'':`<button class="del" data-a="srem">Remove this share</button>`}</div>`;
function partTot(){
  const p=ptn();if(!p)return;$('pt_h').textContent=p.a||'No name';$('pt_v').textContent=p.v==null?'Not written':f(p.v)+'%';$('pt_g').textContent=mo(vs(given(p.i)));
  $('pg').querySelectorAll('[data-giv]').forEach(e=>{const y=+e.dataset.giv,t=vs(given(p.i,y)),due=r2((profitOf(y)||0)*(p.v||0)/100),q=k=>$('pg').querySelector(`[data-${k}="${y}"]`);e.textContent=lo(t);if(q('due')){q('due').textContent=lo(due);q('lft').textContent=lo(r2(due-t))}});
}
function partEdit(t){
  const p=ptn(),k=t.dataset.pf;if(!p)return;let v=t.value;$('pperr').textContent='';
  if(k!=='a'){const q=clean(v).replace('%','');v=q===''?null:num(q);if(v!==v||v<0||k==='v'&&v>100){$('pperr').textContent=k==='v'?'Use a share from 0 to 100.':'Use a number, like 300,000.';return}}
  p[k]=v;save(people());partTot();
}
// ================= shop profile: what stays the same from year to year =================
const isP=k=>PROF.includes(k)||/^h-\d{4}$/.test(k)||isPt(k)&&!!ptn(k);
const people=()=>get('people',{k:'people',y:undefined});
const shareD=y=>get('share-'+y,{k:'share',sy:y,y:undefined,profit:null});
const shareYears=()=>[...boxes.values()].filter(d=>d.k==='share'&&!d.del&&inF(d)).map(d=>d.sy);
const allYears=()=>[...new Set([...years(),...shareYears()])].sort((a,b)=>b-a);
const resultOf=y=>{const o=Y;Y=y;try{return fT(final()).r}finally{Y=o}};
const profitOf=y=>shareD(y).profit??(years().includes(y)?resultOf(y):null);
const pyear=()=>page==='share'?Y:+page.slice(2);
const HOW=['Cheque','Cash','Bank transfer','Other'];
const LOGO=c=>`<svg class="${c}" viewBox="0 0 120 120" aria-hidden="true"><path class="post" d="M60 20v82M42 102h36"/><circle class="knob" cx="60" cy="22" r="5"/><g class="beam"><path class="bm" d="M22 34h76"/><g class="pl"><path d="M22 34L4 76M22 34l18 42M2 76h40c-2 9-10 13-20 13S4 85 2 76z"/><circle cx="22" cy="65" r="9.5" class="roll"/><path class="spin" d="M22 65a2.5 2.5 0 0 1 2.500 2.500 5 5 0 0 1-7.500-2.500 5.500 5.500 0 0 1 10-2.500"/></g><g class="pr2"><path d="M98 34L80 76M98 34l18 42M78 76h40c-2 9-10 13-20 13s-18-4-20-13z"/><path class="wt" d="M90 74l2.500-13h11l2.500 13z"/><circle cx="98" cy="57.500" r="2.800"/></g></g></svg>`;
// ---- how many rolls, what they weigh, and the amounts with and without them
const withRolls=b=>b.w.some(w=>w.k!==net(w))?{...b,w:b.w.map(w=>({k:w.k,r:0,p:0,x:null})),cm:false,ca:false}:b; // the same box as if its rolls were fabric: only to look at, never saved
function rollR(B=live()){
  const K=()=>({p:0,r:0,q:0}),R={n:K(),kn:K(),off:K(),m:0,hand:0,handN:0,dk:0,scale:0,kg:0,met:0,metW:0,tot:0,totW:0,noN:0,noS:0,am:0,pcs:0,box:[]};
  for(const b of B){
    const c=calc(b),n=K(),m=b.pc?0:plus(b.m).length;let k=0,off=0;if(b.pc&&b.m.length)R.pcs++;
    for(const w of b.w){
      const d=w.k-net(w),t=tare(w);k+=w.k;off+=d;let any=false;for(const z in n)if(w[z]>0){n[z]+=w[z];any=true}if(!any)R.noN++;
      if(w.x!=null){if(d){R.hand+=d;R.handN++}}else if(t>0)for(const z in n)if(w[z]>0){R.kn[z]+=w[z];R.off[z]+=d*w[z]*(w[KIND[z][3]]||0)/t} // d is less than t only when the rolls weigh more than the scale showed
    }
    for(const z in n)R.n[z]+=n[z];const cw=calc(withRolls(b)),metW=cw.met,totW=cw.total;
    R.m+=m;R.scale+=k;R.dk+=c.dk;R.kg+=c.kg;if(!b.pc){R.met+=c.met;R.metW+=metW}R.tot+=c.total;R.totW+=totW;if(b.w.length&&!c.q)R.noS++;if(!m&&!b.pc&&!b.w.length&&b.a.length)R.am++;
    R.box.push({n:b.n||'No name',m,only:onlyA(b),c:n,k:b.w.length?r2(k):null,off:b.w.length?r2(off):null,kg:b.w.length?r2(c.kg):null,tot:c.total,totW});
  }
  for(const k of['hand','dk','scale','kg','met','metW','tot','totW'])R[k]=r2(R[k]);for(const z in R.off)R.off[z]=r2(R.off[z]);
  R.rolls=r2(R.m+R.n.r+R.n.q);R.all=r2(R.rolls+R.n.p);R.took=r2(R.scale-R.dk-R.kg);return R;
}
const rollN=x=>[x.m?f(x.m)+(x.m===1?' roll':' rolls'):'',...['r','q','p'].map(z=>x.c[z]?kinds(x.c[z],z):'')].filter(Boolean).join(', ');
const rollK=R=>[['On the scale, with everything',null,R.scale],...['p','r','q'].filter(z=>R.kn[z]||R.off[z]).map(z=>[KIND[z][0]+' taken off',R.kn[z],-R.off[z]]),...(R.handN?[['Taken off by hand',null,-R.hand]]:[]),...(R.dk?[['Discount in kg',null,-R.dk]]:[])];
const rollW=R=>[['Kg',R.kg,r2(R.kg+R.took)],['Metres',R.met,R.metW],['AED',R.tot,R.totW]].map(r=>[...r,r2(r[2]-r[1])]);
// how much of a fabric, always with its own unit. The price of a kg box is for one metre, so its metres stand beside the kg.
const qtyT=(b,c=calc(b))=>b.pc?qU(c.met,b):b.w.length?(plus(b.m).length?f(r2(c.met-c.wm))+' m + ':'')+f(c.kg)+' kg'+(c.wm?' = '+f(c.met)+' m':''):b.m.length?f(c.met)+' m':null;
const prT=p=>p==null?null:r2(p)===p?p:f(p,3); // only the price, the unit stands beside how much
const listX=(rows)=>({head:['Fabric','Kg','Metres','Pieces','Price','AED'],rows,sums:[1,2,3]}),boxX=b=>{const c=calc(b);return[b.n||'No name',b.w.length?r2(c.kg):null,!b.pc&&(b.m.length||b.w.length)?c.met:null,b.pc&&b.m.length?c.met:null,onlyA(b)?null:b.p,c.total]},gowX=r=>[r.n||'No name',null,r.pc?null:gm(r),r.pc?gm(r):null,r.p,gv(r)];
const rollC=R=>[['Rolls measured in metres',R.m],['Roll 58″',R.n.r],['Roll 44″',R.n.q],['Patti',R.n.p]];
const rollNote=R=>[R.pcs?`${R.pcs===1?'1 box is':f(R.pcs)+' boxes are'} in pieces and ${R.pcs===1?'has':'have'} no rolls. Only ${R.pcs===1?'its':'their'} AED is counted here.`:'',R.noN?`${R.noN===1?'1 weight has':f(R.noN)+' weights have'} no number of rolls or patti written, so ${R.noN===1?'it is':'they are'} not counted here.`:'',R.am?`${R.am===1?'1 box is':f(R.am)+' boxes are'} only a whole amount and ${R.am===1?'has':'have'} no rolls.`:'',R.noS?`${R.noS===1?'1 box in kg has':f(R.noS)+' boxes in kg have'} no sang yet, so ${R.noS===1?'its':'their'} metres are missing.`:''].filter(Boolean);
function rollsH(){
  const R=rollR(),no=rollNote(R),W=R.box.filter(x=>x.k!=null).sort((a,b)=>b.off-a.off),T=(H,B,F='')=>`<table class="c${H.length} rt"><thead><tr>${H.map(h=>`<th class="lt">${h}</th>`).join('')}</tr></thead><tbody>${B.join('')}${F}</tbody></table>`,tr=(r,c='')=>`<tr${c}>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`;
  if(!R.all&&!R.scale)return tabsH()+`<div class="scroll"><div class="empty"><h2>Nothing here yet</h2><p>When you write rolls or kg in your boxes, you see here how many rolls you have and what they weigh.</p></div></div>`;
  return tabsH()+head(sName('rolls'),null)+`<div class="scroll">
  <div class="side1 d1"><h2>How many rolls</h2><b>${f(R.rolls)}</b></div>${T(['','How many'],rollC(R).map(r=>tr([r[0],f(r[1])])),tr(['Rolls and patti together',f(R.all)],' class="y"'))}<p class="note tip">In metres, each number you wrote is one roll. The rolls of the sang and of the godams are not counted.${no.length?' '+no.join(' '):''}</p>
  ${W.length?`<div class="side1"><h2>Weight of rolls and patti</h2><b>${f(R.took)} kg</b></div>${T(['','How many','Kg'],rollK(R).map(r=>tr([r[0],r[1]==null?'':f(r[1]),r[2]<0?'− '+f(-r[2]):r[2]?f(r[2]):'0'])),tr(['Only fabric','',f(R.kg)],' class="y"'))}
  <div class="side1"><h2>Without and with rolls</h2></div>${T(['','Without rolls','With rolls'],rollW(R).map(r=>tr(r[0]==='AED'?[r[0],mo(r[1]),mo(r[2])]:[r[0],f(r[1]),f(r[2])])))}<p class="note tip"><b>Without rolls is your real fabric.</b> With rolls shows what it would be if the empty rolls and patti were counted as fabric: ${f(rollW(R)[1][3])} metres and AED ${mo(rollW(R)[2][3])} more. The sang stays without its rolls in both.</p>
  <div class="side1"><h2>Each box in kg</h2></div>${T(['Fabric','On the scale','Rolls','Fabric'],W.map(x=>tr([`<bdi>${esc(x.n)}</bdi><small class="rs">${rollN(x)}</small>`,f(x.k),f(x.off),f(x.kg)])))}<p class="note tip">All in kg. The box with the most kg of rolls is on top. The download has the metre boxes and the amounts too.</p>`:''}</div>`;
}
// ---- metres or pieces: one tap for each fabric. Only the word changes, never the number, the price or the total.
let pcV='may',pcK='',pcO=[];
const pcAll=()=>[...live().filter(b=>b.m.length&&!b.w.length).sort((a,b)=>b.c-a.c).map(b=>({k:b.id,o:b,q:calc(b).met,t:calc(b).total})),...godams().flatMap(g=>g.rows.map(r=>({k:g.id+'/'+r.i,o:r,g,q:gm(r),t:gv(r)})))];
const pcMay=x=>x.o.m.every(Number.isInteger);
function pcList(){ // a tapped line stays in its place until the list is opened again
  const A=pcAll(),q=gq.trim().toLowerCase(),v=num(gq),k=[pcV,q,Y,FI].join('|');
  if(k!==pcK){pcK=k;pcO=A.filter(x=>(pcV==='may'?pcMay(x)&&!x.o.pc:pcV==='is'?x.o.pc:true)&&(!q||(x.o.n||'').toLowerCase().includes(q)||x.o.p===v)).map(x=>x.k)}
  const M=new Map(A.map(x=>[x.k,x]));return pcO.map(k=>M.get(k)).filter(Boolean);
}
function pcSet(L,on){const D=new Set();for(const x of L){x.o.pc=on?1:0;D.add(x.g||x.o)}for(const d of D)save(d)}
function piecesH(){
  const A=pcAll(),L=pcList(),n=k=>A.filter(x=>k==='may'?pcMay(x)&&!x.o.pc:k==='is'?x.o.pc:true).length,no=L.filter(x=>!x.o.pc).length;
  return head('Metres or pieces',null).replace(/<button class="sec" data-exp[^]*?<\/button>/,'')+`<div class="scroll"><p class="note tip">Tap a fabric to change it. The number, the price and the total stay the same.</p>
  <div class="pad"><div class="tabs">${[['may','Whole numbers'],['all','All'],['is','In pieces']].map(([k,t])=>`<button data-a="pcv" data-k="${k}" aria-pressed="${pcV===k}">${t} (${n(k)})</button>`).join('')}</div></div>${searchH(A.length)}
  ${gq.trim()&&no>1?`<div class="pad acts"><button class="pri" data-a="pcq">Change these ${no} to pieces</button></div>`:''}
  ${L.length?`<div class="pcs">${L.map(x=>`<button data-a="pcu" data-k="${esc(x.k)}" aria-pressed="${!!x.o.pc}"><span class="pcn"><bdi>${esc(x.o.n)||'No name'}</bdi><small>${qU(x.q,x.o)} × ${f(x.o.p||0,3)} = ${bo(x.t)}${x.g?', '+esc(godN(x.g)):''}</small></span><span class="pcw" aria-hidden="true"><i${x.o.pc?'':' class="on"'}>Metres</i><i${x.o.pc?' class="on"':''}>Pieces</i></span></button>`).join('')}</div>`:`<div class="empty"><p>${gq?'Nothing found.':pcV==='is'?'Nothing is in pieces yet.':'Nothing here.'}</p></div>`}</div>`;
}
// ---- notes: like pieces of paper. They never change a total.
const notes=()=>get('notes',{k:'notes',y:undefined}),grow=e=>{e.style.height='auto';e.style.height=e.scrollHeight+2+'px'};
let ntDone=false;
function notesH(){
  const R=[...notes().rows].reverse(),A=R.filter(r=>!r.x),B=R.filter(r=>r.x),one=r=>`<div class="nt${r.x?' dn':''}" data-ni="${esc(r.i)}"><button type="button" class="nk" data-a="ntx" aria-pressed="${!!r.x}" aria-label="${r.x?'Not done yet':'Done'}">${ico('M5 12.500l4.500 4.500L19 7.500')}</button><textarea id="nt_${esc(r.i)}" data-nt="${esc(r.i)}" rows="1" dir="auto" aria-label="Note">${esc(r.a)}</textarea><button type="button" class="x" data-a="ntdel" aria-label="Delete this note">×</button></div>`;
  setTimeout(()=>$('pg').querySelectorAll('[data-nt]').forEach(grow));
  return head('Notes',null).replace(/<button class="sec" data-exp[^]*?<\/button>/,'')+`<div class="scroll"><div class="mid nts">
  <form id="ntf"><textarea id="nt_new" data-keep rows="3" dir="auto" aria-label="New note" placeholder="Write anything. For example: Ali owes us, amount later"></textarea><button class="pri">Save note</button></form>
  ${A.map(one).join('')||`<p class="note">${B.length?'Everything is done.':'Write above and press Save note. Tap the circle when it is done. Tap a note to change it.'}</p>`}
  ${B.length?`<button type="button" class="lnk" data-a="ntall" aria-expanded="${ntDone}">${ntDone?'Hide':'Show'} what is done (${B.length})</button>${ntDone?B.map(one).join(''):''}`:''}
  <p class="note">Notes are only for you to remember. They do not change any amount.</p></div></div>`;
}
$('pg').addEventListener('input',e=>{
  const t=e.target;if(t.id==='nt_new')return grow(t);if(!t.dataset.nt)return;grow(t);
  const d=notes(),r=d.rows.find(r=>r.i===t.dataset.nt);if(r)r.a=t.value;else d.rows.push({i:t.dataset.nt,a:t.value});save(d);
});
$('pg').addEventListener('submit',e=>{
  if(e.target.id!=='ntf')return;e.preventDefault();const t=$('nt_new'),a=t.value.trim();if(!a)return t.focus();
  const d=notes();d.rows.push({i:rid(),a});t.value='';t.style.height='';save(d);render();$('nt_new').focus();
});
$('pg').addEventListener('keydown',e=>{if(e.target.id==='nt_new'&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$('ntf').requestSubmit()}});
// ---- price list: every fabric once, only its name and price
function priceR(g=LS.get('sb.plg',false),by=LS.get('sb.pls','name')){
  const M=new Map(),put=(n,p)=>{n=(n||'').trim().replace(/\s+/g,' ');const k=n.toLowerCase()+'|'+p;if(!M.has(k))M.set(k,[n,p])},co=new Intl.Collator(['fa','en'],{numeric:true,sensitivity:'base'}).compare;let no=0;
  for(const b of live())if(b.p>0)put(b.n,b.p);else if(!onlyA(b))no++;
  if(g)for(const x of godams())for(const r of x.rows)if(r.p>0)put(r.n,r.p);else no++;
  const nm=(a,b)=>!a[0]-!b[0]||co(a[0],b[0]);return{no,rows:[...M.values()].sort((a,b)=>by==='price'?a[1]-b[1]||nm(a,b):nm(a,b)||a[1]-b[1])};
}
function pricesH(){
  const g=LS.get('sb.plg',false),by=LS.get('sb.pls','name'),R=priceR(),v=num(gq),q=gq.trim().toLowerCase(),rs=R.rows.filter(r=>!q||r[0].toLowerCase().includes(q)||r[1]===v),t=(k,o,c)=>`<div class="tabs two2t">${o.map(([x,n])=>`<button data-a="plo" data-k="${k}" data-v="${x}" aria-pressed="${String(c)===x}">${n}</button>`).join('')}</div>`;
  return tabsH()+head('Price list',null)+`<div class="scroll"><div class="plt">${t('pls',[['name','By name'],['price','By price']],by)}${godams().some(x=>x.rows.length)?t('plg',[['false','Only shop'],['true','Shop and godam']],g):''}</div>${searchH(R.rows.length)}
  <p class="note tip">${R.rows.length===1?'1 fabric':f(R.rows.length)+' fabrics'}, each name with the same price only once.${R.no?` ${R.no===1?'1 fabric has':f(R.no)+' fabrics have'} no price yet and ${R.no===1?'is':'are'} not here.`:''}</p>
  ${rs.length?`<div class="prl">${rs.map(r=>`<p><bdi>${esc(r[0])||'No name'}</bdi><b>${f(r[1],3)}</b></p>`).join('')}</div>`:`<div class="empty"><p>${q?'Nothing found.':'Write a price in your boxes and they show here.'}</p></div>`}</div>`;
}
// three columns on A4. The rows are as big as they can be on the fewest pages, and small enough for two pages while that is still easy to read.
async function pricePdf(R){
  const J=await lib('jspdf.js','jspdf'),s=setD(),W=1240,H=1754,M=54,G=24,C=3,cw=(W-2*M-(C-1)*G)/C,Z=1.6,TOP1=66,FT=26,im=s.logo?new Image():null;if(im){im.src=s.logo;await im.decode()}
  await Promise.all(['400','700'].map(w=>document.fonts.load(w+' 20px Vaz','A1آ').catch(()=>{})));
  const cap=h=>Math.floor((H-2*M-TOP1-FT)/h),pg=h=>Math.max(1,Math.ceil(R.length/(cap(h)*C)));let n=pg(32);if(n>2){for(let h=31;h>=25;h--)if(pg(h)<=2){n=2;break}if(n>2)n=pg(25)}
  let h=46;while(h>25&&pg(h)>n)h-=.5;const N=cap(h),z=Math.min(24,h*.64),c=document.createElement('canvas'),x=c.getContext('2d'),D=new J.jsPDF({unit:'mm',format:'a4',compress:true});c.width=W*Z;c.height=H*Z;
  const font=(z,b=400)=>x.font=`${b} ${z}px Vaz, system-ui, sans-serif`,rtl=t=>/^[^A-Za-z\u0590-\u08ff]*[\u0590-\u08ff]/.test(t);
  for(let i=0;i<n;i++){
    x.setTransform(Z,0,0,Z,0,0);x.fillStyle='#fff';x.fillRect(0,0,W,H);x.textBaseline='middle';x.fillStyle='#171a26';x.direction='ltr';x.textAlign='left';font(28,700);const T='Price list '+Y;x.fillText(T,M,M+18);
    const w0=x.measureText(T).width;font(20);x.fillStyle='#3f4456';x.fillText(R.length+(R.length===1?' fabric':' fabrics'),M+w0+18,M+19);
    const nm=s.name||'Sange bezan';let rx=W-M;if(im){const k=Math.min(46/im.height,150/im.width);x.drawImage(im,rx-im.width*k,M-6,im.width*k,im.height*k);rx-=im.width*k+12}font(22,700);x.direction=rtl(nm)?'rtl':'ltr';x.textAlign='right';x.fillText(nm,rx,M+18);
    for(let k=0;k<C;k++){
      const L=R.slice((i*C+k)*N,(i*C+k+1)*N),X=M+k*(cw+G);if(!L.length)break;
      L.forEach(([t,p],r)=>{
        const y=M+TOP1+r*h;if(r%2===0){x.fillStyle='#eef1fb';x.fillRect(X,y,cw,h)}x.fillStyle='#171a26';font(z,700);x.direction='ltr';x.textAlign='right';const P=f(p,3),pw=x.measureText(P).width;x.fillText(P,X+cw-8,y+h/2+1);
        t=t||'No name';const room=cw-pw-30;let q=z;font(q);const w=x.measureText(t).width;if(w>room){q=Math.max(z*.62,z*room/w*.98);font(q);if(x.measureText(t).width>room){while(t.length>1&&x.measureText(t+'…').width>room)t=t.slice(0,-1);t+='…'}}
        x.direction=rtl(t)?'rtl':'ltr';x.textAlign='left';x.fillText(t,X+8,y+h/2+1);
      });
      x.strokeStyle='#b9bfd0';x.lineWidth=1.2;x.strokeRect(X,M+TOP1,cw,L.length*h);
    }
    font(17);x.fillStyle='#5b6072';x.direction='ltr';x.textAlign='center';x.fillText('Page '+(i+1)+' of '+n,W/2,H-M+8);
    if(i)D.addPage('a4');D.addImage(c.toDataURL('image/jpeg',.9),'JPEG',0,0,210,297);
  }
  c.width=c.height=0;return D.output('blob');
}
function profileH(){
  const s=setD(),other=files().filter(x=>x.id!=='main'||FI!=='main').filter(x=>x.id!==FI);
  return`<div class="scroll"><section class="hero ph"><svg class="fold" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true"><path fill="#fff" opacity=".07" d="M120 0C170 60 110 130 190 200H260C190 130 240 60 200 0z"/><path fill="#000" opacity=".14" d="M200 0C240 60 190 130 260 200H300C240 130 290 60 250 0z"/><path fill="#fff" opacity=".12" d="M250 0C290 60 240 130 300 200H350C300 130 340 70 310 0z"/><path fill="#000" opacity=".16" d="M310 0C340 70 300 130 350 200H380C340 130 380 60 350 0z"/><path fill="#fff" opacity=".09" d="M350 0C380 60 340 130 380 200H400V0z"/></svg>${s.logo?`<img src="${esc(s.logo)}" alt="">`:LOGO('lg')}<div><h1><bdi>${esc(s.name)||'Your shop'}</bdi></h1><p>Shop profile</p></div></section><div class="wide"><div class="tiles">${PROF.slice(1).map(tile).join('')}${years().includes(Y)&&live().length?tile('rolls'):''}</div>
  <div class="prg"><div class="mid2"><h2>Look of the app</h2><p class="note" style="margin:0 0 12px">Only for this phone or computer.</p><div class="lk">${lookH()}</div></div><div class="mid2"><h2>Shop name and logo</h2><label>Shop name<input id="sname" dir="auto" value="${esc(s.name)}" autocomplete="off"></label><div class="acts pt0"><button class="sec" data-a="logo">${s.logo?'Change logo':'Add your shop logo'}</button>${s.logo?'<button class="del" data-a="nologo">Remove logo</button>':''}</div><p class="note">They go on top of your PDF and Excel files.</p>
  <h2 class="pt">Backup</h2><p class="note">Your numbers are saved online by themselves. A backup file is an extra copy for you to keep, with the photos inside. It opens only with your password.</p><div class="acts pt0"><button class="sec" data-a="bk">Save a backup</button><button class="sec" data-a="rs">Open a backup</button></div>
  ${other.length?`<h2 class="pt">Other files you made before</h2><div class="acts pt0">${other.map(x=>`<button class="sec" data-file="${esc(x.id)}"><bdi>${esc(x.n)}</bdi></button>`).join('')}</div>`:''}</div>${accH()}</div></div></div>`;
}
function histH(){
  const ys=allYears();
  return head('Past years',null,'<button class="pri" data-a="past">Add a past year</button>')+`<div class="scroll">${ys.length?ys.map(y=>{const p=profitOf(y),d=shareD(y),t=d.rows.filter(r=>r.v);return`<button class="go hy" data-go="h-${y}"><b>${y}</b><span>${p==null?'No profit written':'AED '+lo(p)}<small>${t.length?t.map(r=>`<span class="sl"><bdi>${esc(shName(r))||'No name'}</bdi><span>${lo(r.v)}</span></span>`).join(''):'Not shared yet'}</small></span><i aria-hidden="true">›</i></button>`}).join(''):'<div class="empty"><h2>No years yet</h2><p>Add a past year and write its profit and shares by hand.</p></div>'}</div>`;
}
function shRows(y){ // every partner has a line, even before anything is typed
  const d=shareD(y),P=people().rows,out=[];
  for(const p of P){const m=d.rows.filter(r=>r.w===p.i);out.push(...(m.length?m:[{i:'p-'+p.i,w:p.i,n:p.a,v:null,how:'Cheque',virt:1}]))}
  return[...out,...d.rows.filter(r=>!P.some(p=>p.i===r.w))];
}
const shBal=y=>{const p=profitOf(y)||0,s=vsum(shareD(y));return{p,s,l:r2(p-s)}};
function shareH(){
  const y=pyear(),d=shareD(y),B=shBal(y),rs=shRows(y),P=people().rows,own1=years().includes(y);
  return head((page==='share'?sName('share'):'Profit and shares')+' '+y,null)+`<div class="scroll"><div class="bal"><p>Profit<b id="sb_p">${mo(B.p)}</b></p><i aria-hidden="true">−</i><p>Shared<b id="sb_s">${mo(B.s)}</b></p><i aria-hidden="true">=</i><p>Left<b id="sb_l">${mo(B.l)}</b></p></div>
  <div class="pad pf"><label>Profit of ${y}<input id="sprofit" inputmode="decimal" autocomplete="off" value="${d.profit==null?'':f(d.profit)}" placeholder="${own1?mo(resultOf(y)):''}"></label><p class="note">${own1?'Empty means the result of the year. Write another amount if you share less or more.':'Write the profit of this year.'}</p><p class="err" id="sperr"></p>
  <div class="acts">${P.length>1&&B.p>0?`<button class="sec" data-a="split">${P.every(p=>p.v>0)?'Split by each share':'Split equally'}</button>`:''}<button class="sec" data-a="spay">Add another payment</button>${P.length?'':'<button class="pri" data-go="people">Add your partners</button>'}${page!=='share'&&!own1?`<button class="del" data-a="pastdel">Delete ${y}</button>`:''}</div></div>
  <div class="shs">${rs.map(r=>{const p=P.find(p=>p.i===r.w);return payH(y,r,`<div class="shh">${p?`<h2><bdi>${esc(p.a)}</bdi>${p.v?`<small>${f(p.v)}%</small>`:''}</h2>`:`<label>Name<input id="sn_${esc(r.i)}" data-sf="n" dir="auto" autocomplete="off" value="${esc(r.n||'')}"></label>`}${p?`<button data-go="p-${esc(p.i)}" class="lnk">Open</button>`:''}${r.virt?'':`<button class="x" data-a="srem" aria-label="Remove this payment">×</button>`}</div>`)}).join('')}</div></div>`;
}
function shRow(i,y=pyear()){ // the first thing typed makes the line real
  const d=shareD(y);let r=d.rows.find(z=>z.i===i);
  if(!r){const v=shRows(y).find(z=>z.i===i);if(!v)return{};r={...v};delete r.virt;d.rows.push(r)}
  return{d,r};
}
function shTot(){const B=shBal(pyear());$('sb_p').textContent=mo(B.p);$('sb_s').textContent=mo(B.s);$('sb_l').textContent=mo(B.l)}
const filesH=(a,o,t)=>`${(a||[]).map(x=>`<div class="fl" data-o="${esc(o)}" data-f="${esc(x.i)}">${ico(STEP.bills[3])}<span><bdi>${esc(x.n)}</bdi><small>${LS.get('sb.fn.'+x.i,0)?'Only on this device':waiting(x.i)?'On this device, going online':'Saved online'}</small></span><button class="sec" data-a="fopen">Open</button><button class="x" data-a="frem" aria-label="Remove ${esc(x.n)}">×</button></div>`).join('')}<div class="acts"><button class="sec" data-a="fadd2" data-o="${esc(o)}">${t}</button></div>`;
const ownerOf=o=>{const[k,i]=o.split(':');if(k.startsWith('share')){const{d,r}=shRow(i,+k.slice(5));return{d,obj:r}}const d=k==='bank'?list('bank'):ldoc();return{d,obj:k==='bank'?d.rows.find(r=>r.i===i):d}};
// photos are made smaller before saving, so a phone picture is quick to open
async function shrink(file){
  if(!/^image\/(jpe?g|png|webp)/.test(file.type)||file.size<4e5)return file;
  try{const im=await createImageBitmap(file),k=Math.min(1,1800/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));return b&&b.size<file.size?new File([b],file.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}):file}catch{return file}
}
function shEdit(t){
  const k=t.dataset.sf,S=t.closest('.sh'),i=S.dataset.s;let v=t.value;if(k==='v'){const q=clean(v);v=q===''?null:num(q);t.style.borderColor=v!==v?'var(--red)':'';if(v!==v)return}
  const{d,r}=shRow(i,+S.dataset.y);if(!r)return;r[k]=v;const p=people().rows.find(p=>p.i===r.w);if(p)r.n=p.a;save(d);if(k==='v')isPt(page)?partTot():shTot();
}
// ---- small dialog, since the browser's own is not allowed here
function ask(t,label,val,ok,yes='Save'){
  const d=$('dlg');d.innerHTML=`<form method="dialog"><h2>${esc(t)}</h2>${label?`<label>${esc(label)}<input id="dv" value="${esc(val)}" autocomplete="off" dir="auto"></label>`:`<p>${esc(val)}</p>`}<p class="err" id="derr"></p><div class="acts"><button type="button" id="dno">Cancel</button><button class="pri">${yes}</button></div></form>`;
  d.querySelector('form').onsubmit=e=>{e.preventDefault();const m=ok(label?$('dv').value.trim():true);if(m)$('derr').textContent=m;else d.close()};
  $('dno').onclick=()=>d.close();d.showModal();$('dv')?.select();
}
const undoable=(d,msg,fn)=>{const old=JSON.parse(JSON.stringify(d));fn();save(d);render();toast(msg,()=>{const n={...old,t:boxes.get(d.id).t};save(n);render()})};
const stepsSave=fn=>{const d=stepD();fn(d);save(d);render()};

$('app').addEventListener('click',e=>{
  const g=s=>e.target.closest(s),n=g('[data-go]'),x=g('[data-exp]'),A=g('[data-a]'),a=A?.dataset.a,r=g('[data-r]'),gt=g('[data-g]'),pm=g('[data-pm]'),tb=g('[data-tab]'),fi=g('[data-file]'),yr=g('[data-year]'),cgb=g('[data-cg]');
  if(tb){if(tb.dataset.tab!==page){const t=tb.dataset.tab;if(cur){if(!flush())return;after=()=>page!==t&&swap(t);leave()}else swap(t)}return}
  if(n){if(cur&&!flush())return;return go(n.dataset.go)}
  if(fi){FI=fi.dataset.file;LS.set('sb.file',FI);Y=LS.get('sb.year',Y);pickYear();return go('home')}
  if(yr){Y=+yr.dataset.year;LS.set('sb.year',Y);return go('steps')}
  if(cgb){cg=cgb.dataset.cg;render();return}
  if(x)return x.dataset.exp==='all'?withPin(()=>exportAsk('all')):exportAsk(x.dataset.exp);
  if(gt){god=gt.dataset.g;ed2=null;pend=[];gq='';render.p='';render();return}
  if(r){ed2=ed2===r.dataset.r?null:r.dataset.r;{const z=page==='godams'&&ed2&&gcur().rows.find(z=>z.i===ed2);pend=z?[...z.m]:[];if(z)gPc=!!z.pc}slots(pend.length);render.p='';const s=$('pg').querySelector('.scroll').scrollTop;render();if(page==='godams')gsumUp();const z=$('pg').querySelector('form.form');if(ed2&&z)z.scrollIntoView({block:'nearest'});else $('pg').querySelector('.scroll').scrollTop=s;return}
  if(!a)return;
  if(a==='up')return up(parent(page));
  if(a==='edit')return go('edit');
  if(a==='calc'){calcO=!calcO;if(calcO)resLines();render()}
  // files and years
  if(a==='year')ask('New year','Year',String(years()[0]?years()[0]+1:new Date().getFullYear()),v=>{v=num(v);if(!(v>=2000&&v<=2100&&Number.isInteger(v)))return'Type a year, like 2026.';if(years().includes(v))return'This year is already here.';
    // a new year starts with the same steps and the same result lines, but empty
    const has=years().includes(Y)&&years().length,old=has?stepD():null,F0=has?final():null,cs=has?customs():[];Y=v;LS.set('sb.year',Y);
    const map={};cs.forEach((c,n)=>{const d={...c,id:rid()+n,c:Date.now()+n,t:0,y:Y,rows:[],files:[]};map['x-'+c.id]='x-'+d.id;map['c-'+c.id]='c-'+d.id;save(d)});
    save({...get(Y+'-steps',{k:'steps'}),rows:(old?.rows||[]).map(r=>({...r,i:map[r.i]||r.i}))});
    if(F0){const c=k=>F0[k].map(l=>({...l,i:rid(),s:l.s?map[l.s]||(isAuto(l.s)?l.s:l.s.split(':')[0]===l.s?l.s:null):null,v:null}));save({...final(),have:c('have'),owe:c('owe')})}go('steps')},'Make');
  if(a==='ydel')ask('Delete the year '+Y+'?','','All its steps and numbers will go. You can undo it right after.',()=>{const D=[...boxes.values()].filter(d=>(d.y===Y||d.k==='share'&&d.sy===Y)&&inF(d)&&!d.del),y0=Y;flushLive();quietly(()=>D.forEach(d=>{d.del=true;save(d)}));pickYear();trail.length=1;swap('home');toast('Year '+y0+' deleted',()=>{quietly(()=>D.forEach(d=>{d.del=false;save(d)}));render()})},'Delete');
  // steps
  if(a==='page')ask('Add a step','Name of the step','',v=>{if(!v)return'Type a name.';const d={id:rid(),k:'custom',c:Date.now(),t:0,y:Y,n:v,rows:[],...own()};save(d);const S=stepD();save(S);render();toast('Step added',()=>{d.del=true;save(d);render()})},'Add');
  if(a==='fa'||a==='en')stepsSave(d=>d.rows.forEach(z=>{if(STEP[z.i])z.n=a==='fa'?STEP[z.i][2]:null}));
  if(['eup','edn','ehide','eshow'].includes(a)){const k=g('.er').dataset.i;stepsSave(d=>{const vis=d.rows.filter(z=>!z.h&&!AFTER.includes(z.i)),z=d.rows.find(q=>q.i===k);if(a==='ehide')z.h=1;else if(a==='eshow')delete z.h;else{const o=vis[vis.indexOf(z)+(a==='eup'?-1:1)];if(o){const p=d.rows.indexOf(z),q=d.rows.indexOf(o);[d.rows[p],d.rows[q]]=[o,z]}}});if(a==='ehide')toast('Step removed',()=>stepsSave(d=>{delete d.rows.find(q=>q.i===k).h}))}
  // checklist
  if(['ctick','cbox','cdel'].includes(a)){const d=list('count'),z=d.rows.find(q=>q.i===g('[data-ck]').dataset.ck);if(a==='ctick'){z.x=z.x?0:1;save(d);render()}if(a==='cbox')fresh({n:z.a,ck:z.i,tab:z.g});if(a==='cdel')undoable(d,'Removed',()=>{d.rows=d.rows.filter(q=>q!==z)})}
  if(a==='eye')return eyeAsk();
  if(a==='side'){const c=$('app').classList.toggle('noside');LS.set('sb.side',c);(c?$('mb'):$('side').querySelector('.sdt button'))?.focus()}
  if(a==='cord'){cOrd=!cOrd;render()}
  if(a==='caz'){const d=list('count');undoable(d,'Sorted A to Z',()=>{const q=d.rows.filter(z=>z.g===cg).sort((x,y)=>x.a.localeCompare(y.a,undefined,{numeric:true,sensitivity:'base'}));d.rows=d.rows.map(z=>z.g===cg?q.shift():z)})}
  if(a==='cnum'){const i=g('[data-ck]').dataset.ck,m=ordIds().length;ask(list('count').rows.find(z=>z.i===i)?.a||'Move','New place, 1 to '+m,String(ordIds().indexOf(i)+1),v=>{v=num(v);if(!(Number.isInteger(v)&&v>=1&&v<=m))return'Type a number from 1 to '+m+'.';ordTo(i,v-1);$('cg_'+i)?.scrollIntoView({block:'center'})},'Move');$('dv').inputMode='numeric'}
  if(a==='cclr'){const d=list('count');undoable(d,'Ticks taken off',()=>d.rows.forEach(z=>{if(z.g===cg)z.x=0}))}
  if(a==='cprev'){const d=list('count');undoable(d,'Names from last year added',()=>{d.rows=prevNames().map((z,n)=>({i:rid()+n,...z}))})}
  if(a==='past')ask('Add a past year','Year',String((allYears().at(-1)||new Date().getFullYear())-1),v=>{v=num(v);if(!(v>=1950&&v<=2100&&Number.isInteger(v)))return'Type a year, like 2015.';if(!allYears().includes(v))save(shareD(v));go('h-'+v)},'Add');
  if(a==='pastdel'){const d=shareD(pyear());d.del=true;save(d);up('history');toast('Year removed',()=>{d.del=false;save(d);render()})}
  if(a==='split'){const y=pyear(),d=shareD(y),P=people().rows,by=P.every(p=>p.v>0),W=by?sum(P.map(p=>p.v)):P.length,tot=profitOf(y);undoable(d,'Profit split between '+P.length+' partners',()=>{let left=tot;P.forEach((p,n)=>{const v=n===P.length-1?r2(left):r2(tot*(by?p.v:1)/W);left-=v;const m=d.rows.find(r=>r.w===p.i);if(m)m.v=v;else d.rows.push({i:'p-'+p.i,w:p.i,n:p.a,v,how:'Cheque'})});render.p=''})}
  if(a==='spay'){const y=pyear(),P=people().rows;ask('Add another payment','Who was it paid to?','',v=>{if(!v)return'Type a name.';const p=P.find(p=>p.a===v),d=shareD(y);if(p&&!d.rows.some(r=>r.w===p.i))d.rows.push({i:'p-'+p.i,w:p.i,n:p.a,v:null,how:'Cheque'});d.rows.push({i:rid(),w:p?.i||null,n:v,v:null,how:'Cheque'});save(d);render()},'Add');const i=$('dv');if(i){i.setAttribute('list','pp');i.insertAdjacentHTML('afterend','<datalist id="pp">'+P.map(p=>`<option value="${esc(p.a)}">`).join('')+'</datalist>')}}
  if(a==='pshare'){const p=ptn(),ys=allYears();ask('Add a share for '+(p.a||'partner'),'Year',String(ys[0]||new Date().getFullYear()-1),v=>{v=num(v);if(!(v>=1950&&v<=2100&&Number.isInteger(v)))return'Type a year, like 2025.';const m=num($('damt').value);if(!(m>0))return'Type the amount, like 100,000.';const d=shareD(v),r={i:d.rows.some(r=>r.i==='p-'+p.i)?rid():'p-'+p.i,w:p.i,n:p.a,v:m,how:$('dhow').value,no:$('dno2').value.trim(),d:$('ddt').value.trim()};undoable(d,'Share added',()=>d.rows.push(r))},'Add');
    $('dv').closest('label').insertAdjacentHTML('afterend',`<label>Amount, AED<input id="damt" inputmode="decimal" autocomplete="off"></label><label>Paid by<select id="dhow">${HOW.map(h=>`<option>${h}</option>`).join('')}</select></label><label>Cheque number<input id="dno2" autocomplete="off"></label><label>Date<input id="ddt" autocomplete="off"></label>`)}
  if(a==='prem'){const p=ptn(),d=people(),old=[...d.rows];d.rows=d.rows.filter(r=>r!==p);save(d);up('people');toast('Partner removed. The shares stay in the past years.',()=>{d.rows=old;save(d);render()})}
  if(a==='srem'){const d=shareD(+g('.sh').dataset.y),i=g('.sh').dataset.s;undoable(d,'Payment removed',()=>{d.rows=d.rows.filter(r=>r.i!==i);render.p=''})}
  if(a==='logo'){$('file').accept='image/*';$('file').onchange=()=>logo($('file').files[0]);$('file').value='';$('file').click()}
  if(a==='bk')withPin(backupAsk);
  if(['bone','bver','bday','bloc'].includes(a))backDo(a,A);
  if(a==='last')return lastAsk();
  if(a==='plo'){LS.set('sb.'+A.dataset.k,A.dataset.k==='plg'?A.dataset.v==='true':A.dataset.v);return render()}
  if(a==='ntall'){ntDone=!ntDone;return render()}
  if(a==='ntx'||a==='ntdel'){const d=notes(),i=A.closest('[data-ni]').dataset.ni,r=d.rows.find(r=>r.i===i);if(!r)return render();const at=d.rows.indexOf(r),was=r.x;
    if(a==='ntx'){r.x=was?0:1;save(d);render();return toast(was?'Back in your notes':'Done',()=>{const d=notes(),r=d.rows.find(r=>r.i===i);if(r){r.x=was||0;save(d);render()}})}
    d.rows.splice(at,1);save(d);render();return toast('Note deleted',()=>{const d=notes();if(!d.rows.some(z=>z.i===i))d.rows.splice(at,0,r);save(d);render()})}
  if(a==='odel'){const d=list(page);return undoable(d,'Removed',()=>{d.rows=d.rows.filter(z=>z.i!==A.dataset.i)})}
  if(a==='sprev'){const d=list('staff');return undoable(d,'Names from last year added',()=>{staffPrev().forEach((r,n)=>{const i=rid()+n;d.rows.push({i,a:r.a,v:r.v});if(r.l)d.rows.push({i:rid()+n+'b',a:r.a,w:i,v:-r.l,o:1,b:'Left from '+r.y})});resLines()})}
  if(a==='lbring')return withPin(leftAsk);
  if(a==='pcv'){pcV=A.dataset.k;pcK='';render();$('pg').querySelector('.scroll').scrollTop=0;return}
  if(a==='pcu'){const x=pcAll().find(x=>x.k===A.dataset.k);if(x)pcSet([x],!x.o.pc);return render()}
  if(a==='pcq'){const L=pcList().filter(x=>!x.o.pc);pcSet(L,true);render();return toast(L.length+' changed to pieces',()=>{const h=new Set(L.map(x=>x.k));pcSet(pcAll().filter(x=>h.has(x.k)),false);render()})}
  if(a==='lastgo'){if(A.dataset.g1)god=A.dataset.g1;return go(A.dataset.p)}
  if(a==='sbar')return savedAsk();
  if(a==='upd'){A.disabled=true;window.sbUpdate().then(x=>{A.disabled=false;if(x!=='new')toast(x==='same'?'You have the newest version':'No connection. Try again when the internet is back.')});return}
  if(a==='clash')withPin(clashAsk);
  if(a==='aout')signOut('local');
  if(a==='aall')signOut('global');
  if(a==='apass')newPass();
  if(a==='apin')newPin();
  if(a==='pset')pinAsk(()=>render());
  if(a==='rs'){$('file').accept='';$('file').onchange=async()=>{let o,F;try{o=await readBackup($('file').files[0]);if(!o)return;F=o._files||{};delete o._files;if(!Object.keys(o).length||!Object.entries(o).every(([k,d])=>d&&d.id===k&&d.t>=0))throw 0}catch{return toast('This is not a Sange bezan backup file.')}
    openBackup(o,F)};$('file').value='';$('file').click()}
  if(a==='nologo'){const s=setD();undoable(s,'Logo removed',()=>{s.logo=''})}
  if(a==='rrem'){const d=ldoc(),was=ed2;undoable(d,'Removed',()=>{d.rows=d.rows.filter(z=>z.i!==ed2&&!(isE(page)&&z.w===ed2));ed2=null;render.p='';if(isE(page)&&was===page.slice(2)){page='staff';swap('staff')}})}
  if(a==='ek'){if(!ed2)eK=A.dataset.k;for(const b of g('.tabs').children)b.setAttribute('aria-pressed',b===A);$('e_v').focus()}
  if(a==='ecan'){ed2=null;render.p='';render()}
  // bank statement files
  if(a==='fadd2'){const o=A.dataset.o;$('file').accept='image/*,.pdf,.xlsx,.xls,.csv';$('file').onchange=()=>putFile(o,$('file').files[0]);$('file').value='';$('file').click()}
  if(a==='fopen'||a==='frem'){const el=g('.fl'),{d,obj}=ownerOf(el.dataset.o),z=obj.files.find(q=>q.i===el.dataset.f);if(a==='fopen')openFile(z,A);else {LS.set('sb.fx.'+z.i,Date.now());undoable(d,'File removed',()=>{obj.files=obj.files.filter(q=>q!==z)})}}
  if(a==='dcdel'){const d=decor(),k=A.dataset.k;undoable(d,'Removed',()=>{d[k]=d[k].filter(z=>z.i!==A.dataset.i)})}
  if(a==='gnew')ask('New godam','Name of the godam','Godam '+(godams().length+1),v=>{if(!v)return'Type a name.';const d={id:rid(),k:'godam',c:Date.now(),t:0,y:Y,n:v,rows:[],...own()};save(d);god=d.id;ed2=null;pend=[];render.p='';render()},'Add');
  if(a==='gren'){const d=gcur();ask('Rename godam','Name of the godam',d.n,v=>{if(!v)return'Type a name.';d.n=v;save(d);render()})}
  if(a==='gdel'){const d=gcur();undoable(d,'Godam deleted',()=>{d.del=true;ed2=null;pend=[];render.p=''})}
  if(a==='gall'){gAll=!gAll;pend=rollIn().map(i=>i.value);render();return}
  if(a==='groll'){gn+=4;render();$('g_r'+(gn-4)).focus()}
  if(a==='gu'){gPc=A.dataset.k==='1';pend=rollIn().map(i=>i.value);render();return gsumUp()}
  if(a==='gcan'){ed2=null;pend=[];slots(0);render.p='';render()}
  if(a==='grem'){const d=gcur();undoable(d,'Removed',()=>{d.rows=d.rows.filter(z=>z.i!==ed2);ed2=null;pend=[];render.p=''})}
  if(a==='gimp'){$('file').accept='.xlsx,.xls,.csv,.pdf';$('file').onchange=()=>importX($('file').files[0]);$('file').value='';$('file').click()}
  if(a==='fadd'){const k=A.dataset.k,src=[['','I write the amount myself'],['fabric','Shop fabric and godams'],...(shown().some(r=>r.i==='staff')?[['staff','Employees: they owe us, and we owe them']]:[]),...shown().filter(r=>!['shop','godams','staff','decor'].includes(r.i)).map(r=>[r.i.startsWith('x-')?'c-'+r.i.slice(2):r.i,sName(r.i)])],F=final(),two=decNew(F),W=two?DEC1:DEC2;
    src.push(['decor','Decor: '+(two?'all years together':'last year, and taken off this year')]);
    ask('Add a line','Name of the line','',v=>{const s=$('dsrc').value||null;if(s==='decor')return void decWay(W);if(s==='staff'){const q=final();return void undoable(q,'Both employee lines are set',()=>staffPut(q,1))}v=v||(s?src.find(z=>z[0]===s)[1]:'');if(!v)return'Type a name.';const d=final();d[k].push({i:rid(),a:v,s,v:s?srcT(s):null});save(d);render()},'Add');
    $('dv').closest('label').insertAdjacentHTML('afterend',`<label>Show the total of a page beside it<select id="dsrc">${src.map(z=>`<option value="${esc(z[0])}">${esc(z[1])}</option>`).join('')}</select></label><p class="note" id="dsn"></p>`);
    $('dsrc').onchange=()=>{const t=W.map(x=>lo(srcT(x[1])));$('dsn').textContent=$('dsrc').value==='decor'?`This adds two lines: ${W[0][2]}, ${t[0]}, in What we have, and ${W[1][2]}, ${t[1]}, in What we owe. They take the place of the decor lines you have now. What is left, ${lo(decT().l)}, shows on the Decor page.`:$('dsrc').value==='staff'?`This sets two lines: Owed by employees, ${lo(srcT('staffP'))}, in What we have, and Owed to employees, ${lo(srcT('staffM'))}, in What we owe.`:''}}
  if(a==='fdel'||a==='fuse'){const el=g('.fin'),d=final(),k=el.dataset.l,l=d[k].find(z=>z.i===el.dataset.i);if(a==='fuse'&&isStaff(l.s))undoable(d,'Both employee lines are set',()=>staffPut(d,1));else if(a==='fuse'){l.v=srcT(l.s);save(d);render()}else if(DEC2.some(x=>x[1]===l.s))undoable(d,'Both decor lines removed',()=>{for(const q of['have','owe'])d[q]=d[q].filter(z=>!DEC2.some(x=>x[1]===z.s))});else undoable(d,'Line removed',()=>{d[k]=d[k].filter(z=>z!==l)})}
});
$('app').addEventListener('input',e=>{const i=e.target.dataset.cn,v=e.target.value.trim();if(!i||!v)return;const d=list('count'),r=d.rows.find(q=>q.i===i);if(r&&r.a!==v){r.a=v;save(d)}});
$('app').addEventListener('submit',e=>{
  e.preventDefault();const T=e.target;
  if(T.id==='cf'){const v=$('c_a').value.trim();if(v){const d=list('count');d.rows.push({i:rid(),a:v,g:cg});save(d);$('c_a').value='';render()}$('c_a').focus()}
  if(T.classList.contains('dcf')){const k=T.dataset.k,v=num($('d_v_'+k).value),y=+$('d_y_'+k).value,d=decor(),er=$('d_e_'+k);if(!(v>0)){er.textContent='Type the amount as a number, like 100,000.';return}
    if(k==='offs'&&v>r2(upTo(d.rows,y)-upTo(d.offs,y))){er.textContent='That is more than what is left in decor.';return}
    d[k]=[...(d[k]||[]),{i:rid(),a:$('d_a_'+k).value.trim(),y,v}];save(d);if(years().includes(Y))decLines();render.p='';render()}
  if(e.target.id==='rf'){
    const D=page==='discounts'?LISTS.discx:def(),d=ldoc(),rv=$('r_v').value.trim(),v=D.opt&&!rv?null:num(rv);if(v!=null&&!(v>=0)){$('rerr').textContent='Type the amount as a number, like 1,250 or 1250.50.';$('r_v').focus();return}
    const r={...d.rows.find(z=>z.i===ed2),i:ed2||rid(),v};for(const[k]of D.f)r[k]=k==='d'&&D.m?$('r_y').value+'-'+$('r_m').value.padStart(2,'0'):$('r_'+k).value.trim();
    if(page==='rent'){r.mn=num(r.mn);if(!(Number.isInteger(r.mn)&&r.mn>0&&r.mn<=120)){$('rerr').textContent='Write how many months it pays for, like 5.';$('r_mn').focus();return}if(!(v>0)){$('rerr').textContent='Write the amount you paid.';$('r_v').focus();return}}
    if(page==='staff'||isE(page)){if(!r.a){$('rerr').textContent='Write the name.';$('r_a').focus();return}for(const z of d.rows)if(z.o&&z.w===r.i)z.a=r.a}
    const at=d.rows.findIndex(z=>z.i===ed2);if(at>=0)d.rows[at]=r;else d.rows.push(r);
    ed2=null;save(d);if(page==='rent'||page==='staff'||isE(page))resLines();render.p='';render();if(isE(page))return;$(D.m?'r_v':'r_'+D.f[0][0]).focus();
  }
  if(T.id==='ef')return empAdd();
  if(T.id==='lf'){
    const a=$('l_a').value.trim(),y=+$('l_y').value,v=num($('l_v').value),p=people().rows.find(p=>(p.a||'').trim().toLowerCase()===a.toLowerCase()&&a);if(!a){$('lerr').textContent='Write the name.';$('l_a').focus();return}if(!(v>0)){$('lerr').textContent='Write the amount as a number, like 40,000.';$('l_v').focus();return}
    const m=leftPut(p,a,y,v);if(m){$('lerr').textContent=m;return}render.p='';render();$('l_a').focus();
  }
  if(T.classList.contains('oaf')){
    const i=T.dataset.p,v=num($('o_v_'+i).value),b=$('o_b_'+i).value.trim(),er=$('o_e_'+i),x=leftR().P.find(x=>x.id===i);if(!x)return;
    if(!(v>0)){er.textContent='Write the amount as a number, like 5,000.';$('o_v_'+i).focus();return}if(v>x.l){er.textContent='Only '+lo(x.l)+' is left for them.';return}
    const d=list(page);d.rows.push({i:rid(),a:x.n,...(x.w?{w:x.w}:{}),v,b,o:1});save(d);resLines();render.p='';render();
  }
  if(e.target.id==='gf'){
    const m=rolls();if(!m)return;const n=$('g_n').value.trim(),p=num($('g_p').value),d=gcur();if(!n||!(p>=0)){$('gerr').textContent=n?'Type the price as a number, like 7.5.':'Type the fabric name.';$(n?'g_p':'g_n').focus();return}
    const r={...d.rows.find(z=>z.i===ed2),i:ed2||rid(),n,p,m,...(gPc?{pc:1}:{pc:0})},at=d.rows.findIndex(z=>z.i===ed2);if(at>=0)d.rows[at]=r;else d.rows.push(r);
    ed2=null;pend=[];slots(0);save(d);render.p='';render();$('g_n').focus();
  }
});
$('pg').addEventListener('keydown',e=>{ // Enter goes to the next box, and in Metres it adds the roll
  if(e.key!=='Enter'||e.isComposing||e.target.tagName!=='INPUT')return;const t=e.target;
  if(t.closest('.rolls')){if(!t.value.trim())return;e.preventDefault();if(spread(t))return;const a=rollIn(),n=a.indexOf(t);if(n===a.length-1){gn+=4;render()}$('g_r'+(n+1)).focus();return}
  if(t.closest('form')){const a=[...t.closest('form').querySelectorAll('input')],n=a[a.indexOf(t)+1];if(n){e.preventDefault();n.focus()}}
  else if(t.closest('.fin')){e.preventDefault();const a=[...$('pg').querySelectorAll('.fin input')];a[a.indexOf(t)+(t.className==='v'?2:1)]?.focus()}
});
$('pg').addEventListener('input',e=>{
  const t=e.target,el=t.closest('.fin');
  if(t.closest('.rolls'))gsumUp();
  if(t.id==='sprofit'){const q=clean(t.value),v=q===''?null:num(q),d=shareD(pyear());$('sperr').textContent=v===v?'':'Use a number, like 300,000.';if(v===v){d.profit=v;save(d);shTot()}}
  if(t.dataset.sf)shEdit(t);
  if(t.dataset.pf)partEdit(t);
  if(t.id==='gq'){gq=t.value.trim();render()}
  if(t.dataset.cn&&!t.value.trim())t.value=list('count').rows.find(q=>q.i===t.dataset.cn)?.a||'';
  if(t.dataset.en){const d=stepD(),z=d.rows.find(q=>q.i===t.dataset.en),v=t.value.trim();z.n=!v||v===STEP[z.i]?.[0]?null:v;save(d)}
  if(t.id==='doff'){const q=clean(t.value),v=q===''?0:num(q);$('derr2').textContent=v>=0?setOff(v):'Use a number, like 20,000.';const D=decT();$('dleft').textContent=lo(D.l);finTot(final());if(!$('pg').querySelector('[data-auto="decor:off"],[data-auto="decor:now"]')&&D.o)render()}
  if(t.id==='sname'){const s=setD();s.name=t.value.trim();save(s)}
  if(el){const d=final(),l=d[el.dataset.l].find(z=>z.i===el.dataset.i);if(t.className==='a')l.a=t.value;else{const s=clean(t.value),v=s===''?null:s[0]==='-'?-num(s.slice(1)):num(s);t.setAttribute('aria-invalid',v!==v);t.style.borderColor=v!==v?'var(--red)':'';if(v!==v)return;l.v=v}save(d);finTot(d);const s=el.querySelector('.src');if(s)s.innerHTML=srcH(l)}
});
$('pg').addEventListener('change',e=>{if(e.target.tagName==='SELECT'&&e.target.dataset.sf)shEdit(e.target)});
$('pg').addEventListener('focusout',e=>{const el=e.target.closest?.('.fin');if(el&&e.target.className==='v'){const l=final()[el.dataset.l].find(z=>z.i===el.dataset.i);if(l&&e.target.getAttribute('aria-invalid')!=='true')e.target.value=l.v==null?'':f(l.v)}});

async function logo(file){
  try{const im=await createImageBitmap(file),k=Math.min(1,320/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);const s=setD();s.logo=c.toDataURL('image/png');save(s);render()}
  catch{toast('This picture could not be opened. Try a PNG or JPG.')}
}
// ---- libraries are loaded only when a file is made or read
const lib=(u,n)=>window[n]?Promise.resolve(window[n]):new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/'+u;s.onload=()=>ok(window[n]);s.onerror=()=>no(Error('net'));document.head.append(s)});

// finds the name, price and roll columns by their titles
function readSheet(A){
  const is=(c,re)=>re.test(String(c??'').trim().toLowerCase()),N=/fabric|name|material|item|پارچه|اسم/,P=/price|cost|fee|rate|قیمت/,Tt=/total|sum|مجموع|جمع/,Am=/amount|value|aed$/;
  let h=A.findIndex(r=>r.some(c=>is(c,P))&&r.some(c=>is(c,N)&&!is(c,P)));if(h<0)return null;
  const H=A[h],p=H.findIndex(c=>is(c,P)),n=H.findIndex((c,i)=>i!==p&&is(c,N)&&!is(c,Tt)),rolls=[];let tot=-1;
  const w=Math.max(...A.slice(h,h+40).map(r=>r.length)),up=A[h-1]||[],dn=A[h+1]||[];
  for(let i=0;i<w;i++){if(i===p||i===n)continue;const c=H[i],num1=x=>/^\d{1,2}$/.test(String(x??'').trim());
    if(is(c,Tt)||is(c,/metre|meter|متر/)||is(up[i],/^total$/)){if(tot<0&&!is(c,Am))tot=i}else if(num1(c)||(c==null||c==='')&&(num1(dn[i])&&num1(dn[i+1])||num1(up[i])))rolls.push(i)}
  const V=c=>typeof c==='number'?c:num(String(c??'').replace(/aed|dhs?|درهم/gi,'')),out=[];
  for(const r of A.slice(h+1)){const nm=String(r[n]??'').trim(),pr=V(r[p]);if(!nm||is(nm,Tt))continue;let m=rolls.map(i=>V(r[i])).filter(x=>x>0);const t=tot>=0?V(r[tot]):NaN;if(!m.length&&t>0)m=[t];if(!(pr>=0)&&!m.length)continue;out.push({i:rid(),n:nm,p:pr>=0?pr:0,m,bad:t>=0&&rolls.length&&Math.abs(sum(m)-t)>.02})}
  return out;
}
// a PDF has only words and places: put the words of one line together, then read price, name, rolls and total
function pdfRows(lines){
  const out=[],N=t=>num(t.replace(/aed|dhs?/gi,''));
  for(const l of lines){
    const c=l.flatMap(t=>{const m=/^\s*((?:AED|DHS?)?\s*[\d.,]+)\s+([^\d\s].*)$/i.exec(t);return m?[m[1],m[2]]:[t]}).filter(t=>t.trim()&&!/^\s*(AED|DHS?)\s*$/i.test(t)),k=c.findIndex(t=>!(N(t)>=0)&&/\p{L}/u.test(t));if(k<0)continue;
    let e=k+1;while(e<c.length&&!(N(c[e])>=0))e++;const nm=c.slice(k,e).join(' ').trim(),b=c.slice(0,k).map(N).filter(x=>x>=0),a=c.slice(e).map(N).filter(x=>x>=0);
    if(/total|مجموع|جمع|fabric name|price|قیمت/i.test(c.slice(0,e).join(' '))||(!b.length&&a.length<2))continue;const p=b.length?b.at(-1):a.shift();if(!a.length)continue;
    let m=a,bad=false;const L=a.at(-1),T=a.at(-2);
    if(a.length>1&&Math.abs(T*p-L)<Math.max(.06,L*.002)){m=a.length>2?a.slice(0,-2):[T];bad=Math.abs(sum(m)-T)>.06}else if(a.length>1&&Math.abs(sum(a.slice(0,-1))-L)<.06)m=a.slice(0,-1);else bad=!(a.length===1&&!a[0]);
    out.push({i:rid(),n:nm,p,m:m.filter(x=>x>0),bad});
  }
  return out;
}
async function readPdf(file){
  await lib('pdf.worker.js','pdfjsWorker');const P=await lib('pdf.js','pdfjsLib'),d=await P.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise,lines=[];
  for(let n=1;n<=d.numPages;n++){const it=(await(await d.getPage(n)).getTextContent()).items.filter(i=>i.str.trim()).map(i=>({x:i.transform[4],y:i.transform[5],w:i.width,h:i.height||8,s:i.str})).sort((a,b)=>b.y-a.y||a.x-b.x);
    let row=[],y=null;const end=()=>{if(!row.length)return;row.sort((a,b)=>a.x-b.x);const c=[];let q=null;for(const i of row){if(q&&i.x-(q.x+q.w)<i.h*.35){q.s+=(i.x-(q.x+q.w)>i.h*.1?' ':'')+i.s;q.w=i.x+i.w-q.x}else c.push(q={...i})}lines.push(c.map(z=>z.s));row=[]};
    for(const i of it){if(y!=null&&Math.abs(i.y-y)>i.h*.5)end();if(!row.length)y=i.y;row.push(i)}end()}
  return pdfRows(lines);
}
async function importX(file){
  if(!file)return;
  try{
    toast('Reading '+file.name);let found;if(/\.pdf$/i.test(file.name)){const a=await readPdf(file);found=a.length?[[file.name,a]]:[]}else{const X=await lib('xlsx.js','XLSX'),wb=X.read(await file.arrayBuffer(),{type:'array'});found=wb.SheetNames.map(s=>[s,readSheet(X.utils.sheet_to_json(wb.Sheets[s],{header:1,raw:true}))]).filter(z=>z[1]?.length)}$('toast').hidden=true;
    if(!found.length)return ask('No fabrics found','','The file needs a fabric name and a price in each line. A scanned photo saved as PDF cannot be read.',()=>{},'OK');
    const many=found.length>1,rows=found.flatMap(z=>z[1]),bad=rows.filter(r=>r.bad).length;
    ask('Bring in '+rows.length+' fabrics?','',`${many?found.length+' sheets, each becomes its own godam. ':''}Metres: ${f(sum(rows.map(gm)))}. Amount: AED ${f(sum(rows.map(gv)))}. Check these with your file first.${bad?' In '+bad+(bad===1?' row':' rows')+' the rolls do not match the total in the file.':''}`,()=>{
      const strip=a=>a.map(({bad,...r})=>r);if(many)found.forEach(([s,a],i)=>{const d={id:rid(),k:'godam',c:Date.now()+i,t:0,y:Y,n:s,rows:strip(a),...own()};save(d);god=d.id});
      else{const d=gcur(),old=[...d.rows];d.rows=[...d.rows,...strip(rows)];save(d);toast(rows.length+' fabrics added',()=>{d.rows=old;save(d);render()})}render.p='';render()},'Bring in');
  }catch(e){toast(e.message==='net'?'The file reader could not load. Check your internet and try again.':'This file could not be read. Save it as Excel (.xlsx) and try again.')}
}

// ---- PDF and Excel
function tables(k){
  const L=(l,d,D)=>{const c=[...D.f],sorted=D.m?[...d.rows].sort((a,b)=>a.d.localeCompare(b.d)):d.rows;return{t:sName(l),head:[...c.map(x=>x[1]),D.v||'AED'],rows:sorted.map(r=>[...c.map(([q])=>q==='d'&&D.m?mon(r.d):r[q]||''),r.v??null]),v:vsum(d),c:'1C3AA9'}};
  if(k==='shop'||k==='fabric'||k==='shopR'){const wr=k==='shopR',B=wr?live().map(withRolls):live();return[{t:wr?'Fabric list, with rolls':k==='shop'?'Fabric list':sName(k),head:['Fabric','Measurement','Price','AED'],wd:[2.2,2,1.1,1.3],rows:B.sort((a,b)=>a.c-b.c).map(b=>{const c=calc(b);return[b.n||'No name',b.m.length||b.w.length?qtyT(b,c):null,onlyA(b)?null:prT(b.p),c.total]}),xl:listX(B.map(boxX)),v:r2(sum(B.map(b=>calc(b).total))),...(wr?{tl:'Total, rolls counted in',sum:1}:{}),c:'1C3AA9'}]}
  if(k==='rolls'){const R=rollR(),B=R.box,no=rollNote(R),c='1C3AA9';if(!R.all&&!R.scale)return[];return[{t:'How many rolls',head:['What','How many'],rows:rollC(R),v:R.all,tl:'Rolls and patti together',sum:1,int:1,c},
    ...(R.scale?[{t:'Weight of rolls and patti',head:['What','How many','Kg'],rows:rollK(R),v:R.kg,tl:'Only fabric',sum:1,int:1,c},{t:'Without and with rolls',head:['What','Without rolls','With rolls','Difference'],rows:rollW(R),v:'',c}]:[]),
    {t:'Each box',head:['Fabric','Rolls','Scale kg','Rolls kg','Fabric kg','AED','With rolls'],wd:[2.1,2.6,1.3,1.3,1.4,1.8,1.8],rows:B.map(x=>[x.n,x.only?'Whole amount':rollN(x).replace(/× Roll /g,'× '),x.k,x.off,x.kg,x.tot,x.totW]),v:r2(sum(B.map(x=>x.totW))),sums:[2,3,4,5],c},
    {t:'Good to know',head:['Notes'],wd:[1],rows:['Without rolls is your real fabric. With rolls counts the empty rolls and patti as fabric.','The sang stays without its rolls in both.','In metres, each number you wrote is one roll.','The rolls of the sang and of the godams are not counted.',...no].map(t=>[t]),v:'',c}]}
  if(k==='rent')return[{t:sName(k),head:['What for','First month','Months','Paid','Months left','AED left'],wd:[2.2,1.4,1,1.4,1.2,1.4],rows:rentR().map(x=>[x.r.a||'Rent',mon(x.r.d),String(x.r.mn),x.r.v,String(x.l),x.v]),v:rentT(),c:'1C3AA9'}];
  if(k==='staff'){const R=staffR();return R.P.length?[{t:sName(k),head:['Name','Salary','Took','They owe us','We owe them'],rows:R.P.map(x=>[x.p.a,r2((x.p.v||0)+x.add),x.t,Math.max(0,-x.l),Math.max(0,x.l)]),v:R.we,sums:[1,2,3],c:'1C3AA9'},...R.P.filter(x=>x.o.length).flatMap(x=>tables('e-'+x.p.i))]:[]}
  if(isE(k)){const x=emp(k);return[{t:x.p.a||'Employee',head:['Date','Note','AED'],wd:[1.3,3,1.4],rows:[['','Salary for the whole year',x.p.v||0],...x.o.map((r,n)=>({r,n})).sort((a,b)=>(a.r.d||'').localeCompare(b.r.d||'')||a.n-b.n).map(({r})=>[dayT(r.d),r.b||(r.v<0?'Added to the salary':'Took'),-r.v])],v:x.l,tl:owesT(x.l),sum:1,c:'1C3AA9'}]}
  if(k==='left'){const R=leftR();return[{t:sName(k),head:['Name','From before','Added','Paid','Left'],rows:R.P.map(x=>[x.n,x.open,r2(sum(x.ins.map(r=>r.v))),r2(sum(x.o.map(r=>r.v))),x.l]),v:R.l,c:'B8143A'}]}
  if(k==='prices')return[{t:'Price list',head:['Fabric','Price'],rows:priceR().rows.map(r=>[r[0]||'No name',r[1]]),v:'',c:'1C3AA9'}];
  if(k==='shopG'||k==='shopGR'){ // the shop fabric, then each godam under it, and one total
    const wr=k==='shopGR',a=tables(wr?'shopR':'shop')[0],G=godF(),sec=t=>Object.assign([t,null,null,null],{sec:1});
    return[{t:'Shop fabric and godam'+(wr?', with rolls':''),head:a.head,wd:a.wd,rows:[sec(sName('shop')),...a.rows,...G.flatMap(g=>[sec(godN(g)),...g.rows.map(r=>[r.n||'No name',qU(gm(r),r),prT(r.p),gv(r)])])],xl:listX([sec(sName('shop')),...a.xl.rows,...G.flatMap(g=>[sec(godN(g)),...g.rows.map(gowX)])]),v:r2(a.v+sum(G.map(gsum))),tl:wr?'Total together, rolls counted in':'Total together',sum:1,c:'1C3AA9'},
      {t:'Shop and godam together',head:['What','AED'],rows:[[sName('shop'),a.v],...G.map(g=>[godN(g),gsum(g)])],v:r2(a.v+sum(G.map(gsum))),tl:'Total together',sum:1,c:'1C3AA9'}]}
  if(k==='discounts'){const r=discRows();return[{t:'Discount list',head:['Fabric','Measurement','Price','AED'],wd:[2.2,1.7,1.1,1.6],rows:r,v:r2(sum(r.map(z=>z[3]))),c:'B8143A'}]}
  if(k==='godams')return godams().map(g=>({t:godN(g),head:['Fabric','Rolls','Measurement','Price','AED'],wd:[2.2,2.4,1.7,1.1,1.6],rows:g.rows.map(r=>[r.n,runs(r.m),qU(gm(r),r),prT(r.p),gv(r)]),xl:{head:['Fabric','Rolls','Metres','Pieces','Price','AED'],rows:g.rows.map(r=>[r.n,runs(r.m),r.pc?null:gm(r),r.pc?gm(r):null,r.p,gv(r)]),sums:[2,3]},v:gsum(g),c:'1C3AA9'}));
  if(k==='final'){const d=final(),T=fT(d),m=q=>d[q].filter(r=>r.v!=null||isAuto(r.s)).map(r=>[r.a,lv(r)]);return[{t:'What we have',head:['Line','AED'],rows:m('have'),v:T.h,c:'1C3AA9'},{t:'What we owe',head:['Line','AED'],rows:m('owe'),v:T.o,c:'B8143A'},{t:'Result',head:['Line','AED'],rows:[['What we have',T.h],['What we owe',T.o]],v:T.r,c:'171A26'}]}
  if(k==='decor'){const d=decor(),D=decT(),z=(a,m)=>a.filter(r=>r.y<=Y).sort((p,q)=>p.y-q.y).map(r=>[r.a||(m<0?'Taken off':'Paid'),String(r.y),m*r.v]);return[{t:sName('decor'),head:['What','Year','AED'],rows:[...z(d.rows,1),...z(d.offs||[],-1)],v:D.l,c:'1C3AA9'}]}
  if(k==='count')return['m','w'].map(g=>({t:g==='m'?'To measure':'To weigh',head:['No.','Fabric','Done'],wd:[.35,4,.5],tick:1,rows:list('count').rows.filter(r=>r.g===g).map((r,n)=>[String(n+1),r.a,r.x?'Yes':'']),v:'',c:'1C3AA9'}));
  if(k==='share'||/^h-/.test(k)){const y=k==='share'?Y:+k.slice(2),d=shareD(y);return[{t:'Profit and shares '+y,head:['Line','AED'],rows:profitOf(y)==null?[]:[['Profit',profitOf(y)],['Shared',vsum(d)]],v:shBal(y).l,tl:'Left',c:'1C3AA9'},{t:'Payments '+y,head:['Partner','Paid by','Cheque no.','Date','AED'],rows:d.rows.filter(r=>r.v!=null).map(r=>[shName(r),r.how||'',r.no||'',r.d||'',r.v]),v:vsum(d),c:'1C3AA9'}]}
  if(k==='history')return[{t:'Past years',head:['Year','Profit','Partner','Paid by','Cheque no.','Date','Share'],rows:allYears().flatMap(y=>{const m=shareD(y).rows.filter(r=>r.v!=null),p=profitOf(y);return m.length?m.map((r,n)=>[n?'':String(y),n?null:p,shName(r),r.how||'',r.no||'',r.d||'',r.v]):[[String(y),p,'','','','',null]]}),v:'',c:'1C3AA9'}];
  if(isPt(k)){const p=ptn(k),g=given(p.i);return[{t:p.a||'Partner',head:['What','Value'],rows:[['Share',p.v==null?'':f(p.v)+'%'],['Money in the shop',p.cap??null]],v:'',c:'1C3AA9'},{t:'Shares given',head:['Year','Paid by','Cheque no.','Date','AED'],rows:g.map(r=>[String(r.y),r.how||'',r.no||'',r.d||'',r.v]),v:vs(g),c:'1C3AA9'}]}
  if(k==='people')return[{t:'Partners',head:['Name','Share %','In the shop','Given'],rows:people().rows.map(p=>[p.a||'',p.v??null,p.cap??null,vs(given(p.i))]),v:'',c:'1C3AA9'}];
  if(k==='assets'){const o=page;page=k;const d=ldoc();page=o;const x=L(k,d,LISTS[k]);if(k==='people')x.v='';return[x]}
  if(k==='all')return[...shown().map(r=>r.i),...AFTER].flatMap(z=>z==='shop'?[...tables('fabric'),...tables('discounts')]:tables(z)).filter(x=>x.rows.length);
  if(k.startsWith('x-')){const d=boxes.get(k.slice(2));return[L(k,d,{f:[['a','Name']]})]}
  return[L(k,list(k),LISTS[k])];
}
let xk='';
function exportAsk(k){xk=k;
  let T=tables(k).filter(x=>x.rows.length),name=k==='all'?'Everything':k==='shop'?'Fabric list':sName(k);const d=$('dlg'),both=T,two=k==='count'&&T.length>1,B=k==='shop'?found():[],G=['shop','fabric','godams'].includes(k)&&live().length?godF():[];if(k==='count'&&T.length===1)name+=', '+T[0].t.toLowerCase();
  if(!T.length)return toast('There is nothing to download here yet.');
  d.innerHTML=`<h2>Download: <bdi>${esc(k==='shop'?sName(k):name)}</bdi></h2>${B.length?`<div class="tabs" id="look2"><button data-look2="list">List</button><button data-look2="boxes">Boxes, like the screen</button><button data-look2="rolls">Rolls and weight</button></div><div class="tabs" id="wrol" hidden><button data-wr="">Without rolls</button><button data-wr="1">With rolls</button></div>`:''}${G.length?`<div class="tabs two2t" id="wgod"><button data-wg="">Only ${k==='godams'?'godam':'shop'}</button><button data-wg="1">Shop and godam</button></div>`:''}${B.length||G.length||k==='prices'?'<p id="lk2"></p>':''}${two?`<div class="tabs three">${[['0','To measure'],['1','To weigh'],['','Both']].map(([n,t])=>`<button data-w="${n}">${t}</button>`).join('')}</div>`:''}<p>${setD().logo?'Your logo is on the file.':'You can add your logo on the Shop profile page.'}</p><p class="err" id="derr"></p><div class="acts"><button id="dno">Cancel</button><button class="sec" id="dx">Excel</button><button class="pri" id="dp">PDF</button></div>`;
  $('dno').onclick=()=>d.close();
  const pick=n=>{T=n===''?both:[both[n]];name='Checklist'+(n===''?'':', '+T[0].t.toLowerCase());d.querySelectorAll('[data-w]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.w===n))};
  if(two){d.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>pick(b.dataset.w));pick(cg==='m'?'0':'1')} // the list that is open comes first
  let asB=false,wr=false,wg=false,lv2='list';const wgUp=()=>d.querySelectorAll('[data-wg]').forEach(b=>b.setAttribute('aria-pressed',!!b.dataset.wg===wg)),GT=()=>' After the shop fabric come the godam fabrics, with one total for both.';const canR=B.length&&live().some(b=>withRolls(b)!==b),how=v=>{lv2=v;asB=v==='boxes';LS.set('sb.pdf',v);const W=wr&&canR&&v!=='rolls';const U=wg&&v!=='rolls';T=v==='rolls'?tables('rolls'):U?tables(W?'shopGR':'shopG'):W?tables('shopR'):both;name=(asB?'Boxes':v==='rolls'?'Rolls and weight':U?'Fabric':'Fabric list')+(U?' shop and godam':'')+(W?' with rolls':'');if($('wgod'))$('wgod').hidden=v==='rolls';wgUp();$('wrol').hidden=!canR||v==='rolls';d.querySelectorAll('[data-wr]').forEach(b=>b.setAttribute('aria-pressed',!!b.dataset.wr===wr));d.querySelectorAll('[data-look2]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.look2===v));$('dx').hidden=asB;
    $('lk2').textContent=(asB?(B.length<live().length?'Only the '+B.length+(B.length===1?' box':' boxes')+' you see now.':B.length===1?'Your box.':'All '+B.length+' boxes.')+' Every measurement is written.'+(hid?' What you hide with the eye is not printed: '+['','the main amount','the amount of the boxes','every amount'][hid]+'.':''):v==='rolls'?'How many rolls and patti, their kg, and the amounts with and without them.':'All boxes, one line for each.')+(U?GT():'')+(W?' The empty rolls and patti are counted as fabric, so this is not your real stock. The file says it too.':'')};
  const run=(b,mk,ext)=>async()=>{const o=b.textContent;b.textContent='Making it…';b.disabled=true;$('derr').textContent='';
    try{await give(`Sange bezan ${isP(k)?'':Y+' '}${name}.${ext}`.replace(/[\\/:*?"<>|]/g,' '),await mk(T));d.close()}
    catch(e){$('derr').textContent=e.code==='declined'?'Not saved.':e.message==='net'?'Could not load the file maker. Check your internet and try again.':'The file could not be saved here. Open the page in a browser and try again.'}
    b.textContent=o;b.disabled=false};
  $('dx').onclick=run($('dx'),excel,'xlsx');$('dp').onclick=run($('dp'),T=>asB?boxPdf(wr&&canR?B.map(withRolls):B,wr&&canR,wg?G:[]):k==='prices'?pricePdf(priceR().rows):pdf(T),'pdf');
  if(k==='prices')$('lk2').textContent=both[0].rows.length+(both[0].rows.length===1?' fabric':' fabrics')+', only the name and the price. The PDF has 3 columns and uses as few pages as it can.';
  const one=()=>{if(B.length)return how(lv2);T=wg?tables('shopG'):both;name=wg?'Fabric shop and godam':k==='shop'?'Fabric list':sName(k);wgUp();$('lk2').textContent=wg?GT().trim():''};
  if(G.length){d.querySelectorAll('[data-wg]').forEach(b=>b.onclick=()=>{wg=!!b.dataset.wg;one()});if(!B.length)one()}
  if(B.length){d.querySelectorAll('[data-look2]').forEach(b=>b.onclick=()=>how(b.dataset.look2));d.querySelectorAll('[data-wr]').forEach(b=>b.onclick=()=>{wr=!!b.dataset.wr;how(lv2)});const v=LS.get('sb.pdf','list');how(v==='rolls'&&!tables('rolls').length?'list':v);d.querySelector('[data-look2=rolls]').hidden=!tables('rolls').length}
  d.showModal();
}
async function give(filename,data){
    const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),9e3);
}
// the headings on paper: capital letters, and the money column says what it is
const capH=t=>t==='AED'?'AMOUNT (AED)':t.toUpperCase();
async function excel(T){
  const E=await lib('exceljs.js','ExcelJS'),wb=new E.Workbook(),s=setD(),img=s.logo?wb.addImage({base64:s.logo,extension:'png'}):null,names=new Set();
  for(const x0 of T){const x=x0.xl?{...x0,...x0.xl}:x0;
    let nm=x.t.replace(/[\\/*?:[\]]/g,' ').slice(0,28).trim()||'Page',q=nm,i=2;while(names.has(q.toLowerCase()))q=nm+' '+i++;names.add(q.toLowerCase());
    const w=wb.addWorksheet(q),n=x.head.length;if(img!=null){const im=new Image();im.src=s.logo;await im.decode();const k=60/im.height;w.addImage(img,{tl:{col:0,row:0},ext:{width:im.width*k,height:60}});w.getRow(1).height=50}
    w.addRow([]);w.addRow([(s.name?s.name+', ':'')+x.t+(isP(xk)?'':' '+Y)]).font={bold:true,size:14};
    const h=w.addRow(x.head.map(capH));h.eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+x.c}}});
    const from=w.rowCount+1;x.rows.forEach(r=>{const z=w.addRow([...r]);if(r.sec){z.font={bold:true};for(let c=1;c<=n;c++)z.getCell(c).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE8EDFC'}}}});const to=w.rowCount,col=w.getColumn(n).letter;
    if(x.v!==''){const tot=w.addRow([x.tl||'Total']);for(const i of x.sums||[]){const l=w.getColumn(i+1).letter;tot.getCell(i+1).value={formula:`SUM(${l}${from}:${l}${to})`,result:r2(sum(x.rows.map(r=>r[i]||0)))}}tot.getCell(n).value=(x.t==='Result'||x.tl)&&!x.sum?{formula:`${col}${from}-${col}${to}`,result:x.v}:{formula:`SUM(${col}${from}:${col}${to})`,result:x.v};tot.font={bold:true}}
    x.head.forEach((t,c)=>{const C=w.getColumn(c+1);C.width=t==='No.'?8:t==='Rolls'?46:c&&t!=='Fabric'?16:34;if(c&&/AED|Metres|Price|balance|Profit|With|^Share$/.test(t))C.numFmt='#,##0.00'});
    for(let r=from-1;r<=(x.v===''?to:to+1);r++)for(let c=1;c<=n;c++)w.getCell(r,c).border={top:{style:'thin'},bottom:{style:'thin'},left:{style:'thin'},right:{style:'thin'}};
  }
  return new Blob([await wb.xlsx.writeBuffer()]);
}
// pages are drawn as pictures, so Persian names come out right
async function pdf(T){
  const J=await lib('jspdf.js','jspdf'),s=setD(),W=1240,H=1754,M=80,BOT=H-M-28,im=s.logo?new Image():null;if(im){im.src=s.logo;await im.decode()}
  await Promise.all(['400','700'].map(w=>document.fonts.load(w+' 20px Vaz','A1آ').catch(()=>{})));const pages=[];let c,x,y,odd=0;const font=(z,b)=>x.font=`${b?700:400} ${z}px Vaz, system-ui, sans-serif`,rtl=t=>/^[\s\d]*[\u0590-\u08ff]/.test(t),INK='#171a26',SOFT='#5b6072';
  const say=(t,X,Y,a='left')=>{x.direction=rtl(t)?'rtl':'ltr';x.textAlign=a;x.fillText(t,X,Y)},num2=v=>v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const fit=(t,w)=>{t=String(t);if(x.measureText(t).width<=w)return t;while(t&&x.measureText(t+'…').width>w)t=t.slice(0,-1);return t+'…'};
  const start=()=>{
    c=document.createElement('canvas');c.width=W;c.height=H;x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);x.textBaseline='middle';let L=M;
    if(im){const k=Math.min(76/im.height,220/im.width);x.drawImage(im,M,M-28,im.width*k,im.height*k);L+=im.width*k+20}
    x.fillStyle=INK;font(33,1);say(fit(s.name||'Sange bezan',W-M-260-L),L,M+10);x.fillStyle=SOFT;font(20);if(!isP(xk)){font(24,1);say('Year '+Y,W-M,M-4,'right');font(19)}say('Printed '+dayT(today()),W-M,isP(xk)?M+10:M+28,'right');
    x.fillStyle='#1c3aa9';x.fillRect(M,M+58,W-2*M,4);y=M+100;pages.push(c)};
  start();
  for(const q of T){
    const n=q.head.length,wd=q.wd||q.head.map((h,i)=>h==='Rolls'?3:i?1.4:2.6),u=(W-2*M)/sum(wd),X=[M];wd.forEach((v,i)=>X.push(X[i]+v*u));
    const line=(r,o={})=>{
      const h=o.head?48:42;if(y+h>BOT){start();if(!o.head)line(q.head,{head:1})}
      const bg=o.head?'#'+q.c:o.sec||o.tot?'#e8edfc':odd++%2?'#f6f8fd':'#fff';if(o.head||o.sec)odd=0;x.fillStyle=bg;x.fillRect(M,y,W-2*M,h);
      r.forEach((v,i)=>{
        if(q.tick&&!o.head&&i===n-1){const z=26,a=(X[i]+X[i+1]-z)/2,b=y+(h-z)/2;x.lineWidth=2;x.strokeStyle=INK;x.strokeRect(a,b,z,z);if(v){x.lineWidth=4;x.beginPath();x.moveTo(a+5,b+14);x.lineTo(a+11,b+20);x.lineTo(a+22,b+6);x.stroke()}return}
        if(v==null||v==='')return;const left=!i||q.tick&&i===1||i===1&&(q.head[1]==='Rolls'||q.head[1]==='Note'),a=wd[i]*u-24,b=o.head||o.b,Z=o.head?18:21;let t=typeof v==='number'?q.int===i?f(v):num2(v):String(v);
        font(Z,b);if(o.head){t=capH(t);if(v==='AED'&&x.measureText(t).width>a)t='AED'}const m=x.measureText(t).width;if(m>a)font(Math.max(typeof v==='number'?8:14,Math.floor(Z*a/m)),b); // a long number gets smaller, never cut
        x.fillStyle=o.head?'#fff':INK;say(typeof v==='number'?t:fit(t,a),left?X[i]+12:X[i+1]-12,y+h/2+1,left?'left':'right');
      });
      x.fillStyle=o.tot?'#1c3aa9':'#d5daea';if(!o.head)x.fillRect(M,o.tot?y:y+h-1,W-2*M,o.tot?3:1);y+=h};
    if(y+200>BOT)start();x.fillStyle=INK;font(26,1);say(q.t,M,y+16);y+=46;line(q.head,{head:1});q.rows.forEach(r=>{if(r.sec&&y+126>BOT){start();line(q.head,{head:1})}line(r,r.sec?{b:1,sec:1}:{})});
    if(q.v!=='')line([q.tl||'Total',...Array(n-2).fill(null).map((z,i)=>q.sums?.includes(i+1)?r2(sum(q.rows.map(r=>r[i+1]||0))):null),q.v],{b:1,tot:1});y+=46;
  }
  pages.forEach((p,i)=>{x=p.getContext('2d');x.fillStyle=SOFT;font(18);say(`Page ${i+1} of ${pages.length}`,W-M,H-M+14,'right');say(fit(s.name||'Sange bezan',600),M,H-M+14)});
  const d=new J.jsPDF({unit:'px',format:[W,H],compress:true});pages.forEach((p,i)=>{if(i)d.addPage([W,H]);d.addImage(p.toDataURL('image/jpeg',.88),'JPEG',0,0,W,H)});return d.output('blob');
}
// ---- the boxes on paper, as they look on the screen, but with every measurement
async function boxPdf(B,wr=false,GD=[]){
  const gB=g=>g.rows.map(r=>({id:r.i,n:r.n,p:r.p,m:r.m,pc:r.pc,w:[],a:[],d:[]})),both=r2(sum(B.map(b=>calc(b).total))+sum(GD.map(gsum)));
  const J=await lib('jspdf.js','jspdf'),s=setD(),W=1240,H=1754,M=48,G=14,C=4,cw=(W-2*M-(C-1)*G)/C,P=16,LH=27,NH=30,FOOT=40,Z=1.5,im=s.logo?new Image():null;if(im){im.src=s.logo;await im.decode()}
  await Promise.all(['400','700','800'].map(w=>document.fonts.load(w+' 20px Vaz','A1آ').catch(()=>{})));
  const c=document.createElement('canvas'),x=c.getContext('2d');c.width=W*Z;c.height=H*Z;const font=(z,b=400)=>x.font=`${b} ${z}px Vaz, system-ui, sans-serif`,rtl=t=>/^[^A-Za-z\u0590-\u08ff]*[\u0590-\u08ff]/.test(t);
  const wrap=(words,w,sep=' ')=>{const o=[];let l='';for(let t of words){if(l&&x.measureText(l+sep+t+(sep===' '?'':sep.trimEnd())).width>w){o.push(l+(sep===' '?'':sep.trimEnd()));l=''}while(!l&&t.length>1&&x.measureText(t).width>w){let n=t.length-1;while(n>1&&x.measureText(t.slice(0,n)).width>w)n--;o.push(t.slice(0,n));t=t.slice(n)}l=l?l+sep+t:t}if(l)o.push(l);return o};
  // what is on one card, at one width
  const make=(b,span)=>{
    const w=span*cw+(span-1)*G-2*P,k=calc(b),gone=sold(b.m),q=b.m.length||b.w.length,pr=priceT(b);font(20,700);const pw=x.measureText(pr).width+18;font(21,700);const nm=wrap((b.n||'No name').split(/\s+/).filter(Boolean),w-pw-10);
    font(19);const L=[],put=(t,red)=>L.push(...t.map(t=>({t,red})));
    put(wrap(plus(b.m).map(v=>f(v)),w,' + '));if(gone.length)put(wrap(gone.map((v,i)=>(i?'':'− ')+f(v)+(i===gone.length-1?' sold':'')),w,' − '));
    if(b.w.length)put(wrap(b.w.map((v,i)=>f(net(v))+(i===b.w.length-1?' kg':'')),w,' + '));if(b.a.length&&(q||b.a.length>1))put(wrap(b.a.map((v,i)=>(i?'':'AED ')+bo(v)),w,' + '));
    const off=[...b.d.map(v=>qU(v,b)),...(b.dk||[]).map(v=>f(v)+' kg'),...(b.da||[]).map(v=>'AED '+bo(v))];if(off.length)put(wrap(off.map((v,i)=>(i?'':'− ')+v),w,' − '),1);
    return{b,span,w,pr,pw,nm,L,tot:bo(k.total),met:q?qU(k.met,b):'',h:Math.max(150,2*P+nm.length*NH+4+L.length*LH+8+36)};
  };
  // rows of four; a box with very many numbers gets a wider card, and the last card of a row fills what is left
  const rows=[];let row=[],used1=0;const shut=()=>{if(!row.length)return;if(used1<C&&rows.next){const l=row.pop();row.push(make(l.b,l.span+C-used1))}rows.push(row);row=[];used1=0};
  const pack=B=>{for(const b of B){let k=make(b,1);if(k.L.length>9)k=make(b,2);if(k.L.length>14)k=make(b,4);if(used1+k.span>C){rows.next=true;shut()}row.push(k);used1+=k.span}rows.next=false;shut();};
  if(GD.length)rows.push({head:sName('shop'),v:sum(B.map(b=>calc(b).total))});pack(B);for(const g of GD){rows.push({head:godN(g),v:gsum(g)});pack(gB(g))}
  // pages
  const RT='With rolls: the empty rolls and patti are counted as fabric. This is not the real stock.',top0=(im?150:120)+(wr?hid&1?0:32:0),pages=[[]];let y=M+top0;const room1=()=>H-M-FOOT-y,turn=()=>{pages.push([]);y=M+46};
  for(const r of rows){
    if(r.head){if(room1()<230)turn();pages.at(-1).push({head:r,y});y+=46;continue}
    let h=Math.max(...r.map(k=>k.h));const full=H-2*M-FOOT-46;
    if(h>full){ // longer than a page: it goes on over the next pages
      let k=r[0],rest=k.L,first=true;while(rest.length){if(room1()<400)turn();const fits=Math.floor((room1()-2*P-k.nm.length*NH-60)/LH),L=rest.slice(0,fits);rest=rest.slice(fits);const part={...k,L,more:rest.length>0,cont:!first,h:2*P+k.nm.length*NH+4+L.length*LH+44};pages.at(-1).push({k:part,x:M,y,h:part.h});y+=part.h+G;first=false;if(rest.length)turn()}
      continue}
    if(h>room1())turn();let X=M;for(const k of r){pages.at(-1).push({k,x:X,y,h});X+=k.span*(cw+G)}y+=h+G;
  }
  const card1=({k,x:X,y:Y0,h})=>{const w=k.w+2*P;x.lineWidth=1.5;x.strokeStyle='#b9bfd0';x.fillStyle='#fff';x.beginPath();x.roundRect(X,Y0,w,h,14);x.fill();x.stroke();x.textBaseline='middle';
    let y=Y0+P;font(20,700);x.fillStyle='#e8edfc';x.beginPath();x.roundRect(X+w-P-k.pw,y-1,k.pw,30,7);x.fill();x.fillStyle='#1c3aa9';x.direction='ltr';x.textAlign='center';x.fillText(k.pr,X+w-P-k.pw/2,y+15);
    font(21,700);x.fillStyle='#171a26';const R1=rtl(k.b.n||'');x.direction=R1?'rtl':'ltr';x.textAlign=R1?'right':'left';for(const t of k.nm){x.fillText(t,R1?X+w-P-k.pw-10:X+P,y+15);y+=NH}
    x.direction='ltr';x.textAlign='left';y+=4;font(19);for(const l of k.L){x.fillStyle=l.red?'#b8143a':'#3f4456';x.fillText(l.t,X+P,y+LH/2);y+=LH}
    const by=Y0+h-P-15;if(k.more){font(18,700);x.fillStyle='#3f4456';x.fillText('Goes on on the next page',X+P,by);return}
    font(27,800);const tw=x.measureText(k.tot).width;if(k.b.ca){x.fillStyle='#c9f558';x.fillRect(X+P-5,by-17,tw+10,34)}x.fillStyle='#171a26';x.fillText(k.tot,X+P,by);
    if(k.met){font(20);const mw=x.measureText(k.met).width;if(k.b.cm){x.fillStyle='#a9dcff';x.fillRect(X+w-P-mw-5,by-14,mw+10,28)}x.fillStyle='#3f4456';x.textAlign='right';x.fillText(k.met,X+w-P,by);x.textAlign='left'}};
  const D=new J.jsPDF({unit:'mm',format:'a4',compress:true}),nm=s.name||'Sange bezan',R0=rtl(nm);
  for(const[i,pg]of pages.entries()){
    x.setTransform(Z,0,0,Z,0,0);x.fillStyle='#fff';x.fillRect(0,0,W,H);x.textBaseline='middle';x.fillStyle='#171a26';
    if(!i){if(im){const k=Math.min(110/im.height,300/im.width);x.drawImage(im,W-M-im.width*k,M-6,im.width*k,im.height*k)}
      font(32,700);x.direction=R0?'rtl':'ltr';x.textAlign='left';if(R0)x.textAlign='right';x.fillText(nm,R0?M+x.measureText(nm).width:M,M+16);x.direction='ltr';x.textAlign='left';font(22);x.fillText('Year '+Y+', '+sName('shop')+(GD.length?' and godam':'')+', '+B.length+(B.length===1?' box':' boxes')+(GD.length?' and '+sum(GD.map(g=>g.rows.length))+' in godam':''),M,M+54);if(!(hid&1)){font(26,800);x.fillText('AED '+f(both),M,M+90)}if(wr){font(22,700);x.fillStyle='#b8143a';x.fillText(RT,M,M+(hid&1?90:124));x.fillStyle='#171a26'}}
    else{font(20);x.direction='ltr';x.textAlign='left';const t='Year '+Y+', '+sName('shop');x.fillText(t,M,M+14);if(wr){const w=x.measureText(t+'  ').width;font(20,700);x.fillStyle='#b8143a';x.fillText(RT,M+w,M+14);x.fillStyle='#171a26'}}
    for(const o of pg)if(o.head){font(25,700);x.fillStyle='#1c3aa9';const t=o.head.head,A=rtl(t);x.direction=A?'rtl':'ltr';x.textAlign='left';const w=x.measureText(t).width;x.fillText(t,M,o.y+20);x.direction='ltr';if(!(hid&1)){font(22);x.fillStyle='#3f4456';x.fillText('AED '+f(o.head.v),M+w+16,o.y+21)}}else card1(o);
    font(18);x.fillStyle='#5b6072';x.direction='ltr';x.textAlign='center';x.fillText('Page '+(i+1)+' of '+pages.length,W/2,H-M+6);
    if(i)D.addPage('a4');D.addImage(c.toDataURL('image/jpeg',.88),'JPEG',0,0,210,297);if(i%4===3)await new Promise(r=>setTimeout(r));
  }
  c.width=c.height=0;return D.output('blob');
}
// ---- photos and statements: kept on this device, and in your own private folder online
const DBN='sb.files.'+SB.uid;
const FDB=new Promise((ok,no)=>{try{const q=indexedDB.open(DBN,1);q.onupgradeneeded=()=>q.result.createObjectStore('f');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}catch(e){no(e)}});FDB.catch(()=>{});
const idb=async(m,fn)=>{const D=await FDB;return new Promise((ok,no)=>{const t=D.transaction('f',m),q=fn(t.objectStore('f'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})};
const b64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.slice(r.result.indexOf(',')+1));r.onerror=()=>no(r.error);r.readAsDataURL(b)});
const FT=['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','application/pdf','text/csv','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const bucket=()=>SB.c.storage.from('files'),fpath=i=>SB.uid+'/'+i;
const waiting=i=>LS.get('sb.fp.'+i,0);
const fileIds=()=>{const s=new Set(),go1=x=>{if(Array.isArray(x))x.forEach(go1);else if(x&&typeof x==='object'){if(Array.isArray(x.files))for(const z of x.files)s.add(z.i);for(const k in x)if(typeof x[k]==='object')go1(x[k])}};for(const b of boxes.values())go1(b);return s};
async function syncFiles(){
  for(const i of pending()){
    const b=await idb('readonly',s=>s.get(i)).catch(()=>null);if(!b){LS.del('sb.fp.'+i);continue}
    const ty=FT.includes(b.type)?b.type:'application/octet-stream',{error}=await bucket().upload(fpath(i),b,{contentType:ty,upsert:false});
    if(/row-level security/i.test(error?.message||'')){LS.del('sb.fp.'+i);LS.set('sb.fn.'+i,1);toast('Your online space for photos and files is full. This file stays on this device.');continue}
    if(error&&!/exists|duplicate/i.test(error.message+' '+(error.error||''))){if(['413','415','400'].includes(String(error.statusCode||error.status))){LS.del('sb.fp.'+i);LS.set('sb.fn.'+i,1);toast('One file could not go online. It stays on this device.');continue}throw error}
    LS.del('sb.fp.'+i);if(LS.keys('sb.fp.').length===0&&!cur)render();
  }
  const gone=LS.keys('sb.fx.').filter(i=>Date.now()-LS.get('sb.fx.'+i,0)>7776e6);if(!gone.length)return; // a removed photo stays 90 days, so an earlier version still has it
  const inUse=fileIds(),rm=gone.filter(i=>!inUse.has(i));
  if(rm.length){const{error}=await bucket().remove(rm.map(fpath));if(error)throw error;for(const i of rm)await idb('readwrite',s=>s.delete(i)).catch(()=>{})}
  for(const i of gone)LS.del('sb.fx.'+i);
}
async function getFile(z){
  let b=await idb('readonly',s=>s.get(z.i)).catch(()=>null);if(b)return b;
  const{data,error}=await bucket().download(fpath(z.i));if(error)throw error;b=new Blob([data],{type:z.ty});idb('readwrite',s=>s.put(b,z.i)).catch(()=>{});return b;
}
async function putFile(o,file){
  if(!file)return;file=await shrink(file);if(file.size>8e6)return toast('This file is bigger than 8 MB. Choose a smaller one.');if(!file.size)return toast('This file is empty.');
  const pg0=page,{d,obj}=ownerOf(o),id=d.id,oi=obj===d?null:obj.i,z={i:rid(),n:file.name,ty:file.type,sz:file.size};toast('Saving '+file.name+'…');
  try{await idb('readwrite',s=>s.put(file,z.i));if(!LS.set('sb.fp.'+z.i,1))throw 0}catch{return toast('This browser could not keep the file. Nothing was saved.')}
  const D=boxes.get(id)||d,O=oi?D.rows.find(r=>r.i===oi):D;if(!O)return;(O.files=O.files||[]).push(z);save(D);if(page===pg0)render();toast('File saved');
}
async function openFile(z,btn){
  btn.disabled=true;
  try{const bl=await getFile(z);
    if(/^image\/(jpe?g|png|webp|gif)$/.test(z.ty)){const d=$('dlg');d.innerHTML='<img class="pv" alt="Uploaded picture"><div class="acts"><button id="dno">Close</button></div>';const u=URL.createObjectURL(bl);d.querySelector('img').src=u;$('dno').onclick=()=>d.close();d.addEventListener('close',()=>URL.revokeObjectURL(u),{once:true});d.showModal()}
    else await give(z.n,bl);
  }catch{toast(navigator.onLine===false?'No internet. This file opens when you are online.':'This file is not online yet. Open the app on the device where you added it.')}
  btn.disabled=false;
}
// ---- what is typed in a form but not added yet also survives closing the page
const DRAFT='#pg [data-keep]:not(.pin):not([type=password])',dkey=()=>'sb.dr.'+pre()+(isP(page)?'':Y+'-')+page+(page==='godams'?'-'+(gcur()?.id||''):'')+(page==='count'?'-'+cg:'');
function draftOut(){
  if(ed2||locked()||TOP.includes(page)||page==='shop')return;const v={};for(const e of document.querySelectorAll(DRAFT))if(e.value.trim())v[e.id]=e.value;
  Object.keys(v).length?LS.set(dkey(),v):LS.del(dkey());
}
function draftIn(){
  if(ed2||locked()||TOP.includes(page)||page==='shop')return;const v=LS.get(dkey(),null);if(!v)return;
  if(page==='godams'){const n=Math.max(-1,...Object.keys(v).map(k=>+(/^g_r(\d+)$/.exec(k)?.[1]??-1)));if(n>=gn){slots(n);render()}}
  for(const i in v)if($(i)&&!$(i).value)$(i).value=v[i];if(page==='godams')gsumUp();
}
$('pg').addEventListener('input',draftOut);
$('app').addEventListener('submit',()=>{draftOut();setTimeout(draftOut)});

// ---- backup file: everything with the photos, closed with the password of the account
const bkAt=()=>boxes.get('bkp')?.at||0,OLD=7*864e5,hasData=()=>[...boxes.values()].some(b=>!b.del&&!KEEP.includes(b.id));
const daysAgo=t=>{const n=Math.floor((Date.now()-t)/864e5);return n<1?'today':n===1?'yesterday':n+' days ago'};
const bkH=()=>hasData()&&online&&Date.now()-bkAt()>OLD?`<button class="go big" data-a="bk">${ico('M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4 19h16')}<span>Save a backup file<small>${bkAt()?'The last one was '+daysAgo(bkAt())+'. Save one every week.':'You have no backup file yet. Save one every week.'}</small></span><i aria-hidden="true">›</i></button>`:'';
const bkey=async(pw,salt)=>crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:6e5},await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const MAGIC='SANGEBEZAN1\n'; // then 16 bytes salt, 12 bytes iv, and the closed data
function backupAsk(){
  const d=$('dlg');d.innerHTML=`<form id="bkf"><h2>Save a backup</h2><p>The file opens only with the password of your account that you have today. Keep it on a USB stick or another computer.</p><label>Your password<input id="bkw" type="password" autocomplete="current-password" required></label><label id="bk2" hidden>The same password again<input id="bkw2" type="password" autocomplete="off"></label><p class="err" id="bke" role="alert"></p><div class="acts"><button type="button" id="dno">Cancel</button><button class="pri">Save the file</button></div></form>`;
  $('dno').onclick=()=>d.close();if(!d.open)d.showModal();
  $('bkf').onsubmit=async e=>{e.preventDefault();const b=e.submitter||d.querySelector('.pri'),pw=$('bkw').value;b.disabled=true;$('bke').textContent='';
    const no=t=>{$('bke').textContent=t;b.disabled=false};
    if(!$('bk2').hidden){if(pw.length<6||pw!==$('bkw2').value)return no('The two passwords are not the same.')}
    else{const bad=await passCheck(pw);if(bad===NONET){$('bk2').hidden=false;$('bkw2').focus();return no('No internet, so the password cannot be checked. Type it again. The file opens only with exactly this password.')}if(bad)return no(bad)}
    b.textContent='Making it…';try{const miss=await backup(pw);d.close();if(page==='home')render();toast(miss?miss+(miss===1?' photo or file is':' photos or files are')+' not in the backup. Try again with internet.':'Backup saved in your downloads')}catch{if($('bke'))$('bke').textContent='The backup could not be saved. Try again.';b.disabled=false;b.textContent='Save the file'}};
}
async function backup(pw){
  const o=Object.fromEntries(boxes),F={};let miss=0;for(const k of KEEP)delete o[k];
  for(const b of Object.values(o)){const go1=async x=>{if(Array.isArray(x)){for(const y of x)await go1(y)}else if(x&&typeof x==='object'){for(const z of Array.isArray(x.files)?x.files:[])try{const l=await getFile(z);F[z.i]={ty:l.type,d:await b64(l)}}catch{miss++}for(const k in x)if(k!=='files'&&typeof x[k]==='object')await go1(x[k])}};await go1(b)}
  if(Object.keys(F).length)o._files=F;
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await bkey(pw,salt),new TextEncoder().encode(JSON.stringify(o)));
  await give('Sange bezan backup '+new Date().toLocaleDateString('en-CA')+'.sangebezan',new Blob([MAGIC,salt,iv,data],{type:'application/octet-stream'}));
  if(!miss)save({...boxes.get('bkp'),id:'bkp',k:'bkp',t:boxes.get('bkp')?.t||0,at:Date.now()});return miss;
}
// a new closed file, or one of the open .json files from before. Gives nothing when the person cancels.
async function readBackup(file){
  const buf=new Uint8Array(await file.arrayBuffer());if(new TextDecoder().decode(buf.slice(0,MAGIC.length))!==MAGIC)return JSON.parse(new TextDecoder().decode(buf));
  const a=MAGIC.length,d=$('dlg');
  return new Promise(ok=>{let out=null;
    d.innerHTML='<form id="bkf"><h2>Open a backup</h2><label>The password you had when you saved it<input id="bkw" type="password" autocomplete="current-password" required></label><p class="err" id="bke" role="alert"></p><div class="acts"><button type="button" id="dno">Cancel</button><button class="pri">Open</button></div></form>';
    d.addEventListener('close',()=>ok(out),{once:true});$('dno').onclick=()=>d.close();d.showModal();
    $('bkf').onsubmit=async e=>{e.preventDefault();try{out=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(a+16,a+28)},await bkey($('bkw').value,buf.slice(a,a+16)),buf.slice(a+28))));d.close()}catch{$('bke').textContent='This password does not open the file.'}}});
}
// put a set of pages in place of the ones that are there now. The ones there now stay as an earlier version online.
const quietly=fn=>{track.off=true;try{fn()}finally{track.off=false}}; // a whole year or a restore is not a hundred small changes
const putAll=L=>quietly(()=>putAll1(L));
function putAll1(L){
  const ids=new Set(L.map(d=>d.id));for(const b of[...boxes.values()])if(!ids.has(b.id)&&!b.del&&!KEEP.includes(b.id)){b.del=true;save(b)}
  for(const d of L){if(KEEP.includes(d.id))continue;const x=copy(d),n=boxes.get(d.id);delete x.nb;x.t=n?.t||0;const p=copy(x),q=copy(n||{});delete p.t;delete q.t;if(!n||!eq(p,q))save(x)}
  pickYear();
}
const nowAll=()=>copy([...boxes.values()].filter(b=>!KEEP.includes(b.id)));
function openBackup(o,F){
  for(const k of KEEP)delete o[k];const n=Object.keys(o).length,has=hasData();
  ask('Open this backup?','',(has?'It replaces the numbers in your account, on all your devices, with the ':'It puts the ')+n+' saved items of the file'+(has?'.':' in your account.'),()=>{
    const old=nowAll();putAll(Object.values(o));go('home');render();
    (async()=>{for(const k in F){const t=atob(F[k].d),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);await idb('readwrite',s=>s.put(new Blob([u],{type:F[k].ty}),k));LS.set('sb.fp.'+k,1)}sync()})().catch(()=>toast('The numbers are back, but the photos could not be saved in this browser.'));
    toast('Backup opened',()=>{putAll(old);go('home');render()});
  },'Open');
}

// ---- a daily copy on this device by itself: the last 14 days, and every photo once
const DDN='sb.days.'+SB.uid;
const DDB=new Promise((ok,no)=>{try{const q=indexedDB.open(DDN,1);q.onupgradeneeded=()=>{q.result.createObjectStore('d');q.result.createObjectStore('u')};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}catch(e){no(e)}});DDB.catch(()=>{});
const ddb=async(m,fn,st='d')=>{const D=await DDB;return new Promise((ok,no)=>{const t=D.transaction(st,m),q=fn(t.objectStore(st));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})};
const dayOf=(t=Date.now())=>new Date(t).toLocaleDateString('en-CA');
let dayAt=0,photos=false;
async function daily(){
  if(LS.off)return;
  if(hasData()&&Date.now()-dayAt>36e5){dayAt=Date.now();try{await ddb('readwrite',s=>s.put({at:Date.now(),d:JSON.stringify(nowAll())},dayOf()));const k=(await ddb('readonly',s=>s.getAllKeys())).sort();for(const x of k.slice(0,-14))await ddb('readwrite',s=>s.delete(x))}catch{dayAt=0}}
  const c=navigator.connection;if(photos||c?.saveData||c?.type==='cellular')return;photos=true; // photos come over Wi-Fi only
  try{const have=new Set(await idb('readonly',s=>s.getAllKeys())),want=new Map(),go1=x=>{if(Array.isArray(x))x.forEach(go1);else if(x&&typeof x==='object'){if(Array.isArray(x.files))for(const z of x.files)want.set(z.i,z);for(const k in x)if(typeof x[k]==='object')go1(x[k])}};
    for(const b of boxes.values())if(!b.del)go1(b);for(const[i,z]of want)if(!have.has(i)&&!LS.off)await getFile(z)}catch{}
  setTimeout(()=>photos=false,6e5);
}

// ---- get back lost data
const NOTB=[...KEEP,'weights'],when=t=>new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
let vers=null;
const lineN=(r,d)=>r.a||r.n||(r.d?mon(r.d):'')||(STEP[r.i]?.[0])||'Line',lineV=r=>r.v!=null?lo(r.v):r.m?qU(sum(r.m),r):'';
// in words: what this earlier version has, and the page now does not
function diffs(o,n){
  const out=[];n=n&&!n.del?n:null;if(!n)return['The page is deleted now'];
  for(const k of new Set([...Object.keys(o),...Object.keys(n)])){if(['id','t','tab','nb','c','k','l','y','f','rev','ck'].includes(k))continue;const a=o[k],b=n[k];if(eq(a,b))continue;
    if(lines(a||[])&&lines(b||[])&&((a||[]).length||(b||[]).length)){const B=new Map((b||[]).map(r=>[r.i,r])),A=new Set((a||[]).map(r=>r.i));
      for(const r of a||[]){const z=B.get(r.i);if(!z)out.push(`${lineN(r)} ${lineV(r)}: not there now`);else if(!eq(r,z))out.push(`${lineN(r)}: ${lineV(r)||'other details'}${lineV(r)!==lineV(z)?', now '+(lineV(z)||'empty'):', other details'}`)}
      const more=(b||[]).filter(r=>!A.has(r.i));for(const r of more)out.push(`${lineN(r)} ${lineV(r)}: was not there yet`)}
    else out.push(`${VN[k]||(k==='profit'?'Profit':k==='name'?'Shop name':'Details')}: ${vText(k,a)}, now ${vText(k,b)}`)}
  return out;
}
const diffH=a=>a.length?`<ul>${a.slice(0,8).map(t=>`<li><bdi>${esc(t)}</bdi></li>`).join('')}${a.length>8?`<li>and ${a.length-8} more</li>`:''}</ul>`:'<ul><li>The same as now</li></ul>';
const goneL=()=>{ // things deleted together, like a year with its pages, are one line
  const D=[...boxes.values()].filter(b=>b.del&&!NOTB.includes(b.id)&&(b.k||used(b))).sort((a,b)=>b.t-a.t),G=[];
  for(const d of D){const g=G.at(-1);if(g&&g.t-d.t<3000)g.a.push(d);else G.push({t:d.t,a:[d]})}return G.slice(0,60)};
function backH(){
  const G=goneL();
  return`<header class="top"><div class="sum"><h1>Get back lost data</h1></div></header><div class="scroll"><div class="mid">
  <p class="note">Everything you save is also kept as it was before. Bringing something back never destroys what is there now: it becomes an earlier version too.</p>
  <h2 class="pt">1. Deleted things</h2>${G.length?G.map(g=>{const ys=[...new Set(g.a.map(d=>d.y||d.sy).filter(Boolean))];return`<div class="bkl"><span><bdi>${esc(g.a.length===1?docName(g.a[0].id,g.a[0]):(ys.length===1?'Year '+ys[0]+', ':'')+g.a.length+' pages and boxes')}</bdi><small>Deleted ${when(g.t)}</small></span><button class="sec" data-a="bone" data-t="${g.t}">Bring back</button></div>`}).join(''):'<p class="note">Nothing is deleted.</p>'}
  <h2 class="pt">2. One page as it was before</h2><p class="note">For a line that is gone or a number that was changed.</p><div id="bvers">${vers?versH():'<button class="sec" data-a="bver">Show what was changed</button>'}</div>
  <h2 class="pt">3. The whole app as it was on an earlier day</h2><p class="note">For a big mistake only. Everything goes back to that moment, on all your devices.</p>
  <div class="form"><label>Day<input id="bd" type="date" max="${dayOf()}" value="${dayOf(Date.now()-864e5)}"></label><label>Time<input id="bt" type="time" value="23:59"></label><button class="sec" data-a="bday">Look at that moment</button></div><p class="err" id="bderr" role="alert"></p>
  <button class="lnk" data-a="bloc">Use the daily copies on this device</button><p class="note">They also work without internet.</p></div></div>`;
}
const versH=()=>vers.length?vers.map(v=>`<div class="bkl"><span><bdi>${esc(docName(v.id,boxes.get(v.id)))}</bdi><small>Changed ${when(v.changed_at)}</small></span><button class="sec" data-a="bver" data-id="${esc(v.id)}">Look</button></div>`).join(''):'<p class="note">Nothing was changed yet since earlier versions are kept.</p>';
const noNet=()=>toast('This needs the internet. The daily copies on this device work without it.');
async function backDo(a,A){
  const d=$('dlg');
  if(a==='bone'){const g=goneL().find(g=>g.t===+A.dataset.t);if(!g)return;quietly(()=>{for(const x of g.a){x.del=false;save(x)}});pickYear();render();return toast('It is back',()=>{quietly(()=>{for(const x of g.a){x.del=true;save(x)}});render()})}
  if(a==='bver'&&!A.dataset.id){
    A.disabled=true;const seen=new Map();try{for(let i=0;i<3;i++){const{data,error}=await SB.c.from('docs_old').select('id,changed_at').order('changed_at',{ascending:false}).range(i*1000,i*1000+999);if(error)throw error;for(const v of data)if(!seen.has(v.id)&&!NOTB.includes(v.id)&&!/-log-/.test(v.id))seen.set(v.id,v);if(data.length<1000)break}}catch{A.disabled=false;return noNet()}
    vers=[...seen.values()].slice(0,100);if(page==='back')render();return;
  }
  if(a==='bver'){
    const id=A.dataset.id;A.disabled=true;const{data,error}=await SB.c.from('docs_old').select('rev,data,saved_at').eq('id',id).order('rev',{ascending:false}).limit(60);A.disabled=false;if(error)return noNet();
    const now=boxes.get(id);d.innerHTML=`<h2><bdi>${esc(docName(id,now))}</bdi></h2><p>Choose the version you want. The newest is on top.</p><div class="cls">${data.map((v,n)=>`<div class="bkl"><span>${when(v.saved_at)}</span><button class="sec" data-v="${n}">Bring back</button>${diffH(diffs(v.data,now))}</div>`).join('')||'<p>No earlier version.</p>'}</div><div class="acts"><button id="dno">Close</button></div>`;
    $('dno').onclick=()=>d.close();d.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{const old=copy(boxes.get(id)),put=o=>{const x=copy(o);delete x.nb;x.t=boxes.get(id)?.t||0;save(x);pickYear();render()};put(data[b.dataset.v].data);d.close();toast('It is back as it was',()=>put(old))});d.showModal();return;
  }
  const sure=(L,t)=>{
    L=L.filter(x=>!KEEP.includes(x.id));const live1=L.filter(x=>!x.del&&x.k!=='log'),now=nowAll().filter(x=>!x.del&&x.k!=='log'),M=new Map(L.map(x=>[x.id,x])),N=new Map(now.map(x=>[x.id,x])),ys=[...new Set(live1.map(x=>x.y).filter(Boolean))].sort();
    if(!live1.length)return $('bderr').textContent='Nothing was saved in the app at that moment.';
    const gone=now.filter(x=>!M.has(x.id)||M.get(x.id).del).length,ch=live1.filter(x=>{const n=N.get(x.id);if(!n)return true;const p=copy(x),q=copy(n);delete p.t;delete q.t;return!eq(p,q)}).length;
    ask('Go back to '+when(t)+'?','',`That moment had ${live1.length} pages and boxes${ys.length?' in '+ys.join(', '):''}. ${ch} would change back, and ${gone} that you made after it would be deleted. You can undo this right after, or here later.`,()=>{const old=nowAll();putAll(L);go('home');render();toast('Everything is as it was on '+when(t),()=>{putAll(old);render()})},'Go back');
  };
  if(a==='bday'){
    $('bderr').textContent='';const t=new Date($('bd').value+'T'+($('bt').value||'23:59')+':59.999');if(isNaN(t))return $('bderr').textContent='Choose a day.';A.disabled=true;
    const L=[];try{if(dirty.size)await sync();for(let i=0;;i+=500){const{data,error}=await SB.c.rpc('docs_at',{moment:t.toISOString()}).order('id').range(i,i+499);if(error)throw error;L.push(...data.map(x=>x.data));if(data.length<500)break}}catch{A.disabled=false;return noNet()}A.disabled=false;return sure(L,Math.min(+t,Date.now()));
  }
  if(a==='bloc'){
    let K=[];try{K=(await ddb('readonly',s=>s.getAllKeys())).sort().reverse()}catch{}if(!K.length)return toast('There is no daily copy on this device yet.');
    d.innerHTML=`<h2>Daily copies on this device</h2><div class="cls">${K.map(k=>`<div class="bkl"><span>${when(k+'T12:00').replace(/,? 12:00/,'')}</span><button class="sec" data-k="${k}">Look</button></div>`).join('')}</div><div class="acts"><button id="dno">Close</button></div>`;
    $('dno').onclick=()=>d.close();d.querySelectorAll('[data-k]').forEach(b=>b.onclick=async()=>{const z=await ddb('readonly',s=>s.get(b.dataset.k));d.close();sure(JSON.parse(z.d),z.at)});d.showModal();
  }
}

addEventListener('online',()=>{wait=4000;sync()});
let awayAt=0;
document.addEventListener('visibilitychange',()=>{ui();if(document.hidden)flushLive();if(document.hidden)awayAt=Date.now();else if(awayAt&&Date.now()-awayAt>AWAY){lockApp()}if(document.hidden){if(dirty.size)sync()}else sync()});
navigator.storage?.persist?.().catch(()=>{});

// show the app first; whatever was half typed is put back after that
function restore(h){
  const s=h?.b?h:LS.get('sb.ui',null);if(cur||!s?.b||page!=='shop')return;
  if((s.f||'main')!==FI)return;if(s.y)Y=s.y;const b=boxes.get(s.b.id)??s.b;if((s.b.y??Y)!==Y||b.del)return;
  open(b,null);if(s.edit?.dm)dm=s.edit.dm;edit=s.edit&&arr(s.edit.k)?.[s.edit.i]!=null?s.edit:null;for(const i in s.v)if($(i))$(i).value=s.v[i];hintNet();parts();
}
if(!files().some(x=>x.id===FI))FI='main';pickYear();if(!SB.fresh)lockApp();room();route();status();sync();listen();setTimeout(()=>{slow=true;status()},12000);
restore();
if(SB.off)SB.stop();
}
