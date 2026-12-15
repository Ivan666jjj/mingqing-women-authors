
const DATA = window.__PAYLOAD;
const GEO  = window.__GEO;
const A = DATA.authors;
const ASSOC = DATA.assoc || { edges: [], stats: {} };
const WORK = new Map();
A.forEach(a=>{ (a.wl||[]).forEach(w=>{
  if(!w.q) return;
  if(!WORK.has(w.q)) WORK.set(w.q, {q:w.q, t:w.t, src:w.src||'wd', authors:[]});
  const rec=WORK.get(w.q);
  if(!rec.authors.some(x=>x.q===a.q)) rec.authors.push({q:a.q, n:a.n, d:a.d});
});});
const WORKS=[...WORK.values()].sort((a,b)=>a.t.localeCompare(b.t,'zh'));
const COV = {"total": 4663, "father": 1212, "spouse": 2206, "works": 3186, "points": 2464, "prov": 2526, "birth": 628, "death": 624, "precise": 1910, "proxy": 554};
const SPELL = window.__SPELL;
const T2S = window.__T2S;
const PY = SPELL.p, WPY = SPELL.w;
const norm = s => { let o=''; for(const ch of String(s==null?'':s)) o += (T2S[ch]||ch); return o.toLowerCase(); };
const shortProv = n => (n||'').replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/,'');
A.forEach(a=>{
  a._n = norm([a.n,a.no,a.z,a.h,a.a,a.pl,a.p,a.ns].filter(Boolean).join(' '));
  a._wn = norm((a.wl||[]).map(w=>w.t).join(' '));
});
WORKS.forEach(w=>{ w._n = norm(w.t); });

function pyScore(q, pack){
  if(!pack) return 0;
  const qq = String(q||'').toLowerCase().replace(/[^a-z]/g,'');
  if(!qq) return 0;
  const bar = pack.indexOf('|'), full = pack.slice(0,bar), ini = pack.slice(bar+1);
  if(full===qq) return 92; if(ini===qq) return 84;
  if(full.startsWith(qq)) return 74; if(ini.startsWith(qq)) return 70;
  if(full.includes(qq)) return 56; if(ini.includes(qq)) return 50;
  return 0;
}
function edit1(a,b){
  if(Math.abs(a.length-b.length)>1) return false;
  let i=0,j=0,ed=0;
  while(i<a.length && j<b.length){
    if(a[i]===b[j]){ i++; j++; continue; }
    if(++ed>1) return false;
    if(a.length>b.length) i++; else if(a.length<b.length) j++; else { i++; j++; }
  }
  return ed + (a.length-i) + (b.length-j) <= 1;
}
function matchPerson(a,q){
  const nq = norm(q); if(!nq) return true;
  if(a._n.includes(nq) || (a._wn||'').includes(nq)) return true;
  const ps = PY[a.q];
  if(ps){
    const qq = String(q||'').toLowerCase().replace(/[^a-z]/g,'');
    if(qq){ const bar=ps.indexOf('|'); if(ps.slice(0,bar).includes(qq) || ps.slice(bar+1).includes(qq)) return true; }
  }
  return false;
}
function scorePerson(a,q){
  const nq = norm(q); if(!nq) return 1;
  let s = 0; const nn = norm(a.n);
  if(nn===nq) s=100; else if(nn.startsWith(nq)) s=86; else if(nn.includes(nq)) s=72;
  if(a._n.includes(nq)) s=Math.max(s,60);
  s=Math.max(s, pyScore(q, PY[a.q]));
  return s;
}
function escHtml(s){ return String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function hl(text, nq){
  if(!nq) return escHtml(text);
  const t = norm(text); const i = t.indexOf(nq);
  if(i<0) return escHtml(text);
  return escHtml(text.slice(0,i)) + '<mark>' + escHtml(text.slice(i, i+nq.length)) + '</mark>' + escHtml(text.slice(i+nq.length));
}

/* ---------- state ---------- */
const state = {q:'', dyn:'', prov:'', dec:null, cl:'sisters', cluster:null, sel:null,
               showLabels:true, showPoints:true, proxy:true, visible:250, wvisible:300, view:'all', sort:'name', wdyn:'', cdyn:'', addInc:false,
               playYear:null, playing:false, present:false, assocCat:'唱和'};
const $ = s => document.querySelector(s);
const el = (t,c,txt) => {const e=document.createElement(t); if(c) e.className=c; if(txt!=null) e.textContent=txt; return e;};

/* ---------- projection ---------- */
const rad = Math.PI/180;
const merc = lat => Math.log(Math.tan(Math.PI/4 + Math.max(-85,Math.min(85,lat))*rad/2));
let proj, geoW=0, geoH=0, projK=1;
function buildProjection(w,h,pad){
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  const scan = g => {
    if(!g) return;
    if(g.type==='Polygon') g.coordinates.forEach(r=>r.forEach(([lo,la])=>{
      const x=lo*rad, y=merc(la); if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;}));
    else if(g.type==='MultiPolygon') g.coordinates.forEach(p=>p.forEach(r=>r.forEach(([lo,la])=>{
      const x=lo*rad, y=merc(la); if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;})));
  };
  GEO.features.forEach(f=>scan(f.geometry));
  const k = Math.min((w-pad*2)/(x1-x0), (h-pad*2)/(y1-y0));
  const ox = (w-(x1-x0)*k)/2, oy = (h-(y1-y0)*k)/2;
  geoW=w; geoH=h; projK=k;
  proj = (lon,lat)=>[ ox+(lon*rad-x0)*k, oy+(y1-merc(lat))*k ];
}
const pathOf = g => {
  const ring = r => r.map((c,i)=>{const p=proj(c[0],c[1]);return (i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1);}).join('')+'Z';
  if(g.type==='Polygon') return g.coordinates.map(ring).join('');
  if(g.type==='MultiPolygon') return g.coordinates.map(p=>p.map(ring).join('')).join('');
  return '';
};

/* ---------- province counts (normalize names) ---------- */
const base = n => (n||'').replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/,'');
const pmap = new Map();
GEO.features.forEach(f=>pmap.set(base(f.properties.name), {f, count:0, countAll:0, name:f.properties.name}));
const PROXY_GS = ['father','spouse','cbdb_father','cbdb_spouse'];
A.forEach(a=>{ if(a.p){ const k=base(a.p); if(pmap.has(k)){ pmap.get(k).countAll++; if(!PROXY_GS.includes(a.gs||'')) pmap.get(k).count++; } }});
const maxCount = Math.max(...[...pmap.values()].map(v=>v.count), 1);
const RAMP = ['#f6f1e6','#eee3d0','#e1d1b4','#d0b98f','#bb9d6b','#a9834a'];

/* ---------- map ---------- */
const svg = $('#map');
let vb = {w:1000,h:700};
let fullBox = {x:0,y:0,w:1000,h:700};
let viewRect = null;
let dragMoved = false;
function graticule(){
  const g = document.createElementNS('http://www.w3.org/2000/svg','g');
  g.setAttribute('class','grat');
  const line = pts => {
    const d = pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('');
    const e = document.createElementNS('http://www.w3.org/2000/svg','path');
    e.setAttribute('d', d); g.append(e);
  };
  for(let lon=70; lon<=140; lon+=10){ const pts=[]; for(let lat=15; lat<=55; lat+=1) pts.push(proj(lon,lat)); line(pts); }
  for(let lat=15; lat<=55; lat+=10){ const pts=[]; for(let lon=70; lon<=140; lon+=1) pts.push(proj(lon,lat)); line(pts); }
  return g;
}
function updateScale(vs){
  const kmPerPx = 6371*Math.cos(35*rad)/(projK||1) * vs;
  let km = 100;
  [100,200,500,1000,2000].forEach(k=>{ if(k/kmPerPx <= 130) km=k; });
  const bar = $('#scaleBar'), lab = $('#scaleKm');
  if(bar) bar.style.width = Math.max(26, Math.min(150, km/kmPerPx)).toFixed(0)+'px';
  if(lab) lab.textContent = km + ' km · 北纬35°';
}
function drawMap(){
  const rect = svg.parentElement.getBoundingClientRect();
  const w = Math.max(320, rect.width), h = Math.max(300, rect.height);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  buildProjection(w,h,18);
  fullBox = {x:0,y:0,w:w,h:h};
  if(viewRect) svg.setAttribute('viewBox', `${viewRect.x} ${viewRect.y} ${viewRect.w} ${viewRect.h}`);
  const vs = viewRect ? Math.max(0.18, viewRect.w/fullBox.w) : 1;
  svg.innerHTML = '';
  const gProv = document.createElementNS('http://www.w3.org/2000/svg','g');
  const gPts  = document.createElementNS('http://www.w3.org/2000/svg','g');
  const gLab  = document.createElementNS('http://www.w3.org/2000/svg','g');
  const parts = el('div');
  const placed = [];
  pmap.forEach((v,k)=>{
    const p = document.createElementNS('http://www.w3.org/2000/svg','path');
    p.setAttribute('d', pathOf(v.f.geometry));
    p.setAttribute('class','prov'+(state.prov && base(state.prov)===k ? ' sel':''));
    const cnt = state.proxy ? v.countAll : v.count;
    const idx = cnt===0?0:Math.min(5, 1+Math.floor(Math.log2(cnt)));
    p.setAttribute('fill', RAMP[idx]);
    p.setAttribute('stroke-width', (0.9*vs).toFixed(2));
    p.dataset.k = k; p.tabIndex = 0; p.setAttribute('role','button');
    p.setAttribute('aria-label', v.name + (v.count? '，'+v.count+' 位作者':'，暂无定籍作者'));
    p.addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); if(dragMoved) return; selectProv(k); } });
    p.addEventListener('mousemove', ev=>{
      showTip(ev, `<b>${v.name}</b><br>本人籍贯 ${v.count} 人` + (state.proxy && v.countAll>v.count? `（含推定 ${v.countAll}）`:''));
    });
    p.addEventListener('mouseleave', hideTip);
    p.addEventListener('click', ()=>{ if(dragMoved) return; selectProv(k); });
    gProv.appendChild(p);
    if(state.showLabels && geoW>=620 && v.f.properties.center && v.f.properties.center.length===2
        && (state.proxy?v.countAll:v.count) >= 60 && placed.length < 8){
      let [x,y] = proj(v.f.properties.center[0], v.f.properties.center[1]);
      const txt = v.name.replace(/(省|市|自治区|特别行政区|壮族|回族|维吾尔)/g,'');
      const OFF={'北京':[2,-15],'天津':[13,3],'上海':[16,2],'河北':[-10,16],'河南':[-10,13],
                 '江苏':[26,4],'浙江':[24,10],'安徽':[-8,8],'福建':[17,4],'广东':[8,16],
                 '辽宁':[-2,-9],'山西':[-10,2],'陕西':[-10,2],'湖北':[-6,8],'湖南':[-6,8],
                 '重庆':[-12,4],'宁夏':[10,0],'甘肃':[-10,-2],'海南':[0,10],'台湾':[12,4],
                 '山东':[17,2],'江西':[-4,10],'四川':[-12,6]};
      if((txt==='天津'||txt==='上海') && geoW<1200) return;
      if(OFF[txt]){ x+=OFF[txt][0]*vs; y+=OFF[txt][1]*vs; }
      const wgt = (txt.length*11+6)*vs;
      const hit = placed.some(q=>Math.abs(q.x-x)<(q.w+wgt)/2 && Math.abs(q.y-y)<14*vs);
      if(!hit){
        placed.push({x,y,w:wgt});
        const t = document.createElementNS('http://www.w3.org/2000/svg','text');
        t.setAttribute('x',x); t.setAttribute('y',y); t.setAttribute('class','plabel');
        t.setAttribute('text-anchor','middle');
        t.style.fontSize=(9.5*vs)+'px';
        t.textContent = txt;
        gLab.appendChild(t);
      }
    }
  });
  if(state.showPoints){
    gPts.setAttribute('class','pts-in');
    if(state.cluster){
      const done=new Set();
      state.cluster.forEach(q=>{
        const a=byQ(q); if(!a || a.x!=null || !a.p || done.has(a.p)) return;
        const key=[...pmap.keys()].find(k=>base(a.p)===k); if(!key) return;
        const f=pmap.get(key).f; const c=(f.properties.center&&f.properties.center.length)?f.properties.center:(f.properties.centroid||[]);
        if(!c || c.length<2) return;
        done.add(a.p);
        const [x,y]=proj(c[0],c[1]);
        const r=document.createElementNS('http://www.w3.org/2000/svg','circle');
        r.setAttribute('cx',x); r.setAttribute('cy',y); r.setAttribute('r',(6.2*vs).toFixed(2));
        r.setAttribute('fill','none'); r.setAttribute('stroke', a.d==='明朝'?'#a52a20':'#587880');
        r.setAttribute('stroke-width',(1.5*vs).toFixed(2)); r.setAttribute('stroke-dasharray',`${3*vs} ${2*vs}`);
        const cnt = state.cluster.map(byQ).filter(m=>m && !m.x && base(m.p)===base(a.p)).length;
        const tx=document.createElementNS('http://www.w3.org/2000/svg','text');
        tx.setAttribute('x',x+8); tx.setAttribute('y',y+3.5); tx.setAttribute('class','plabel');
        tx.style.fontSize=(10*vs)+'px'; tx.style.fill='#5a4a35'; tx.textContent=String(cnt);
        gPts.appendChild(tx);
        r.addEventListener('mousemove', ev=>showTip(ev, `<b>${a.p}</b><br>${cnt} 人（省级定位，无坐标）`));
        r.addEventListener('mouseleave', hideTip);
        r.addEventListener('click', ev=>{ev.stopPropagation(); if(dragMoved) return; openPerson(a);});
        gPts.appendChild(r);
      });
    }
    A.forEach(a=>{
      if(a.x==null || a.y==null) return;
      if(a.x<73 || a.x>136 || a.y<17 || a.y>54) return;
      const isProxy = ['father','spouse','cbdb_father','cbdb_spouse'].includes(a.gs||'');
      if(isProxy && !state.proxy) return;
      if(state.dyn && a.d!==state.dyn) return;
      if(state.prov && base(a.p)!==base(state.prov) && a.p!==state.prov) return;
      if(state.dec!=null && !(a.b!=null && a.b>=state.dec && a.b<state.dec+10)) return;
      if(state.playYear!=null && !(a.b!=null && a.b<state.playYear)) return;
      let [x,y] = proj(a.x,a.y);
      let hsh=0; for(let i=0;i<a.q.length;i++) hsh=(hsh*31+a.q.charCodeAt(i))|0;
      x += ((hsh%11)-5)*0.55*vs; y += (((hsh>>4)%11)-5)*0.55*vs;
      const c = document.createElementNS('http://www.w3.org/2000/svg','circle');
      c.setAttribute('cx',x); c.setAttribute('cy',y); c.setAttribute('r',(3.2*vs).toFixed(2));
      const tier = isProxy ? 'proxy' : (a.gs==='desc' ? 'desc' : 'self');
      c.setAttribute('class','pt pt-'+tier+(state.cluster && state.cluster.includes(a.q)?' hl':''));
      if(isProxy){
        c.setAttribute('fill','none');
        c.setAttribute('stroke', a.d==='明朝'?'#a52a20':'#587880');
        c.setAttribute('stroke-width', (1.15*vs).toFixed(2));
        c.setAttribute('r', (2.3*vs).toFixed(2));
      } else {
        c.setAttribute('fill', a.d==='明朝'?'#a52a20':'#587880');
        c.setAttribute('stroke', '#ffffff');
        c.setAttribute('stroke-width', (0.8*vs).toFixed(2));
      }
      c.addEventListener('mousemove', ev=>showTip(ev, `<b>${a.n}</b>　${a.d}　${(a.b||a.dd)?(a.b||'?')+'–'+(a.dd||'?'):'生卒未详'}<br>${a.p||'籍贯未详'}${['father','cbdb_father'].includes(a.gs)?'（父籍推定）':['spouse','cbdb_spouse'].includes(a.gs)?'（夫籍推定）':''}`));
      c.addEventListener('mouseleave', hideTip);
      if(state.sel && state.sel.q===a.q){
        const ring=document.createElementNS('http://www.w3.org/2000/svg','circle');
        ring.setAttribute('cx',x); ring.setAttribute('cy',y); ring.setAttribute('r',(6.4*vs).toFixed(2));
        ring.setAttribute('fill','none'); ring.setAttribute('stroke','#23201c'); ring.setAttribute('stroke-width',(1.1*vs).toFixed(2));
        gPts.appendChild(ring);
      }
      c.addEventListener('click', ev=>{ev.stopPropagation(); if(dragMoved) return; hideTip(); openPerson(a);});
      gPts.appendChild(c);
    });
  }
  svg.append(gProv, graticule(), gPts, gLab);
  updateScale(vs);
}
function showTip(ev, html){
  const tip=$('#tip'); tip.innerHTML=html; tip.classList.add('on');
  const r = svg.parentElement.getBoundingClientRect();
  let x = ev.clientX - r.left + 12, y = ev.clientY - r.top + 12;
  tip.style.left = Math.min(x, r.width-250)+'px'; tip.style.top = Math.min(y, r.height-70)+'px';
}
function hideTip(){ $('#tip').classList.remove('on'); }

/* ---------- zoom presets / pan ---------- */
const VIEWS = {
  all:null,
  jn:[116,123.6,27.4,35.2],
  hb:[109.5,122.5,34.0,43.2],
  hn:[104.5,120.5,20.0,27.4],
  xn:[97.0,110.5,20.5,32.5]
};
function setView(key){
  state.view=key;
  const b=VIEWS[key];
  if(!b){ viewRect=null; drawMap(); svg.style.cursor='grab'; return; }
  const p1=proj(b[0],b[3]), p2=proj(b[1],b[2]);
  let x=Math.min(p1[0],p2[0]), y=Math.min(p1[1],p2[1]);
  let w=Math.abs(p2[0]-p1[0]), h=Math.abs(p2[1]-p1[1]);
  const box=svg.getBoundingClientRect(); const aspect=box.width/Math.max(1,box.height);
  if(w/h < aspect){ const nw=h*aspect; x-=(nw-w)/2; w=nw; } else { const nh=w/aspect; y-=(nh-h)/2; h=nh; }
  x=Math.max(0,Math.min(fullBox.w-w,x)); y=Math.max(0,Math.min(fullBox.h-h,y));
  w=Math.min(w,fullBox.w); h=Math.min(h,fullBox.h);
  viewRect={x,y,w,h};
  drawMap();
  svg.style.cursor='grab';
}
(function bindPan(){
  let start=null;
  svg.addEventListener('pointerdown', ev=>{
    dragMoved=false;
    if(!viewRect) return;
    start={x:ev.clientX,y:ev.clientY,vx:viewRect.x,vy:viewRect.y};
    svg.classList.add('dragging');
    svg.setPointerCapture(ev.pointerId);
  });
  svg.addEventListener('pointermove', ev=>{
    if(!start||!viewRect) return;
    const rect=svg.getBoundingClientRect();
    const kx=viewRect.w/rect.width, ky=viewRect.h/rect.height;
    let nx=start.vx-(ev.clientX-start.x)*kx, ny=start.vy-(ev.clientY-start.y)*ky;
    if(Math.abs(ev.clientX-start.x)+Math.abs(ev.clientY-start.y)>6) dragMoved=true;
    nx=Math.max(0,Math.min(fullBox.w-viewRect.w,nx));
    ny=Math.max(0,Math.min(fullBox.h-viewRect.h,ny));
    viewRect.x=nx; viewRect.y=ny;
    svg.setAttribute('viewBox',`${nx} ${ny} ${viewRect.w} ${viewRect.h}`);
  });
  const end=ev=>{ start=null; svg.classList.remove('dragging'); setTimeout(()=>{dragMoved=false;},0); };
  svg.addEventListener('pointerup',end);
  svg.addEventListener('pointercancel',end);
})();
$('#viewSel').addEventListener('change', e=>setView(e.target.value));
function openStd(){ $('#stdModal').classList.add('on'); document.body.classList.add('modal-open'); $('#stdModal').setAttribute('aria-hidden','false'); }
function closeStd(){ $('#stdModal').classList.remove('on'); document.body.classList.remove('modal-open'); $('#stdModal').setAttribute('aria-hidden','true'); }
$('#btnStd').addEventListener('click',openStd);
$('#stdClose').addEventListener('click',closeStd);
$('#stdModal').addEventListener('click',e=>{ if(e.target.id==='stdModal') closeStd(); });

/* ---------- method / present / toast ---------- */
function openMethod(){
  $('#methodModal').classList.add('on'); document.body.classList.add('modal-open');
  $('#methodModal').setAttribute('aria-hidden','false');
}
function closeMethod(){
  $('#methodModal').classList.remove('on'); document.body.classList.remove('modal-open');
  $('#methodModal').setAttribute('aria-hidden','true');
}
$('#methodClose').addEventListener('click', closeMethod);
$('#methodModal').addEventListener('click', e=>{ if(e.target.id==='methodModal') closeMethod(); });
let toastT;
function toast(msg){
  const t = $('#toast'); if(!t) return;
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(()=>t.classList.remove('on'), 1800);
}
async function copyText(txt, msg){
  try{ await navigator.clipboard.writeText(txt); toast(msg || '已复制'); }
  catch(e){ window.prompt(msg || '复制', txt); }
}
function togglePresent(){
  const on = !document.body.classList.contains('present');
  document.body.classList.toggle('present', on);
  state.present = on;
  const b = $('#btnPresent'); if(b) b.setAttribute('aria-pressed', on ? 'true':'false');
  setTimeout(()=>{ drawMap(); drawTL(); }, 90);
}
$('#btnPresent').addEventListener('click', togglePresent);
svg.addEventListener('click', ev=>{
  if(dragMoved) return;
  if(ev.target.closest && ev.target.closest('path.prov, circle')) return;
  if(state.prov){ state.prov=''; state.visible=250; renderProvChips(); renderList(); drawMap(); }
});
$('#sortSel').addEventListener('change', e=>{ state.sort=e.target.value; renderList(); });
$('#list').addEventListener('keydown', e=>{
  if(e.key!=='ArrowDown' && e.key!=='ArrowUp') return;
  const items=[...document.querySelectorAll('#list .person')];
  const i=items.indexOf(document.activeElement);
  if(!items.length) return;
  e.preventDefault();
  const next = e.key==='ArrowDown' ? Math.min(items.length-1, i<0?0:i+1) : Math.max(0, i<=0?0:i-1);
  items[next].focus();
});
$('#exportBtn').addEventListener('click', ()=>{
  const rows=filtered().slice().sort((a,b)=>a.n.localeCompare(b.n,'zh'));
  const esc=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
  const head=['姓名','原标签','关系注','朝代','生年','卒年','籍贯','今属省','经度','纬度','坐标来源','字','号','民族','民族推定','身份','家系','交游数','见于','父','夫','作品','亲属数','出处数','Wikidata'];
  const lines=[head.join(',')];
  rows.forEach(a=>lines.push([a.n,a.no,a.nn,a.d,a.b,a.dd,a.pl,a.p,a.x,a.y,({self:'本人',father:'父籍',spouse:'夫籍',cbdb:'CBDB 籍贯',cbdb_father:'CBDB 父籍',cbdb_spouse:'CBDB 夫籍',desc:'简介'}[a.gs]||''),a.z,a.h,a.e,a.ei,(a.st||[]).join('、'),(a.kn||[]).map(x=>x[0]+' '+x[1]).join('；'),a.ac,(a.in||[]).join('、'),a.f,a.sx,a.w,a.kc,a.sc,a.q].map(esc).join(',')));
  const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a');
  a.href=url; a.download='明清女性作者_筛选结果.csv'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
});

/* ---------- list ---------- */
function filtered(){
  return A.filter(a=>{
    if(state.dyn && a.d!==state.dyn) return false;
    if(state.prov && a.p!==state.prov) return false;
    if(state.prov && !state.proxy && PROXY_GS.includes(a.gs||'')) return false;
    if(state.dec!=null && !(a.b!=null && a.b>=state.dec && a.b<state.dec+10)) return false;
    if(state.playYear!=null && !(a.b!=null && a.b<state.playYear)) return false;
    if(state.cluster && !state.cluster.includes(a.q)) return false;
    if(state.q && !matchPerson(a, state.q)) return false;
    return true;
  });
}
let lastCount = 0;
function setCountNum(n){
  const node = $('#count'); if(!node) return;
  const from = lastCount; lastCount = n;
  if(state.playing || Math.abs(n-from) > 4000 || matchMedia('(prefers-reduced-motion: reduce)').matches){
    node.textContent = n.toLocaleString()+' 位'; return;
  }
  const t0 = performance.now();
  const step = t => {
    const k = Math.min(1,(t-t0)/200), v = Math.round(from+(n-from)*(1-Math.pow(1-k,3)));
    node.textContent = v.toLocaleString()+' 位';
    if(k<1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function updateDynCounts(){
  const rest = A.filter(a=>{
    if(state.prov && a.p!==state.prov) return false;
    if(state.dec!=null && !(a.b!=null && a.b>=state.dec && a.b<state.dec+10)) return false;
    if(state.cluster && !state.cluster.includes(a.q)) return false;
    if(state.proxy===false && PROXY_GS.includes(a.gs||'')) return false;
    return true;
  });
  const m = {};
  rest.forEach(a=>{ m[a.d]=(m[a.d]||0)+1; });
  document.querySelectorAll('#dynChips .seg').forEach(b=>{
    const n = b.querySelector('.n');
    if(n && b.dataset.dyn) n.textContent = (m[b.dataset.dyn]||0).toLocaleString();
  });
}
function renderList(){
  syncHash(); renderSummary();
  const res = filtered().slice();
  if(state.sort==='birth') res.sort((a,b)=>(a.b==null)-(b.b==null) || (a.b||0)-(b.b||0));
  else res.sort((a,b)=>a.n.localeCompare(b.n,'zh'));
  setCountNum(res.length);
  $('#subset').textContent = res.length>state.visible ? `显示前 ${state.visible}` : '';
  const list = $('#list'); list.innerHTML='';
  res.slice(0,state.visible).forEach(a=>{
    const b = el('button','person'); b.type='button';
    b.setAttribute('aria-current', state.sel && state.sel.q===a.q ? 'true':'false');
    if(a.no) b.title = 'Wikidata 原标签：' + a.no + (a.nn ? '（' + a.nn + '）' : '');
    b.append(el('i','dot '+(a.d==='明朝'?'d-ming':'d-qing')));
    b.append(el('span','nm',a.n));
    const m = [a.p? shortProv(a.p):'',
               a.b? a.b+'–'+(a.dd||'?'):''].filter(Boolean).join(' · ');
    b.append(el('span','meta',m));
    b.addEventListener('click',()=>openPerson(a));
    list.appendChild(b);
  });
  if(res.length>state.visible){
    const b=el('button','more',`加载更多（还有 ${res.length-state.visible} 条）`);
    b.style.cssText='border:1px solid var(--line);background:var(--white);padding:7px 10px;cursor:pointer;margin-top:8px';
    b.addEventListener('click',()=>{ state.visible+=250; renderList(); });
    list.append(b);
  }
  if(!res.length){
    const box=el('div','more');
    box.append(el('div','','没有符合条件的作者。'));
    const b=el('button','chip','清除全部筛选');
    b.style.marginTop='8px';
    b.addEventListener('click',()=>{ resetFilters(); });
    box.append(b);
    list.append(box);
  }
  updateDynCounts();
  renderInsight();
}
function renderInsight(){
  const box = $('#mapcaption'); if(!box) return;
  const res = filtered(), n = res.length;
  if(state.playYear!=null){
    box.textContent = '至 ' + state.playYear + ' 年 · 生年已知者累计 ' + n.toLocaleString() + ' 人（无生年者不参与播放）';
    return;
  }
  const scope = [state.dyn, state.prov?shortProv(state.prov):'', state.dec!=null?state.dec+'s':'', state.cluster?'家族群':''].filter(Boolean).join(' · ') || '全库';
  if(!n){ box.textContent = scope + '：没有符合条件的人。'; return; }
  const withW = res.filter(a=>a.wl && a.wl.length).length;
  const birth = res.filter(a=>a.b!=null);
  let s = scope + '：' + n.toLocaleString() + ' 位';
  s += withW ? '，其中 ' + withW.toLocaleString() + ' 位留有著作' : '，均未著录作品';
  if(birth.length){
    const m = new Map(); birth.forEach(a=>{ const d=Math.floor(a.b/10)*10; m.set(d,(m.get(d)||0)+1); });
    const top = [...m.entries()].sort((x,y)=>y[1]-x[1])[0];
    s += '；生年集中于 ' + top[0] + 's（' + top[1] + ' 位）';
  } else s += '；生年多未详';
  if(state.prov){
    const m = new Map(); res.forEach(a=>{ if(a.pl) m.set(a.pl,(m.get(a.pl)||0)+1); });
    const top = [...m.entries()].sort((x,y)=>y[1]-x[1])[0];
    if(top && top[1]>1) s += '；最多见 ' + top[0] + '（' + top[1] + ' 位）';
  }
  if(!state.prov && !state.dyn && state.dec==null && !state.cluster){
    const byP = new Map(); res.forEach(a=>{ if(a.p) byP.set(a.p,(byP.get(a.p)||0)+1); });
    const top = [...byP.entries()].sort((x,y)=>y[1]-x[1])[0];
    if(top) s += '；' + shortProv(top[0]) + '最多（' + top[1].toLocaleString() + ' 位）';
  }
  box.textContent = s + '。';
}

function renderSummary(){
  const box=$('#fsum'); if(!box) return;
  const items=[];
  if(state.dyn) items.push(['朝代 · '+state.dyn,()=>{state.dyn=''; document.querySelectorAll('#dynChips .seg').forEach(x=>x.setAttribute('aria-pressed', x.dataset.dyn===''?'true':'false'));}]);
  if(state.prov) items.push(['省份 · '+state.prov.replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/,''),()=>{state.prov=''; renderProvChips();}]);
  if(state.dec!=null) items.push(['生年 · '+state.dec+'s',()=>{state.dec=null; renderDecChips(); drawTL();}]);

  if(state.cluster) items.push(['家族群 · '+state.cluster.length+' 人',()=>{state.cluster=null; renderClusters();}]);
  box.innerHTML='';
  if(!items.length){ box.classList.remove('on'); return; }
  box.classList.add('on');
  box.append(document.createTextNode('已选：'));
  items.forEach(([label,fn])=>{
    const b=el('button','x',label+' ×');
    b.addEventListener('click',()=>{ fn(); state.visible=250; renderList(); drawMap(); });
    box.append(b);
  });
  const all=el('button','x','清除全部');
  all.style.cssText='margin-left:auto;text-decoration:none;border-bottom:1px solid #c9b795';
  all.addEventListener('click',()=>resetFilters());
  box.append(all);
}

function resetFilters(){
  clearPlayback(true);
  state.q=''; state.dyn=''; state.prov=''; state.dec=null; state.cluster=null; state.visible=250; state.wdyn='';
  const ps=$('#provSel'); if(ps) ps.value='';
  document.querySelectorAll('#dynChips .seg').forEach((x,i)=>x.setAttribute('aria-pressed', i===0?'true':'false'));
  document.querySelectorAll('#tl .tlbar').forEach(x=>x.classList.remove('on'));
  document.querySelectorAll('#wdynChips .chip').forEach((x,i)=>x.setAttribute('aria-pressed', i===0?'true':'false'));
  renderProvChips(); renderDecChips(); renderList(); renderClusters(); renderWorks(); drawMap(); drawTL();
  setView('all'); $('#viewSel').value='all';
}

/* ---------- detail ---------- */
function relatedPeople(a){
  const out = [];
  for(const x of A){
    if(x.q===a.q) continue;
    let sc = 0; const rs = [];
    if(a.fq && x.fq===a.fq){ sc+=5; rs.push('同父'); }
    if(a.sq && x.sq===a.sq){ sc+=5; rs.push('同夫'); }
    if(a.pl && x.pl===a.pl){ sc+=3; rs.push('同籍'); }
    else if(a.p && x.p===a.p){ sc+=1; rs.push('同省'); }
    if(a.b!=null && x.b!=null && Math.floor(a.b/10)===Math.floor(x.b/10)){ sc+=2; rs.push('同代'); }
    if(sc>0) out.push({x,sc,rs});
  }
  out.sort((u,v)=>v.sc-u.sc || u.x.n.localeCompare(v.x.n,'zh'));
  return out.slice(0,3);
}
function citeText(a){
  const id = a.q[0]==='Q' ? 'Wikidata '+a.q : 'CBDB 人物 ID '+a.q.slice(1);
  return '明清女性著作数据库（v0.6，2026-12-09）·「'+a.n+'」· '+id+'。'+location.origin+location.pathname+'#q='+encodeURIComponent(a.n);
}
function openPerson(a){
  state.sel = a; state.selWork = null;
  const card = $('#card');
  const dynColor = a.d==='明朝'?'#a52a20':'#587880';
  const rel = (name,q) => {
    if(!name) return '—';
    const hit = A.find(x=>x.n===name);
    const span = document.createElement('span');
    span.textContent = name;
    if(hit){ span.className='rel'; span.title='查看 '+name; span.addEventListener('click',()=>openPerson(hit)); }
    else if(q){ span.className='rel'; span.title='在 Wikidata 查看'; span.addEventListener('click',()=>window.open('https://www.wikidata.org/wiki/'+q,'_blank')); }
    return span;
  };
  const dl = el('dl');
  const add = (k,v)=>{ dl.append(el('dt','',k)); const dd=el('dd'); if(typeof v==='string') dd.textContent=v; else dd.append(v); dl.append(dd); };
  add('朝代', a.d);
  const placeV = el('span','',(a.pl||a.p||'未详'));
  const gsTxt = {father:'父籍推定', spouse:'夫籍推定', cbdb_father:'父籍推定 · CBDB', cbdb_spouse:'夫籍推定 · CBDB', cbdb:'CBDB 籍贯', desc:'据简介'}[a.gs||''];
  if(gsTxt){ placeV.append(el('span','badge'+(a.gs==='desc'?' rel2':''),gsTxt)); }
  add('籍贯', placeV);
  const zh = [a.z ? '字 ' + a.z : '', a.h ? '号 ' + a.h : '', a.a ? '又作 ' + a.a : ''].filter(Boolean).join('　');
  add('字号', zh || '—');
  add('民族', a.e ? a.e + '（CBDB 有据）' : (a.ei ? a.ei + '（推定）' : '—（未记）'));
  add('身份', a.st ? a.st.join('、') + '（CBDB）' : '—');
  add('父', rel(a.f, a.fq));
  add('夫', rel(a.sx, a.sq));
  add('家系', a.kn ? a.kn.map(x=>x[0]+' '+x[1]).join('；') : '—');
  const arels = ASSOC.edges.filter(e=>e.a===a.q);
  if(arels.length){
    const abox=el('div','wlist'); const aseen=new Set();
    arels.forEach(e=>{
      if(aseen.has(e.b) || abox.children.length>=12) return;
      aseen.add(e.b); const b=byQ(e.b); if(!b) return;
      const btn=el('button','wlink', b.n+' · '+e.cat);
      btn.title=e.rel + (e.y ? '（'+e.y+'）' : '');
      btn.addEventListener('click',()=>openPerson(b));
      abox.append(btn);
    });
    add('交游（女）', abox);
  } else add('交游', '—（本库内暂无女—女记录）');
  const wbox=el('div','wlist');
  if(a.wl && a.wl.length){
    a.wl.slice(0,12).forEach(w=>{
      const rec=WORK.get(w.q);
      const b=el('button','wlink',w.t);
      if(rec) b.addEventListener('click',()=>openWork(rec));
      else b.disabled=true;
      wbox.append(b);
    });
  } else {
    wbox.append(el('span','wempty','未著录'));
  }
  if(a.wl && a.wl.length>12) wbox.append(el('span','wempty','＋'+(a.wl.length-12)));
  add('作品', wbox);
  if(a.in) add('见于', a.in.map(t=>'《'+t+'》').join('、'));
  const K = a.k || {};
  add('亲属', a.kc ? a.kc + ' 人（父 ' + (K.f||0) + ' · 母 ' + (K.m||0) + ' · 夫 ' + (K.h||0) + ' · 子女 ' + (K.c||0) + ' · 兄弟姐妹 ' + (K.s||0) + '）' : '—');
  add('出处', a.sc ? a.sc + ' 条（CBDB 文献依据）' : '—');
  add('史料依据', a.nsrc ? '《' + a.nsrc + '》（CBDB 注）' : '—');
  const frag = document.createDocumentFragment();
  frag.append(el('div','dyn',a.d+' · '+(a.p? a.p.replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/,''):'籍贯未详')));
  frag.append(el('h2','',a.n));
  frag.append(el('div','years', (a.b||a.dd) ? `${a.b||'?'} – ${a.dd||'?'}` : '生卒未详'));
  if(a.no){
    const al = el('div','alias');
    al.append(document.createTextNode('Wikidata 原标签：'));
    al.append(el('b','',a.no));
    al.append(document.createTextNode('　姓名据 CBDB' + (a.nn ? '（' + a.nn + '）' : '')));
    frag.append(al);
  }
  frag.append(dl);
  const fg = DATA.sisters.find(g=>g.includes(a.q));
  const sg = DATA.cowives.find(g=>g.includes(a.q));
  if(fg || sg){
    const grp = el('div','src');
    grp.style.marginTop='10px';
    const mk = (label,g,kind)=>{
      const b=el('span','rel',label+' '+g.length+' 人');
      b.addEventListener('click',()=>{ state.cl=kind||'sisters'; openCluster(g); });
      return b;
    };
    if(fg) grp.append(mk('同父姊妹',fg,'sisters'));
    if(fg&&sg) grp.append(document.createTextNode('　'));
    if(sg) grp.append(mk('同夫',sg,'cowives'));
    frag.append(grp);
  }
  if(a.t) frag.append(el('div','desc', a.t));
  const rr = relatedPeople(a);
  if(rr.length){
    const box = el('div','rec');
    box.append(el('div','rowlabel','相近的人'));
    const rl = el('div','rlist');
    rr.forEach(({x,rs})=>{
      const b = el('button',''); b.type='button';
      b.append(document.createTextNode(x.n));
      b.append(el('i','',rs.slice(0,2).join('·')));
      b.addEventListener('click',()=>openPerson(x));
      rl.append(b);
    });
    box.append(rl); frag.append(box);
  }
  const src = el('div','src', '坐标来源：' + ({self:'Wikidata 本人出生地', cbdb:'CBDB 本人籍贯', father:'父之出生地（推定）', spouse:'夫之出生地（推定）', cbdb_father:'CBDB 父之籍贯（推定）', cbdb_spouse:'CBDB 夫之籍贯（推定）', desc:'简介所记今地', '':'无'}[a.gs||'']));
  frag.append(src);
  if(['father','spouse','cbdb_father','cbdb_spouse'].includes(a.gs)){
    frag.append(el('div','warn','此坐标由亲属出生地推定，只作分布参考；正式库将改用本人籍贯著录并注明出处。'));
  }
  const acts = el('div','acts');
  const wd = el(a.q.charAt(0)==='Q' ? 'a' : 'span', '', a.q.charAt(0)==='Q' ? 'Wikidata ↗' : 'CBDB 人物 ID '+a.q.slice(1));
  if(a.q.charAt(0)==='Q'){ wd.href='https://www.wikidata.org/wiki/'+a.q; wd.target='_blank'; wd.rel='noopener'; }
  else { wd.style.color='var(--muted)'; wd.style.fontSize='11px'; }
  const cp = el('button','linkbtn','复制链接');
  cp.addEventListener('click',()=>copyText(location.origin + location.pathname + '#person=' + encodeURIComponent(a.n), '链接已复制'));
  const cq = el('button','linkbtn','复制引文');
  cq.addEventListener('click',()=>copyText(citeText(a), '引文已复制'));
  acts.append(wd, cp, cq); frag.append(acts);
  card.innerHTML=''; card.append(frag);
  const cls = el('button','close','×'); cls.title='关闭';
  cls.addEventListener('click', closeCard);
  card.append(cls);
  $('#detail').classList.add('on');
  if(innerWidth<=880) $('#sheetMask').classList.add('on');
  if(innerWidth<=880) $('#detail').scrollIntoView({behavior:'smooth',block:'start'});
  renderList();
  drawMap();
  if(a.x!=null) {} // no zoom, keep context
}

/* ---------- url state ---------- */
function syncHash(){
  const p=new URLSearchParams();
  if(state.prov) p.set('p',state.prov);
  if(state.dyn) p.set('d',state.dyn);
  if(state.dec!=null) p.set('y',state.dec);
  if(state.q) p.set('q',state.q);
  if(state.sel) p.set('person',state.sel.n);
  if(state.selWork) p.set('work',state.selWork.q);
  const h=p.toString();
  history.replaceState(null,'', h? '#'+h : location.pathname+location.search);
}
function readHash(){
  const p=new URLSearchParams(location.hash.replace(/^#/,''));
  if(p.get('p')) state.prov=p.get('p');
  if(p.get('d')) state.dyn=p.get('d');
  if(p.get('y')) state.dec=Number(p.get('y'));
  if(p.get('q')) state.q=p.get('q');
  if(p.get('tab')) state.pendingTab=p.get('tab');
  if(p.get('cl')) state.pendingCluster=Number(p.get('cl'));
  if(p.get('person')) state.pendingPerson=p.get('person');
  if(p.get('search')) state.pendingSearch=1;
  if(p.get('method')) state.pendingMethod=1;
  if(p.get('present')) state.pendingPresent=1;
  if(p.get('acat')) state.assocCat=p.get('acat');
  if(p.get('work')) state.pendingWork=p.get('work');
}

function fitToGroup(members){
  const pts=[];
  members.forEach(a=>{ if(a.x!=null) pts.push(proj(a.x,a.y)); });
  if(!pts.length){
    members.forEach(a=>{
      if(!a.p) return;
      const key=[...pmap.keys()].find(k=>base(a.p)===k); if(!key) return;
      const f=pmap.get(key).f; const c=f.properties.center;
      if(c&&c.length===2) pts.push(proj(c[0],c[1]));
    });
  }
  if(!pts.length) return;
  let x0=Math.min(...pts.map(p=>p[0])), x1=Math.max(...pts.map(p=>p[0]));
  let y0=Math.min(...pts.map(p=>p[1])), y1=Math.max(...pts.map(p=>p[1]));
  const pad=70;
  x0-=pad; x1+=pad; y0-=pad; y1+=pad;
  let w=Math.max(300,x1-x0), h=Math.max(240,y1-y0);
  const box=svg.getBoundingClientRect(); const aspect=box.width/Math.max(1,box.height);
  if(w/h<aspect){ const nw=h*aspect; x0-=(nw-w)/2; w=nw; } else { const nh=w/aspect; y0-=(nh-h)/2; h=nh; }
  x0=Math.max(0,Math.min(fullBox.w-w,x0)); y0=Math.max(0,Math.min(fullBox.h-h,y0));
  viewRect={x:x0,y:y0,w:Math.min(w,fullBox.w),h:Math.min(h,fullBox.h)};
  const vs2=document.querySelector('#viewSel'); if(vs2) vs2.value='custom';
  drawMap();
}

function famNet(kind, g){
  const members=g.map(byQ).filter(Boolean);
  const relName = kind==='sisters'
    ? (members.find(a=>a.f)?.f || '父（名佚）')
    : (members.find(a=>a.sx)?.sx || '夫（名佚）');
  const label = kind==='sisters' ? '父' : '夫';
  const ns='http://www.w3.org/2000/svg';
  const W=330, rowH=25, H=Math.max(90, members.length*rowH+26);
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 '+W+' '+H); svg.setAttribute('class','famnet');
  const cy=H/2;
  const hub=document.createElementNS(ns,'circle');
  hub.setAttribute('cx',12); hub.setAttribute('cy',cy); hub.setAttribute('r',5); hub.setAttribute('class','hub');
  svg.append(hub);
  const ht=document.createElementNS(ns,'text');
  ht.setAttribute('x',24); ht.setAttribute('y',cy+4); ht.setAttribute('class','rel');
  ht.textContent=label+' '+relName; svg.append(ht);
  const hubP = A.find(x=>x.n===relName);
  if(hubP){
    hub.addEventListener('click',()=>openPerson(hubP));
    ht.addEventListener('click',()=>openPerson(hubP));
    ht.title='查看 '+relName;
  }
  members.forEach((a,i)=>{
    const y=18+i*rowH;
    const line=document.createElementNS(ns,'path');
    line.setAttribute('d','M17 '+cy+' C70 '+cy+', 70 '+y+', 128 '+y);
    line.setAttribute('class','edge'); line.setAttribute('fill','none');
    svg.append(line);
    const c=document.createElementNS(ns,'circle');
    c.setAttribute('cx',132); c.setAttribute('cy',y); c.setAttribute('r',4); c.setAttribute('class','node');
    svg.append(c);
    const t=document.createElementNS(ns,'text');
    t.setAttribute('x',142); t.setAttribute('y',y+4);
    t.textContent=a.n + (a.b||a.dd ? '　'+(a.b||'?')+'–'+(a.dd||'?') : '');
    t.title='查看 '+a.n;
    const go=()=>openPerson(a);
    c.addEventListener('click',go); t.addEventListener('click',go);
    svg.append(t);
  });
  return svg;
}

function openCluster(g){
  state.cluster=g.slice(); state.q=''; state.sel=null;
  const qi=document.querySelector('#q'); if(qi) qi.value='';
  [...document.querySelectorAll('.tabs button')].find(x=>x.dataset.tab==='clusters').click();
  renderClusters(); renderList(); drawMap();
  const members=g.map(byQ).filter(Boolean);
  const pts=members.filter(a=>a.x!=null).length;
  const box=el('div','card');
  const head=el('div','group-head');
  head.append(el('div','dyn', state.cl==='sisters'?'同父姊妹群':'同夫群'));
  head.append(el('h2','', members.length+' 人'));
  const provOnly = new Set(members.filter(a=>!a.x && a.p).map(a=>a.p)).size;
  head.append(el('p','', `同${state.cl==='sisters'?'父':'夫'} · ${pts} 人有坐标` + (provOnly? ` · ${provOnly} 省有虚圈示意` : ' · 其余无坐标')));
  box.append(head);
  box.append(famNet(state.cl, g));
  const list=el('div','member-list');
  members.forEach(a=>{
    const row=el('div','member'); row.tabIndex=0;
    row.append(el('div','mn',a.n));
    const yrs=(a.b||a.dd)?`${a.b||'?'}–${a.dd||'?'}`:'生卒未详';
    row.append(el('div','my',a.d+' · '+yrs));
    row.append(el('div','mp',(a.p||'籍贯未详').replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/,'')));
    const go=()=>openPerson(a);
    row.addEventListener('click',go);
    row.addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); go(); }});
    list.append(row);
  });
  box.append(list);
  const cls=el('button','close','×'); cls.title='关闭'; cls.addEventListener('click',closeCard);
  box.append(cls);
  const card=$('#card'); card.innerHTML=''; card.append(box); $('#detail').classList.add('on');
  if(innerWidth<=880) $('#sheetMask').classList.add('on');
  fitToGroup(members);
  if(innerWidth<=880) $('#detail').scrollIntoView({behavior:'smooth',block:'start'});
}

function renderWorks(){
  const box=$('#wlist'); if(!box) return;
  const fq = (state.dyn || state.prov || state.dec!=null || state.cluster) ? new Set(filtered().map(a=>a.q)) : null;
  const nq = norm(state.q);
  const list=WORKS.filter(w=>{
    if(state.wdyn && !w.authors.some(a=>a.d===state.wdyn)) return false;
    if(fq && !w.authors.some(a=>fq.has(a.q))) return false;
    if(nq){
      const hitT = w._n.includes(nq) || pyScore(state.q, WPY[w.q])>0;
      const hitA = w.authors.some(a=>{ const p=byQ(a.q); return p ? matchPerson(p, state.q) : false; });
      if(!hitT && !hitA) return false;
    }
    return true;
  });
  $('#wcount').textContent=list.length.toLocaleString()+' 部';
  $('#wn').textContent=WORKS.length;
  box.innerHTML='';
  list.slice(0,state.wvisible).forEach(w=>{
    const b=el('button','work'); b.type='button';
    if(state.selWork && state.selWork.q===w.q) b.setAttribute('aria-current','true');
    b.append(el('div','wt',w.t));
    const meta=el('div','wa');
    const d=w.authors[0]?.d||'';
    meta.append(el('i','dot '+(d==='明朝'?'d-ming':'d-qing')));
    meta.append(el('span','',w.authors.map(a=>a.n).join('、')));
    if((w.src||'wd')==='cbdb') meta.append(el('span','','· CBDB'));
    b.append(meta);
    b.addEventListener('click',()=>openWork(w));
    box.append(b);
  });
  if(list.length>state.wvisible){
    const more=el('button','more','加载更多（还有 '+(list.length-state.wvisible)+' 部）');
    more.style.cssText='border:1px solid var(--line);background:var(--white);padding:7px 10px;cursor:pointer;margin-top:8px';
    more.addEventListener('click',()=>{ state.wvisible+=300; renderWorks(); });
    box.append(more);
  }
  if(!list.length) box.append(el('div','more','没有符合条件的著作。'));
}

function openWork(w){
  state.selWork=w; state.sel=null;
  const card=$('#card');
  const frag=document.createDocumentFragment();
  const dyns=[...new Set(w.authors.map(a=>a.d))].join(' · ');
  frag.append(el('div','dyn','著作 · '+dyns));
  frag.append(el('h2','',w.t));
  const dl=el('dl');
  const addRow=(k,v,node)=>{ dl.append(el('dt','',k)); const dd=el('dd'); if(node) dd.append(node); else dd.textContent=v; dl.append(dd); };
  const abox=el('div');
  w.authors.forEach((a,i)=>{
    const p=byQ(a.q);
    const s=el('span','rel',a.n);
    s.title='查看 '+a.n;
    s.addEventListener('click',()=>{ const pa=byQ(a.q); if(pa) openPerson(pa); });
    abox.append(s);
    if(i<w.authors.length-1) abox.append(document.createTextNode('、'));
  });
  addRow('作者',null,abox);
  addRow('朝代',dyns);
  if(w.src==='cbdb'){
    addRow('来源','CBDB 著录 · 文本 ID '+w.q.slice(1)+(w.role==='unknown'?'（角色未詳）':'（撰著者）'));
  } else {
    addRow('Wikidata',null,(()=>{ const a=el('a','',' Wikidata ↗'); a.href='https://www.wikidata.org/wiki/'+w.q; a.target='_blank'; a.rel='noopener'; return a; })());
  }
  frag.append(dl);
  frag.append(el('div','desc', w.src==='cbdb' ? '此条来自 CBDB 的著述记录；角色未詳者按题名归入其著作，卷数、版本、刊年、藏地仍需回查原书。' : '作品与作者双向绑定：人物卡里的书名可点开，著作卡里的作者可点回。卷数、版本、刊年、藏地待补。'));
  const acts=el('div','acts');
  const cp=el('button','linkbtn','复制链接');
  cp.addEventListener('click',()=>copyText(location.origin+location.pathname+'#work='+encodeURIComponent(w.q), '链接已复制'));
  const cq=el('button','linkbtn','复制引文');
  cq.addEventListener('click',()=>copyText('明清女性著作数据库（v0.6，2026-12-09）· 著作「'+w.t+'」· 作者 '+w.authors.map(a=>a.n).join('、')+'。'+location.origin+location.pathname+'#work='+encodeURIComponent(w.q), '引文已复制'));
  const first=byQ(w.authors[0]?.q);
  if(first){ const b=el('button','linkbtn','查看作者'); b.addEventListener('click',()=>openPerson(first)); acts.append(b); }
  acts.append(cp, cq); frag.append(acts);
  card.innerHTML=''; card.append(frag);
  const cls=el('button','close','×'); cls.title='关闭'; cls.addEventListener('click',closeCard); card.append(cls);
  $('#detail').classList.add('on');
  if(innerWidth<=880) $('#sheetMask').classList.add('on');
  if(activeTab==='works') renderWorks(); else renderList();
  syncHash();
  if(innerWidth<=880) $('#detail').scrollIntoView({behavior:'smooth',block:'start'});
}

function closeCard(){
  state.sel=null; state.selWork=null; $('#card').innerHTML=''; $('#detail').classList.remove('on');
  $('#sheetMask').classList.remove('on');
  renderList(); drawMap();
}

/* ---------- keyboard ---------- */
document.addEventListener('keydown', e=>{
  if((e.key==='/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) ||
     ((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==='k')){ e.preventDefault(); openPalette(); return; }
  if(e.key.toLowerCase()==='f' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)){
    e.preventDefault(); togglePresent(); return;
  }
  if(e.key==='Escape'){
    if($('#palette').classList.contains('on')){ closePalette(); return; }
    if($('#stdModal').classList.contains('on')){ closeStd(); return; }
    if($('#methodModal').classList.contains('on')){ closeMethod(); return; }
    if(document.body.classList.contains('present')){ togglePresent(); return; }
    if(state.playYear!=null){ clearPlayback(false); return; }
    if(document.body.classList.contains('assoc-mode')){ [...document.querySelectorAll('.tabs button')].find(x=>x.dataset.tab==='people').click(); return; }
    if(state.cluster){ state.cluster=null; renderClusters(); renderList(); drawMap(); setView('all'); $('#viewSel').value='all'; }
    else if(state.q||state.prov||state.dyn||state.dec!=null){ resetFilters(); }
    else { closeCard(); }
  }
});

/* ---------- command palette ---------- */
let palItems = [], palIdx = 0;
function openPalette(){
  $('#palette').classList.add('on');
  document.body.classList.add('pal-open');
  $('#palette').setAttribute('aria-hidden','false');
  const q = $('#palQ'); q.value = ''; palRender(); q.focus();
}
function closePalette(){
  $('#palQ').blur();
  $('#palette').classList.remove('on');
  document.body.classList.remove('pal-open');
  $('#palette').setAttribute('aria-hidden','true');
}
function palRender(){
  const raw = $('#palQ').value.trim();
  const nq = norm(raw);
  const box = $('#palRes'); box.innerHTML = ''; palItems = []; palIdx = 0;
  const group = (label) => box.append(el('div','pal-group',label));
  const item = (html, meta, fn) => {
    const b = el('div','pal-item');
    const t = el('span','t'); t.innerHTML = html; b.append(t);
    if(meta) b.append(el('span','m',meta));
    b.addEventListener('click',()=>{ closePalette(); fn(); });
    b.addEventListener('mousemove',()=>{ palItems.forEach(x=>x.el.classList.remove('on')); b.classList.add('on'); palIdx = palItems.findIndex(x=>x.el===b); });
    box.append(b); palItems.push({el:b, fn});
  };
  let ps = [];
  if(nq){
    ps = A.map(a=>[a, scorePerson(a, raw)]).filter(x=>x[1]>0)
          .sort((u,v)=>v[1]-u[1] || u[0].n.localeCompare(v[0].n,'zh')).slice(0,6).map(x=>x[0]);
    if(!ps.length && raw.length>=2){
      ps = A.filter(a=>{ const nn = norm(a.n); return nn.length<=6 && edit1(nn,nq); }).slice(0,3);
    }
  } else {
    ps = ['王端淑','顾太清','吴藻','徐灿'].map(n=>A.find(a=>a.n===n)).filter(Boolean);
  }
  if(ps.length){
    group('人物');
    ps.forEach(a=>{
      const extra = [];
      if(nq && !norm(a.n).includes(nq)){
        if(a.z) extra.push('字 '+a.z); else if(a.no) extra.push('原标签 '+a.no);
      }
      item(hl(a.n, nq), (extra.length ? extra.join(' · ')+' · ' : '') + (a.p ? shortProv(a.p) : a.d), ()=>openPerson(a));
    });
  }
  let ws = [];
  if(nq){
    ws = WORKS.map(w=>[w, Math.max(w._n.includes(nq) ? (norm(w.t)===nq?100:norm(w.t).startsWith(nq)?80:60) : 0, pyScore(raw, WPY[w.q]))])
      .filter(x=>x[1]>0).sort((u,v)=>v[1]-u[1] || u[0].t.localeCompare(v[0].t,'zh')).slice(0,5).map(x=>x[0]);
  } else {
    ws = WORKS.slice(0,3);
  }
  if(ws.length){ group('著作'); ws.forEach(w=>item(hl(w.t, nq), w.authors.map(a=>a.n).join('、'), ()=>openWork(w))); }
  if(nq){
    const provs = [...pmap.values()].filter(v=>v.count>0 && norm(v.name).includes(nq)).sort((a,b)=>b.count-a.count).slice(0,4);
    if(provs.length){ group('省份'); provs.forEach(v=>item(escHtml(v.name), v.count+' 人', ()=>{
      state.prov=v.name; const ps2=$('#provSel'); if(ps2) ps2.value=v.name; renderProvChips(); renderList(); drawMap();
    })); }
    if(/^(明|清|明朝|清朝|明代|清代)$/.test(raw)){
      const dyn = /明/.test(raw) ? '明朝' : '清朝';
      group('筛选');
      item('只看'+escHtml(raw), dyn, ()=>{
        state.dyn=dyn;
        document.querySelectorAll('#dynChips .seg').forEach(x=>x.setAttribute('aria-pressed', x.dataset.dyn===dyn?'true':'false'));
        renderList(); drawMap();
      });
    }
  }
  if(!palItems.length){
    box.append(el('div','pal-empty','没有匹配的人物、著作或省份。试试：'));
    const sug = el('div','pal-sug');
    ['顾太清','常熟','天游阁集','gu taiqing'].forEach(t=>{
      const b = el('button','', t); b.type='button';
      b.addEventListener('click',()=>{ const q=$('#palQ'); q.value=t; q.focus(); palRender(); });
      sug.append(b);
    });
    box.append(sug);
  }
  if(palItems.length) palItems[0].el.classList.add('on');
}
document.addEventListener('DOMContentLoaded', ()=>{});
$('#palQ').addEventListener('input', palRender);
$('#palQ').addEventListener('keydown', e=>{
  if(!palItems.length) return;
  if(e.key==='ArrowDown' || e.key==='ArrowUp'){
    e.preventDefault();
    palItems[palIdx].el.classList.remove('on');
    palIdx = (palIdx + (e.key==='ArrowDown'?1:-1) + palItems.length) % palItems.length;
    palItems[palIdx].el.classList.add('on');
    palItems[palIdx].el.scrollIntoView({block:'nearest'});
  }
  if(e.key==='Enter'){ e.preventDefault(); const it=palItems[palIdx]; if(it){ closePalette(); it.fn(); } }
});
$('#palette').addEventListener('click', e=>{ if(e.target.id==='palette') closePalette(); });
$('#sheetMask').addEventListener('click', closeCard);

/* ---------- province / filters ---------- */
function selectProv(k){
  if(state.playYear!=null) clearPlayback(true);
  if(state.prov && base(state.prov)===k){ state.prov=''; }
  else { const v=pmap.get(k); state.prov=v.name; }
  renderProvChips(); renderList(); drawMap();
}
function renderProvChips(){
  const sel = $('#provSel'); if(!sel) return;
  const val = v => state.proxy ? v.countAll : v.count;
  const top = [...pmap.values()].filter(v=>val(v)>0).sort((a,b)=>val(b)-val(a));
  const cur = state.prov || '';
  sel.innerHTML = '';
  const o0 = document.createElement('option');
  o0.value = ''; o0.textContent = '全部省份（' + COV.prov.toLocaleString() + ' 人）';
  sel.append(o0);
  top.forEach(v=>{
    const o = document.createElement('option');
    o.value = v.name;
    o.textContent = v.name.replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/,'') + '（' + val(v) + '）';
    sel.append(o);
  });
  sel.value = cur;
}
$('#provSel').addEventListener('change', e=>{ if(state.playYear!=null) clearPlayback(true); state.prov = e.target.value; state.visible=250; renderList(); drawMap(); });

/* ---------- dynasty / decade chips ---------- */
document.querySelectorAll('#dynChips .seg').forEach(b=>{
  b.addEventListener('click',()=>{
    if(state.playYear!=null) clearPlayback(true);
    state.dyn = b.dataset.dyn; state.visible=250;
    document.querySelectorAll('#dynChips .seg').forEach(x=>x.setAttribute('aria-pressed', x===b?'true':'false'));
    renderList(); drawMap();
  });
});
const DECS = Array.from({length:54},(_,i)=>1390+i*10);
state.dec = null;
function renderDecChips(){
  const box = $('#decInfo'); if(!box) return;
  if(state.dec == null){ box.style.display = 'none'; box.innerHTML = ''; return; }
  box.style.display = 'block';
  box.innerHTML = '';
  box.append(document.createTextNode('生年： '));
  box.append(el('b','', state.dec + 's'));
  const x = el('button','','清除');
  x.addEventListener('click',()=>{ state.dec=null; renderDecChips(); renderList(); drawMap(); drawTL(); });
  box.append(x);
}
/* ---------- composition ---------- */
const REGIONS = [
  ['江浙', ['江苏省','浙江省','上海市']],
  ['皖赣', ['安徽省','江西省']],
  ['闽粤', ['福建省','广东省','广西壮族自治区','海南省']],
  ['华北', ['北京市','天津市','河北省','山西省','山东省','河南省','陕西省','甘肃省','宁夏回族自治区','内蒙古自治区','辽宁省','吉林省','黑龙江省']],
  ['华中', ['湖北省','湖南省']],
  ['西南', ['四川省','重庆市','云南省','贵州省','西藏自治区']],
  ['其他', ['新疆维吾尔自治区','青海省','台湾省','香港特别行政区','澳门特别行政区']]
];
const PROXY = ['father','spouse','cbdb_father','cbdb_spouse'];
function renderComp(){
  const rt=$('#regTable'); if(!rt) return;
  const base=A.filter(a=>(state.addInc || !a.ad) && (!state.cdyn || a.d===state.cdyn));
  const placedRows=base.filter(a=>a.p && (state.proxy || !PROXY.includes(a.gs||'')));
  const known=placedRows.length;
  const counts=REGIONS.map(([n,ps])=>[n, placedRows.filter(a=>ps.includes(a.p)).length]);
  const placed=counts.reduce((s,x)=>s+x[1],0);
  const max=Math.max(...counts.map(c=>c[1]),1);
  rt.innerHTML='<tr><th>区域</th><th>人数</th><th>占可知省份</th></tr>';
  counts.forEach(([n,v])=>{
    const pct=known?(v/known*100):0;
    rt.insertAdjacentHTML('beforeend','<tr><td>'+n+'<span class="rbar" style="width:'+(v/max*100).toFixed(1)+'%"></span></td><td class="num">'+v+'</td><td class="num">'+pct.toFixed(1)+'%</td></tr>');
  });
  if(known-placed>0) rt.insertAdjacentHTML('beforeend','<tr><td>未详</td><td class="num">'+(known-placed)+'</td><td class="num">—</td></tr>');
  $('#regLabel').textContent='区域占比 · 可知省份 '+known.toLocaleString()+' 人 / 全库 '+base.length.toLocaleString();
  const emap=new Map();
  base.forEach(a=>{
    const k = a.e ? a.e + '（有据）' : (a.ei ? a.ei + '（推定）' : null);
    if(k) emap.set(k,(emap.get(k)||0)+1);
  });
  const eknown=[...emap.values()].reduce((x,y)=>x+y,0);
  const et=$('#ethTable');
  et.innerHTML='<tr><th>民族</th><th>人数</th><th>占全库</th></tr>';
  [...emap.entries()].sort((a,b)=>b[1]-a[1]).forEach(([n,v])=>{
    et.insertAdjacentHTML('beforeend','<tr><td>'+n+'</td><td class="num">'+v+'</td><td class="num">'+(v/base.length*100).toFixed(1)+'%</td></tr>');
  });
  et.insertAdjacentHTML('beforeend','<tr><td>未详</td><td class="num">'+(base.length-eknown)+'</td><td class="num">'+((base.length-eknown)/base.length*100).toFixed(1)+'%</td></tr>');
}

/* ---------- clusters ---------- */
function renderClusters(){
  const wrap = $('#clusterList'); wrap.innerHTML='';
  if(state.cluster){
    const members = state.cluster.map(byQ).filter(Boolean);
    const pts = members.filter(a=>a.x!=null).length;
    const ban = el('div','note');
    ban.innerHTML = '<b>已选 '+members.length+' 人</b>，其中 '+pts+' 人有坐标、可在地图上加圈；其余请看下方名单。 ';
    const clr = el('span','rel','清除');
    clr.style.cursor='pointer'; clr.addEventListener('click',()=>{state.cluster=null; state.visible=250; renderClusters(); renderList(); drawMap(); setView('all'); $('#viewSel').value='all';});
    ban.append(clr);
    wrap.append(ban);
  }
  const groups = state.cl==='sisters' ? DATA.sisters : DATA.cowives;
  $('#cn').textContent = (DATA.sisters.length + DATA.cowives.length);
  groups.slice(0,80).forEach(g=>{
    const box = el('div','cluster');
    if(state.cluster && state.cluster.length===g.length && state.cluster.every(q=>g.includes(q))) box.classList.add('on');
    const hd = el('div','hd');
    const withPts = g.filter(q=>{const a=byQ(q); return a && a.x!=null;}).length;
    hd.append(el('span','', state.cl==='sisters'?'同父姊妹':'同夫'));
    hd.append(el('span','', g.length+' 人 · '+withPts+' 有坐标'));
    const names = el('div','names');
    g.forEach(q=>{ const a=byQ(q); if(a) names.append(document.createTextNode((names.textContent?'、':'')+a.n)); });
    box.append(hd,names);
    box.addEventListener('click',()=>{
      const same = state.cluster && state.cluster.length===g.length && state.cluster.every(q=>g.includes(q));
      if(same){ state.cluster=null; renderClusters(); renderList(); drawMap(); setView('all'); $('#viewSel').value='all'; }
      else { openCluster(g); }
    });
    wrap.append(box);
  });
}
const byQ = q => A.find(a=>a.q===q);

/* ---------- woman-woman association network (pilot) ---------- */
const ACAT_COLOR = {'友':'#2e7d74','唱和':'#a52a20','赠答':'#a9834a','合撰':'#587880','师承':'#8a6a9e','序跋':'#b3a48c','其他':'#94a3b8'};
const ACAT_ORDER = {'唱和':0,'友':1,'赠答':2,'合撰':3,'师承':4,'序跋':5,'其他':6};
function assocPairs(cat){
  const seen = new Set(), out = [];
  ASSOC.edges.forEach(e=>{
    if(cat!=='all' && e.cat!==cat) return;
    const k = [e.a,e.b].sort().join('|')+'|'+e.cat;
    if(seen.has(k)) return;
    seen.add(k); out.push(e);
  });
  return out;
}
function radialLayout(nodes, edges, w, h){
  const adj = new Map(nodes.map(q=>[q,[]]));
  edges.forEach(e=>{ if(adj.has(e.a)&&adj.has(e.b)){ adj.get(e.a).push(e.b); adj.get(e.b).push(e.a); } });
  const deg = q => (adj.get(q)||[]).length;
  const root = [...nodes].sort((a,b)=>deg(b)-deg(a))[0] || nodes[0];
  const parent = new Map([[root,null]]), level = new Map([[root,0]]), order=[root];
  for(let i=0;i<order.length;i++){
    const x=order[i];
    for(const y of adj.get(x)||[]) if(!parent.has(y)){ parent.set(y,x); level.set(y,level.get(x)+1); order.push(y); }
  }
  const children = new Map(nodes.map(q=>[q,[]]));
  nodes.forEach(q=>{ const p=parent.get(q); if(p) children.get(p).push(q); });
  const leaves = new Map();
  const count = q => { let n = children.get(q).length ? 0 : 1; (children.get(q)||[]).forEach(c=>{ n += count(c); }); leaves.set(q,Math.max(1,n)); return Math.max(1,n); };
  count(root);
  const maxL = Math.max(1, ...nodes.map(q=>level.get(q)||0));
  const cx=w/2, cy=h/2, pad=44;
  const rx=Math.max(90,w/2-pad), ry=Math.max(90,h/2-pad);
  const pos = new Map();
  const place = (q,a0,a1) => {
    const lv=level.get(q)||0, ratio=Math.pow(lv/maxL,.62), mid=(a0+a1)/2;
    pos.set(q,{x:cx+Math.cos(mid)*rx*ratio, y:cy+Math.sin(mid)*ry*ratio});
    const cs=children.get(q)||[];
    let total=0; cs.forEach(c=>{ total += leaves.get(c)||1; });
    let a=a0;
    cs.forEach(c=>{
      const span=(a1-a0)*(leaves.get(c)||1)/Math.max(1,total);
      place(c,a,a+span); a+=span;
    });
  };
  place(root,-Math.PI/2,3*Math.PI/2);
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  nodes.forEach(q=>{ const p=pos.get(q); x0=Math.min(x0,p.x); x1=Math.max(x1,p.x); y0=Math.min(y0,p.y); y1=Math.max(y1,p.y); });
  const sc=Math.min((w-pad*2)/Math.max(1,x1-x0),(h-pad*2)/Math.max(1,y1-y0));
  nodes.forEach(q=>{
    const p=pos.get(q);
    p.x=pad+(p.x-x0)*sc+((w-pad*2)-(x1-x0)*sc)/2;
    p.y=pad+(p.y-y0)*sc+((h-pad*2)-(y1-y0)*sc)/2;
  });
  return pos;
}
function assocComponents(pairs){
  const adj = new Map();
  pairs.forEach(e=>{
    if(!adj.has(e.a)) adj.set(e.a,new Set());
    if(!adj.has(e.b)) adj.set(e.b,new Set());
    adj.get(e.a).add(e.b); adj.get(e.b).add(e.a);
  });
  const seen = new Set(), comps = [];
  for(const n of adj.keys()){
    if(seen.has(n)) continue;
    const st=[n], nodes=[]; seen.add(n);
    while(st.length){
      const x=st.pop(); nodes.push(x);
      for(const y of adj.get(x)) if(!seen.has(y)){ seen.add(y); st.push(y); }
    }
    const set = new Set(nodes);
    comps.push({nodes, edges:pairs.filter(e=>set.has(e.a)&&set.has(e.b))});
  }
  comps.sort((a,b)=>b.nodes.length-a.nodes.length);
  return comps;
}
function miniLayout(nodes, edges, w, h){
  const n = nodes.length, pos = new Map();
  if(n===1){ pos.set(nodes[0],{x:w/2,y:h/2}); return pos; }
  if(n===2){
    pos.set(nodes[0],{x:w*.32,y:h*.55});
    pos.set(nodes[1],{x:w*.68,y:h*.55});
    return pos;
  }
  if(n===3){
    pos.set(nodes[0],{x:w*.5,y:h*.26});
    pos.set(nodes[1],{x:w*.24,y:h*.76});
    pos.set(nodes[2],{x:w*.76,y:h*.76});
    return pos;
  }
  return radialLayout(nodes,edges,w,h);
}
function renderAssoc(){
  if(!document.body.classList.contains('assoc-mode')) return;
  const svg = $('#assocNet'); if(!svg) return;
  const NS = 'http://www.w3.org/2000/svg';
  const cat = state.assocCat || 'all';
  document.querySelectorAll('#assocCats .chip').forEach(x=>x.setAttribute('aria-pressed', x.dataset.acat===cat?'true':'false'));
  const comps = assocComponents(assocPairs(cat));
  const draw = cat==='all' ? comps.slice(0,1) : (comps.length<=9 ? comps : comps.slice(0,1));
  const edges = draw.flatMap(c=>c.edges);
  const nodes = [...new Set(draw.flatMap(c=>c.nodes))];
  const w = Math.max(320, svg.parentElement.clientWidth), h = Math.max(260, svg.parentElement.clientHeight);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = '';
  const pos = new Map();
  if(draw.length<=1){
    if(draw[0]) radialLayout(draw[0].nodes, draw[0].edges, w, h).forEach((p,q)=>pos.set(q,p));
  } else {
    const cols = draw.length<=4 ? 2 : 3, rows = Math.ceil(draw.length/cols);
    const cw = w/cols, ch = h/rows;
    draw.forEach((comp,i)=>{
      const ox=(i%cols)*cw, oy=Math.floor(i/cols)*ch;
      miniLayout(comp.nodes, comp.edges, cw-20, ch-20).forEach((p,q)=>pos.set(q,{x:ox+10+p.x, y:oy+10+p.y}));
    });
  }
  const deg = new Map();
  edges.forEach(e=>{ deg.set(e.a,(deg.get(e.a)||0)+1); deg.set(e.b,(deg.get(e.b)||0)+1); });
  const gE = document.createElementNS(NS,'g'), gN = document.createElementNS(NS,'g'), gL = document.createElementNS(NS,'g');
  const nameOf = q => (byQ(q)||{}).n || q;
  edges.forEach(e=>{
    const pa=pos.get(e.a), pb=pos.get(e.b); if(!pa||!pb) return;
    const line=document.createElementNS(NS,'line');
    line.setAttribute('x1',pa.x); line.setAttribute('y1',pa.y);
    line.setAttribute('x2',pb.x); line.setAttribute('y2',pb.y);
    line.setAttribute('stroke', ACAT_COLOR[e.cat] || '#94a3b8');
    line.setAttribute('class','aedge');
    const t=document.createElementNS(NS,'title');
    t.textContent = nameOf(e.a)+' — '+nameOf(e.b)+' · '+e.cat+(e.rel?'（'+e.rel+'）':'')+(e.y?' · '+e.y:'');
    line.append(t); gE.append(line);
  });
  const labelAll = draw.length>1;
  const top = [...nodes].sort((a,b)=>(deg.get(b)||0)-(deg.get(a)||0)).slice(0,12);
  nodes.forEach(q=>{
    const p=pos.get(q), a=byQ(q); if(!p) return;
    const r=Math.min(12, 4.2+Math.sqrt(deg.get(q)||1)*1.7);
    const c=document.createElementNS(NS,'circle');
    c.setAttribute('cx',p.x); c.setAttribute('cy',p.y); c.setAttribute('r',r);
    c.setAttribute('fill', a && a.d==='明朝' ? '#a52a20' : '#587880');
    c.setAttribute('class','anode');
    const t=document.createElementNS(NS,'title'); t.textContent=(a?a.n:q)+' · '+(deg.get(q)||0)+' 条关系';
    c.append(t);
    c.addEventListener('click',()=>{ if(a) openPerson(a); });
    gN.append(c);
    if(labelAll || top.includes(q)){
      const tx=document.createElementNS(NS,'text');
      tx.setAttribute('x',p.x+r+3); tx.setAttribute('y',p.y+3.2);
      tx.setAttribute('class','alabel'); tx.textContent=a?a.n:q;
      gL.append(tx);
    }
  });
  svg.append(gE,gN,gL);
  const meta=$('#assocMeta');
  if(meta){
    const extra = cat==='all' ? ' · 全库 '+(ASSOC.stats.pairs||0)+' 对'
      : (comps.length>draw.length ? ' · 另有 '+(comps.length-draw.length)+' 组' : ' · '+comps.length+' 组');
    meta.textContent = nodes.length+' 人 · '+edges.length+' 条'+extra;
  }
  const sum=$('#assocSum'), cats=ASSOC.stats.cats||{};
  if(sum) sum.textContent = '友 '+(cats['友']||0)+' · 唱和 '+(cats['唱和']||0)+' · 序跋 '+(cats['序跋']||0)+' · 赠答 '+(cats['赠答']||0);
  const list=$('#assocList'); if(!list) return;
  list.innerHTML='';
  const rows=assocPairs(cat).sort((x,y)=>ACAT_ORDER[x.cat]-ACAT_ORDER[y.cat] || nameOf(x.a).localeCompare(nameOf(y.a),'zh'));
  const shown=$('#assocShown'); if(shown) shown.textContent = (cat==='all'?'全部':'只看'+cat)+' '+rows.length+' 对';
  if(!rows.length){ list.append(el('div','assoc-empty','这一类暂时没有女—女记录。')); return; }
  rows.slice(0,60).forEach(e=>{
    const A1=byQ(e.a), B1=byQ(e.b); if(!A1||!B1) return;
    const b=el('button','arow'); b.type='button'; b.title=e.rel+(e.y?' · '+e.y:'');
    const line=el('div','an'); line.innerHTML='<b>'+escHtml(A1.n)+'</b> ↔ <b>'+escHtml(B1.n)+'</b>';
    b.append(line, el('span','ac',e.cat));
    b.append(el('div','am', e.rel+(e.y?' · '+e.y:'')));
    b.addEventListener('click',()=>openPerson(A1));
    list.append(b);
  });
}
/* ---------- coverage bars ---------- */
function renderCov(){
  const rows = [
    ['夫', COV.spouse], ['父', COV.father], ['生年', COV.birth], ['卒年', COV.death],
    ['省份', COV.prov], ['本人坐标', COV.precise], ['含推定', COV.points], ['作品', COV.works]
  ];
  const box = $('#covBars'); if(!box) return;
  box.innerHTML='';
  rows.forEach(([k,v])=>{
    const b=el('div','bar');
    b.append(el('span','',k));
    const tr=el('div','track'); const f=el('i','fill');
    f.style.width = (v/COV.total*100).toFixed(1)+'%'; tr.append(f); b.append(tr);
    b.append(el('span','v', v.toLocaleString()));
    box.append(b);
  });
}

/* ---------- timeline ---------- */
function drawTL(){
  const svgT = $('#tl');
  const r = svgT.getBoundingClientRect(); const w=Math.max(320,r.width), h=Math.max(70,r.height);
  svgT.setAttribute('viewBox',`0 0 ${w} ${h}`);
  svgT.innerHTML='';
  const bins=new Map();
  A.forEach(a=>{ if(a.b!=null && a.b>=1390 && a.b<1930){ const d=Math.floor(a.b/10)*10; bins.set(d,(bins.get(d)||0)+1);} });
  const max=Math.max(...bins.values());
  const left=34,right=12,top=16,bottom=20;
  const bw=(w-left-right)/54;
  for(let i=0;i<54;i++){
    const d=1390+i*10; const n=bins.get(d)||0;
    const bh=(h-top-bottom)*n/max;
    const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
    rect.setAttribute('x',left+i*bw); rect.setAttribute('y',h-bottom-bh);
    rect.setAttribute('width',Math.max(1,bw-1.2)); rect.setAttribute('height',bh);
    rect.setAttribute('rx','2');
    rect.setAttribute('class','tlbar'+(state.dec===d?' on':'')+(state.playYear!=null && d<state.playYear?' past':''));
    rect.addEventListener('click',()=>{
      if(state.playYear!=null) clearPlayback(true);
      state.dec = state.dec===d?null:d; state.visible=250;
      renderDecChips(); renderList(); drawMap(); drawTL();
    });
    const ttl=document.createElementNS('http://www.w3.org/2000/svg','title');
    ttl.textContent=`${d}s · ${n} 人`; rect.append(ttl);
    svgT.append(rect);
    if(i%5===0){
      const t=document.createElementNS('http://www.w3.org/2000/svg','text');
      t.setAttribute('x',left+i*bw); t.setAttribute('y',h-6); t.setAttribute('class','tlaxis');
      t.textContent=d; svgT.append(t);
    }
  }
  const cap=document.querySelector('.tltitle');
  if(cap){
    cap.textContent = state.playYear!=null
      ? '至 '+state.playYear+' 年 · 累计 '+filtered().length.toLocaleString()+' 人'
      : '生年 · '+binSum(bins)+' 人';
    cap.title = '十年一格，点击筛选；▶ 播放 1390–1930';
  }
}
const binSum = m => [...m.values()].reduce((a,b)=>a+b,0);

/* ---------- playback ---------- */
let playTimer = null;
function clearPlayback(silent){
  clearInterval(playTimer); playTimer = null;
  state.playing = false; state.playYear = null;
  const yb = $('#yearbig'); if(yb){ yb.classList.remove('on'); yb.innerHTML=''; }
  const btn = $('#tlPlay'); if(btn) btn.textContent = '▶ 播放';
  if(!silent){ renderList(); drawMap(); drawTL(); }
}
function setPlayYear(y){
  state.playYear = y;
  const yb = $('#yearbig');
  const n = filtered().length;
  yb.classList.add('on');
  yb.innerHTML = '<b>'+y+'</b><span>累计 '+n.toLocaleString()+' 人</span>';
  renderList(); drawMap(); drawTL();
}
function startPlay(){
  clearInterval(playTimer); playTimer = null;
  state.playing = true;
  state.dec = null; renderDecChips();
  const btn = $('#tlPlay'); if(btn) btn.textContent = '⏸ 暂停';
  if(state.playYear==null || state.playYear>=1930) state.playYear = 1400;
  setPlayYear(state.playYear);
  playTimer = setInterval(()=>{
    if(state.playYear>=1930){
      clearInterval(playTimer); playTimer = null; state.playing = false;
      if(btn) btn.textContent = '↺ 重播';
      renderList(); drawMap(); drawTL();
      return;
    }
    setPlayYear(state.playYear+10);
  }, 220);
}
$('#tlPlay').addEventListener('click', ()=>{
  if(state.playing){
    clearInterval(playTimer); playTimer = null; state.playing = false;
    $('#tlPlay').textContent = '▶ 继续';
    renderList(); drawMap(); drawTL();
  } else if(state.playYear!=null && state.playYear<1930){
    startPlay();
  } else {
    if(state.playYear!=null) state.playYear = null;
    startPlay();
  }
});

/* ---------- tabs / controls ---------- */
let activeTab='people';
document.querySelectorAll('.tabs button').forEach(b=>{
  b.addEventListener('click',()=>{
    activeTab=b.dataset.tab; closeCard();
    document.body.classList.toggle('assoc-mode', activeTab==='assoc');
    document.querySelectorAll('.tabs button').forEach(x=>x.setAttribute('aria-selected', x===b?'true':'false'));
    document.querySelectorAll('.pane').forEach(p=>p.classList.remove('on'));
    $('#pane-'+b.dataset.tab).classList.add('on');
    if(b.dataset.tab==='clusters') renderClusters();
    if(b.dataset.tab==='works') renderWorks();
    if(b.dataset.tab==='comp') renderComp();
    if(b.dataset.tab==='assoc') renderAssoc();
  });
});
document.querySelectorAll('#assocCats .chip').forEach(b=>{
  b.addEventListener('click',()=>{
    state.assocCat=b.dataset.acat;
    document.querySelectorAll('#assocCats .chip').forEach(x=>x.setAttribute('aria-pressed', x===b?'true':'false'));
    renderAssoc();
  });
});
document.querySelectorAll('#compInc .seg').forEach(b=>{
  b.addEventListener('click',()=>{
    state.addInc = b.dataset.inc==='1';
    document.querySelectorAll('#compInc .seg').forEach(x=>x.setAttribute('aria-pressed', x===b?'true':'false'));
    renderComp();
  });
});
document.querySelectorAll('#compDyn .seg').forEach(b=>{
  b.addEventListener('click',()=>{
    state.cdyn=b.dataset.cdyn;
    document.querySelectorAll('#compDyn .seg').forEach(x=>x.setAttribute('aria-pressed', x===b?'true':'false'));
    renderComp();
  });
});
document.querySelectorAll('#wdynChips .chip').forEach(b=>{
  b.addEventListener('click',()=>{
    state.wdyn=b.dataset.wdyn; state.wvisible=300;
    document.querySelectorAll('#wdynChips .chip').forEach(x=>x.setAttribute('aria-pressed', x===b?'true':'false'));
    renderWorks();
  });
});
document.querySelectorAll('[data-cl]').forEach(b=>{
  b.addEventListener('click',()=>{
    state.cl=b.dataset.cl; state.cluster=null;
    document.querySelectorAll('[data-cl]').forEach(x=>x.setAttribute('aria-pressed', x===b?'true':'false'));
    renderClusters(); drawMap();
  });
});
$('#btnSearch').addEventListener('click', openPalette);
$('#btnLabels').addEventListener('click',e=>{ state.showLabels=!state.showLabels; e.currentTarget.setAttribute('aria-pressed',state.showLabels); drawMap(); });
$('#btnPoints').addEventListener('click',e=>{ state.showPoints=!state.showPoints; e.currentTarget.setAttribute('aria-pressed',state.showPoints); drawMap(); });
$('#btnProxy').addEventListener('click',e=>{ state.proxy=!state.proxy; e.currentTarget.setAttribute('aria-pressed',state.proxy); renderProvChips(); renderList(); drawMap(); if(activeTab==='comp') renderComp(); });

function renderLegend(){
  const box = $('#swatches'); if(!box) return;
  const labels = ['0','1–3','4–7','8–15','16–31','32+'];
  box.innerHTML = '';
  RAMP.forEach((c,i)=>{ const s = el('i'); s.style.background = c; s.title = labels[i]; box.append(s); });
  let lab = document.querySelector('.sw-labels');
  if(!lab){ lab = el('div','sw-labels'); box.after(lab); }
  lab.innerHTML = '';
  labels.forEach(t=>lab.append(el('span','',t)));
}

/* ---------- colophon ---------- */
function renderKpis(){
  const box = $('#colophon'); if(!box) return;
  box.innerHTML = '<span><b>' + COV.total.toLocaleString() + '</b> 人</span>' +
                  '<span><b>' + COV.points.toLocaleString() + '</b> 坐标</span>' +
                  '<span><b>' + WORKS.length.toLocaleString() + '</b> 部</span>' +
                  '<button id="btnMethod" class="methodbtn" type="button">方法与来源</button>';
  const mb = document.getElementById('btnMethod');
  if(mb) mb.addEventListener('click', openMethod);
}
function renderGaps(){
  const box = $('#gaps'); if(!box) return;
  const pct = v => Math.round(v/COV.total*100) + '%';
  box.innerHTML = '<b>' + pct(COV.birth) + '</b> 有生年<span class="sep">·</span>' +
                  '<b>' + pct(COV.death) + '</b> 有卒年<span class="sep">·</span>' +
                  '<b>' + pct(COV.works) + '</b> 有作品<span class="sep">·</span>' +
                  '<b>' + COV.points.toLocaleString() + '</b> 有坐标（含推定）';
}

/* ---------- empty examples ---------- */
function renderExamples(){
  const box=$('#examples'); if(!box) return;
  [['王端淑','王端淑'],['顾太清','顾太清'],['江苏',''],['清朝','']].forEach(([label,q])=>{
    const b=el('button','',label);
    b.addEventListener('click',()=>{
      if(q){ state.q=q; }
      else if(label==='江苏'){ state.prov='江苏省'; renderProvChips(); }
      else { state.dyn='清朝'; document.querySelectorAll('#dynChips .seg').forEach(x=>x.setAttribute('aria-pressed', x.dataset.dyn==='清朝'?'true':'false')); }
      renderList(); drawMap();
    });
    box.append(b);
  });
}

/* ---------- init ---------- */
const mu = $('#methodUrl'); if(mu) mu.textContent = location.origin + location.pathname;
readHash(); renderExamples(); renderKpis(); renderGaps(); renderLegend(); renderProvChips(); renderDecChips(); renderList(); renderClusters(); renderWorks(); renderComp(); renderCov();
drawMap(); drawTL();
if(state.pendingSearch) openPalette();
if(state.pendingMethod) openMethod();
if(state.pendingPresent) togglePresent();
if(state.pendingPerson){
  const p = A.find(x=>x.n===state.pendingPerson) || A.find(x=>norm(x.n)===norm(state.pendingPerson));
  if(p) openPerson(p);
}
if(state.pendingWork){ const w=WORK.get(state.pendingWork); if(w){ [...document.querySelectorAll('.tabs button')].find(b=>b.dataset.tab==='works').click(); openWork(w); } }
if(state.pendingTab){
  const tb=[...document.querySelectorAll('.tabs button')].find(b=>b.dataset.tab===state.pendingTab);
  if(tb) tb.click();
  if(state.pendingTab==='clusters' && Number.isFinite(state.pendingCluster)){
    const gs = state.cl==='sisters' ? DATA.sisters : DATA.cowives;
    if(gs[state.pendingCluster]) openCluster(gs[state.pendingCluster]);
  }
}
let rt; addEventListener('resize',()=>{ clearTimeout(rt); rt=setTimeout(()=>{drawMap();drawTL(); if(document.body.classList.contains('assoc-mode')) renderAssoc();},150); });

{ const _boot = document.getElementById('boot'); if (_boot) _boot.hidden = true; }
