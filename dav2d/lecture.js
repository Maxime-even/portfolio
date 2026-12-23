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

// Un seul document éditable. Les figures conservent leurs gestionnaires.
(async () => {
  const doc=document.querySelector('article');
  if(!doc || document.documentElement.hasAttribute('data-export')) return;
  const original=doc.cloneNode(true);
  const fixed=[...doc.querySelectorAll(':scope > :is(figure,video,pre)')];
  const originals=[...original.querySelectorAll(':scope > :is(figure,video,pre)')];
  const key='dav2d-document-v5';
  const style=document.createElement('style');
  style.textContent=`
    article[contenteditable] { outline:none; overflow-wrap:anywhere; caret-color:#a0cabf; }
    article[contenteditable] :is(p,h1,h2,h3) { min-height:1em; }
    article img[data-photo] { display:block; max-width:100%; height:auto; margin:1em auto; }
    #saveDoc {position:fixed;right:14px;bottom:14px;z-index:10;background:#202624;color:#ace1d1;border:1px solid #53675e;border-radius:5px;padding:8px 15px;cursor:pointer;font:14px system-ui}
    @media print {#saveDoc{display:none}}
  `;
  document.head.append(style);
  const save=document.createElement('button');
  save.id='saveDoc';save.textContent='Save';
  const db=new Promise(resolve=>{
    try {
      const req=indexedDB.open(key,1);
      req.onupgradeneeded=()=>req.result.createObjectStore('docs');
      req.onerror=()=>resolve(null);
      req.onsuccess=()=>resolve(req.result);
    } catch {resolve(null)}
  });
  const read=async()=>{
    const conn=await db;
    if(!conn)return null;
    return new Promise(resolve=>{
      const q=conn.transaction('docs').objectStore('docs').get('draft');
      q.onsuccess=()=>resolve(q.result);
      q.onerror=()=>resolve(null);
    });
  };
  const draft=read();
  const linkOK=s=>/^(https?:\/\/|mailto:|#)/i.test(s);
  const photoOK=s=>/^data:image\/(png|jpeg|webp|gif|avif);base64,/i.test(s);
  const tags='P DIV H1 H2 H3 H4 BR UL OL LI BLOCKQUOTE STRONG B I EM U S STRIKE CODE A SUB SUP SPAN CITE IMG'.split(' ');
  function encode(n) {
    if(n.nodeType===3)return n.data;
    const i=fixed.indexOf(n);
    if(i>=0)return i;
    if(n.nodeType!==1)return '';
    const attrs={};
    for(const k of ['id','lang','alt'])if(n.hasAttribute(k))attrs[k]=n.getAttribute(k);
    if(n.tagName==='IMG')attrs.src=n.getAttribute('src');
    if(n.tagName==='A')attrs.href=n.getAttribute('href');
    return [n.tagName,attrs,Array.from(n.childNodes,encode)];
  }
  function decode(n,figs) {
    if(typeof n==='string')return document.createTextNode(n);
    if(typeof n==='number')return figs[n] || document.createTextNode('');
    const [tag,a,kids]=n;
    const el=document.createElement(tags.includes(tag)?tag:'span');
    for(const key of ['id','lang','alt'])if(a[key])el.setAttribute(key,a[key]);
    if(tag==='A' && linkOK(a.href))el.setAttribute('href',a.href);
    if(tag==='IMG' && photoOK(a.src)){el.src=a.src;el.dataset.photo='';}
    for(const child of kids)el.append(decode(child,figs));
    return el;
  }
  const snapshot=()=>Array.from(doc.childNodes,encode);
  let warning=false;
  function warn(){
    if(!warning)alert('Sauvegarde locale indisponible. Pense à exporter tes corrections avant de fermer la page.');
    warning=true;
  }
  async function persist(){
    const conn=await db;
    if(!conn)return warn();
    try {
      const tx=conn.transaction('docs','readwrite');
      tx.onabort=warn;
      tx.objectStore('docs').put(snapshot(),'draft');
    }catch{warn()}
  }
  function selected(){
    const s=getSelection();
    return s.rangeCount && doc.contains(s.anchorNode) && doc.contains(s.focusNode) ? s.getRangeAt(0).cloneRange() : null;
  }
  function restore(r){
    doc.focus({preventScroll:true});
    getSelection().removeAllRanges();getSelection().addRange(r);
  }
  function link(){
    const r=selected();
    if(!r || r.collapsed)return;
    const old=r.startContainer.parentElement?.closest('a');
    let url=prompt('Adresse du lien (vide pour le retirer)',old?.getAttribute('href')||'');
    restore(r);
    if(url===null)return;
    url=url.trim();
    if(url && !url.includes(':') && !url.startsWith('#'))url='https://'+url;
    if(url && !linkOK(url))return alert('Utilise une adresse http, https ou mailto.');
    document.execCommand(url?'createLink':'unlink',false,url);
    persist();
  }
  function insert(file,r){
    if(!file || !r)return;
    const reader=new FileReader();
    reader.onload=()=>{
      if(!photoOK(reader.result))return alert('Choisis une image PNG, JPEG, GIF, AVIF ou WebP.');
      restore(r);
      document.execCommand('insertImage',false,reader.result);
      doc.querySelectorAll('img[src^="data:"]').forEach(im=>im.dataset.photo='');
      persist();
    };
    reader.readAsDataURL(file);
  }
  function exportFile(){
    const page=document.documentElement.cloneNode(true);
    page.setAttribute('data-export','');
    page.querySelector('#saveDoc')?.remove();
    const out=page.querySelector('article');
    out.removeAttribute('contenteditable');
    const copies=originals.map(x=>x.cloneNode(true));out.replaceChildren(...snapshot().map(n=>decode(n,copies)));
    const base=document.createElement('base');
    base.href='https://maxime-even.github.io/portfolio/';
    page.querySelector('head').prepend(base);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['<!doctype html>\n',page.outerHTML],{type:'text/html;charset=utf-8'}));
    a.download='dav2d-corrige.html'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  let active=false;
  async function begin(e){
    if(active)return;
    active=true;
    const saved=await draft;
    if(saved)doc.replaceChildren(...saved.map(n=>decode(n,fixed)));
    else {
      try {
        const old=JSON.parse(localStorage.getItem('portfolio:dav2d:brouillon:5')) || {};
        doc.querySelectorAll(':scope > :is(h1,h2,h3,p)').forEach((el,i)=>{
          if(old[i]?.before===el.textContent){
            const lines=old[i].after.split('\n');
            el.replaceChildren(lines.shift());
            for(const line of lines)el.append(document.createElement('br'),line);
          }
        });
      } catch{}
    }
    fixed.forEach(el=>el.contentEditable='false');
    doc.contentEditable='true';
    document.body.append(save);
    window.dispatchEvent(new Event('resize'));
    save.title='Exporter le document HTML';
    save.onclick=exportFile;
    doc.addEventListener('input',persist);
    doc.addEventListener('keydown',ev=>{
      if(!(ev.ctrlKey||ev.metaKey)||ev.altKey)return;
      const k=ev.key.toLowerCase();
      if(!['k','b','i','s'].includes(k))return;
      ev.preventDefault();
      if(k==='k')link();
      else if(k==='s')exportFile();
      else document.execCommand(k==='b'?'bold':'italic');
    });
    doc.addEventListener('paste',ev=>{
      ev.preventDefault();
      const f=ev.clipboardData.files[0];
      if(f)insert(f,selected());
      else document.execCommand('insertText',false,ev.clipboardData.getData('text/plain'));
    });
    doc.addEventListener('dragover',ev=>ev.preventDefault());
    function point(x,y){
      const pos=document.caretPositionFromPoint?.(x,y);
      let r;
      if(pos){r=document.createRange();r.setStart(pos.offsetNode,pos.offset);r.collapse(true);}
      else r=document.caretRangeFromPoint?.(x,y);
      return r && doc.contains(r.startContainer) && !fixed.some(el=>el.contains(r.startContainer)) ? r : null;
    }
    doc.addEventListener('drop',ev=>{
      ev.preventDefault();
      insert(ev.dataTransfer.files[0],point(ev.clientX,ev.clientY));
    });
    if(e){
      const r=point(e.clientX,e.clientY);
      if(r)restore(r);
    }
  }
  doc.addEventListener('click',e=>{
    if(!active && e.target.closest('p,h1,h2,h3') && !e.target.closest('a,figure') && getSelection().isCollapsed)begin(e);
  });
  if(new URLSearchParams(location.search).has('edit'))begin();
})();
