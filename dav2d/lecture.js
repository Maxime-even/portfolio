(() => {
  const film = document.querySelector('#concert');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function respectMotion() {
    if (reduce.matches) {
      film.autoplay = false;
      film.pause();
    }
  }
  respectMotion();
  reduce.addEventListener?.('change', respectMotion);

  // One entry per H.264 macroblock in raster order:
  // [coefficient bits, [x, y, width, height, mvX, mvY][], MVD bits, skip count].
  // A negative count identifies intra prediction. Distances are in luma pixels.
  const data = JSON.parse(document.querySelector('#partitions').textContent);
  const target = document.querySelector('.current');
  const overview = document.querySelector('.locator');
  const panels = [...document.querySelectorAll('.sample')];
  const label = document.querySelector('#measure');
  const cost = document.querySelector('#cost');
  const bar = document.querySelector('#bar');
  const breakdown = document.querySelector('#breakdown');
  const viewport = overview.querySelector('span');
  const W = 1280, H = 720, size = 112;
  const orange = '#ff9c45', sky = '#96d7ff';
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const bits = n => n + (n > 1 ? ' bits' : ' bit');
  const blockAt = (x,y) => Math.floor(x/16) + Math.floor(y/16) * (W/16);
  let left, top, index, active;
  function origin(x, y) {
    left = clamp(Math.round(x), 0, W-size);
    top = clamp(Math.round(y), 0, H-size);
  }
  function select(x, y) {
    x = clamp(Math.floor(x), 0, W-1);
    y = clamp(Math.floor(y), 0, H-1);
    index = blockAt(x, y);
    active = data[index][1].find(([a,b,w,h]) => x>=a && x<a+w && y>=b && y<b+h);
  }
  function home() {
    origin(768,384);
    select(789,405);
    update();
  }
  function show(x,y) {
    origin(x-size/2, y-size/2);
    select(x,y);
    update();
  }
  // Keep the same framing on each panel unless the predictor lies outside it.
  function fit(start, parts, axis, extent) {
    const far = Math.max(...parts.map(p => p[axis]+p[axis+2]+p[axis+4]));
    const near = Math.min(...parts.map(p => p[axis]+p[axis+4]));
    return clamp(clamp(start, Math.ceil(far-size), Math.floor(near)), 0, extent-size);
  }
  function draw(panel, viewX, viewY, parts, intra) {
    const img = panel.querySelector('img');
    img.style.left = -100*viewX/size + '%';
    img.style.top = -100*viewY/size + '%';
    const canvas = panel.querySelector('canvas');
    const width = panel.getBoundingClientRect().width;
    if (!width) return;
    const px = size/width;
    const side = Math.round(width*Math.max(2,devicePixelRatio));
    if (canvas.width!==side) canvas.width = canvas.height = side;
    const c = canvas.getContext('2d');
    c.setTransform(side/size,0,0,side/size,0,0);
    c.clearRect(0,0,size,size);
    const ref = panel.classList.contains('prev');
    if (ref && intra) return;
    if (panel === target) {
      c.beginPath();
      for (let y=top-top%16; y<top+size; y+=16) {
        for (let x=left-left%16; x<left+size; x+=16) {
          for (const [a,b,w,h] of data[blockAt(x,y)][1]) c.rect(a-left,b-top,w,h);
        }
      }
      c.strokeStyle = 'rgba(255,255,255,.55)';
      c.lineWidth = .58*px;
      c.stroke();
    }
    function outline(p, color, weight) {
      const [x,y,w,h,dx,dy] = p;
      const a = x-viewX+(ref?dx:0), b = y-viewY+(ref?dy:0);
      // The motion-compensated reference can extend into the padded frame edge.
      const pad = px*weight/2;
      const x0 = Math.max(a,pad), y0 = Math.max(b,pad);
      const x1 = Math.min(a+w,size-pad), y1 = Math.min(b+h,size-pad);
      if (x1<=x0 || y1<=y0) return;
      c.beginPath();
      c.rect(x0,y0,x1-x0,y1-y0);
      c.lineWidth = (weight+.75)*px;
      c.strokeStyle = '#090f108c';
      c.stroke();
      c.lineWidth = weight*px;
      c.strokeStyle = color;
      c.stroke();
    }
    for (const p of parts) if (p!==active) outline(p,sky,1);
    outline(active,orange,1.35);
  }
  function update() {
    const [coeff,parts,mvd,skip] = data[index];
    const rx = fit(left,parts,0,W), ry = fit(top,parts,1,H);
    draw(panels[0],rx,ry,parts,skip<0);
    draw(panels[1],left,top,parts,false);
    draw(panels[2],left,top,parts,false);
    viewport.style.left = 100*left/W+'%';
    viewport.style.top = 100*top/H+'%';
    let total = coeff + mvd, note;
    if (skip>0) {
      // mb_skip_run belongs to the whole run. Do not invent a separate MV fee.
      total = 2*Math.floor(Math.log2(skip+1))+1;
      label.textContent = 'Mode skip';
      cost.textContent = bits(total)+' pour '+skip+(skip>1?' blocs':' bloc');
      note = skip === 1
        ? 'Ici, '+bits(total)+' suffisent pour dire au décodeur de garder ce bloc tel qu’il l’a prédit.'
        : 'Ici, la prédiction suffit pour '+skip+' blocs d’affilée. L’encodeur envoie juste le nombre '+skip+', codé sur '+bits(total)+'.';
    } else if (skip<0) {
      label.textContent = 'Résidu seul';
      cost.textContent = coeff ? bits(coeff) : 'Aucune correction';
      note = 'Prédiction dans l’image courante, sans vecteur de mouvement.';
    } else {
      label.textContent = 'Résidu + MV';
      cost.textContent = bits(coeff)+' + '+bits(mvd)+' = '+bits(total);
      note = '';
    }
    bar.style.width = 100*total/6144+'%';
    bar.style.minWidth = total ? '1px' : '0';
    breakdown.textContent = note;
    const [x,y,w,h,dx,dy] = active;
    const position = 'Sélection en ('+x+', '+y+'), '+w+' sur '+h+' pixels.';
    const motion = skip<0?'':(' Mouvement de '+dx+' et '+dy+' pixels.');
    target.setAttribute('aria-label',position+motion+' '+label.textContent+' '+cost.textContent+'. '+note);
  }
  for (const element of [target,overview]) {
    const wide = element===overview;
    let drag;
    function coords(e) {
      const r = element.getBoundingClientRect();
      return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];
    }
    function point(e) {
      const [x,y] = coords(e);
      if (wide) show(x*W,y*H);
      else {
        select(left+clamp(x*size,0,size-.01),top+clamp(y*size,0,size-.01));
        const [u,v] = active;
        const a=u-u%16, b=v-v%16;
        origin(clamp(left,a+16-size,a),clamp(top,b+16-size,b));
        update();
      }
    }
    element.addEventListener('pointerdown', e => {
      if (e.button!==0 || !e.isPrimary) return;
      element.setPointerCapture(e.pointerId);
      drag = {x:e.clientX,y:e.clientY,left,top,id:e.pointerId,moved:false};
      if (wide) point(e);
    });
    element.addEventListener('pointermove', e => {
      if (!drag || drag.id!==e.pointerId) return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      if (!drag.moved && Math.hypot(dx,dy)<3) return;
      drag.moved = true;
      if (wide) return point(e);
      const scale = size/element.getBoundingClientRect().width;
      origin(drag.left-dx*scale,drag.top-dy*scale);
      select(left+size/2,top+size/2);
      update();
    });
    element.addEventListener('pointerup', e => {
      if (drag?.id!==e.pointerId) return;
      if (!drag.moved && !wide) point(e);
      drag = null;
    });
    element.addEventListener('lostpointercapture', () => {drag=null;});
    element.addEventListener('click', e => { if (!e.detail) home(); });
    element.addEventListener('keydown', e => {
      if (e.key==='Home') { e.preventDefault(); home(); return; }
      const dir = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if (!dir) return;
      e.preventDefault();
      const [dx,dy] = dir, [x,y,w,h] = active;
      if (wide || e.shiftKey) {
        show(x+w/2+dx*size/2,y+h/2+dy*size/2);
      } else {
        select(x+w/2+dx*(w/2+.5), y+h/2+dy*(h/2+.5));
        const [u,v] = active;
        const a=u-u%16, b=v-v%16;
        origin(clamp(left,a+20-size,a-4),clamp(top,b+20-size,b-4));
        update();
      }
    });
  }
  window.addEventListener('resize',update);
  home();
})();

// Édition temporaire de l’article. Aucun brouillon ne quitte le navigateur.
(() => {
  const blocks = [...document.querySelectorAll('article > :is(h1,h2,h3,p)')];
  if (!blocks.length) return;
  const original = blocks.map(el => el.cloneNode(true));
  const key = 'portfolio:dav2d:brouillon:1';
  let changes = {}, editing = false, failed = false;
  try { changes = JSON.parse(localStorage.getItem(key)) || {}; }
  catch { failed = true; }
  const style = document.createElement('style');
  style.textContent = `
    #redaction {position:fixed;bottom:12px;right:12px;z-index:100;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;max-width:calc(100vw - 24px);background:#191c1b;color:#e3e3da;border:1px solid #525b57;border-radius:6px;padding:4px;font:13px/1.35 system-ui}
    #redaction button {cursor:pointer;background:transparent;color:inherit;border:0;border-radius:3px;padding:6px 9px;font:inherit}
    #redaction button:hover,#redaction button:focus-visible {background:#35423f}
    #redaction button:first-child {color:#ace1d1}
    #redaction span {padding:0 6px}
    article > [contenteditable] {cursor:text;white-space:pre-wrap;overflow-wrap:anywhere;scroll-margin-block:7rem}
    article > [contenteditable]:hover {outline:1px dashed #647972;outline-offset:4px}
    article > [contenteditable]:focus {outline:1px solid #a0cabf;outline-offset:4px}
    article > [contenteditable] a {pointer-events:none}
    body.redaction {padding-bottom:8rem}
    @media print {#redaction {display:none}}
  `;
  document.head.append(style);
  const bar = document.createElement('div');
  bar.id = 'redaction';
  bar.innerHTML = '<button>Modifier le texte</button><span role="status" hidden></span><button hidden>Exporter</button><button hidden>Réinitialiser</button>';
  document.body.append(bar);
  const [toggle,status,download,reset] = bar.children;
  function refresh() {
    toggle.textContent = editing ? 'Terminer' : Object.keys(changes).length ? 'Reprendre le brouillon' : 'Modifier le texte';
    status.textContent = failed ? 'Sauvegarde impossible · exportez' : Object.keys(changes).length ? 'Enregistré sur cet appareil' : 'Brouillon local';
  }
  function save() {
    try { localStorage.setItem(key,JSON.stringify(changes)); failed=false; }
    catch { failed=true; }
    refresh();
  }
  function edit(on) {
    editing=on;
    document.body.classList.toggle('redaction',on);
    status.hidden=download.hidden=reset.hidden=!on;
    blocks.forEach((el,i)=>{
      el.replaceChildren(...original[i].cloneNode(true).childNodes);
      if (on) {
        const draft=changes[i];
        if (draft && draft.before===original[i].textContent) el.textContent=draft.after;
        try { el.contentEditable='plaintext-only'; } catch { el.contentEditable='true'; }
        if (!el.isContentEditable) el.contentEditable='true';
      } else el.removeAttribute('contenteditable');
    });
    refresh();
  }
  blocks.forEach((el,i)=>{
    el.addEventListener('input',()=>{
      const before=original[i].textContent, after=el.innerText;
      if (before===after) delete changes[i];
      else changes[i]={before,after};
      save();
    });
    el.addEventListener('click',e=>{
      if (editing || e.target.closest('a') || !getSelection().isCollapsed) return;
      edit(true);
      el.focus({preventScroll:true});
      const pos=document.caretPositionFromPoint?.(e.clientX,e.clientY);
      const range=pos ? null : document.caretRangeFromPoint?.(e.clientX,e.clientY);
      const node=pos?.offsetNode ?? range?.startContainer;
      if (node && el.contains(node)) getSelection().collapse(node,pos?.offset ?? range.startOffset);
    });
  });
  toggle.onclick=()=>edit(!editing);
  reset.onclick=()=>{
    if (!confirm('Effacer toutes les corrections de ce brouillon sur cet appareil ?')) return;
    changes={};save();edit(true);
  };
  download.onclick=()=>{
    const text=blocks.map(el=>(el.tagName==='P'?'':'#'.repeat(Number(el.tagName[1]))+' ')+el.innerText).join('\n\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    a.download='dav2d-corrige.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  refresh();
  if (new URLSearchParams(location.search).has('edit')) edit(true);
})();
