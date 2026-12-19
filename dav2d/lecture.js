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

  // Luminance H.264. Coordonnées et taille en pixels, déplacements en quarts
  // de pixel vers la référence. Les partitions intra n’ont pas de vecteur.
  const scene = document.querySelector('.motion');
  const data = JSON.parse(document.getElementById('partitions').textContent);
  const pictures = scene.querySelectorAll('img');
  const [whole, detail, reference] = scene.querySelectorAll('canvas');
  const [overviewButton, detailButton] = scene.querySelectorAll('button');
  const reading = scene.querySelector('output');
  const W = 1280, H = 720;
  const green = '#9bffda', ivory = '#fffdf1', gold = '#ffcb91';
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  const centre = ([x,y,w,h]) => [x+w/2, y+h/2];
  const grid = new Uint16Array(W/4 * H/4);
  data.forEach(([x,y,w,h],i) => {
    for(let row=y;row<y+h;row+=4) grid.fill(i,(row*W+4*x)/16,(row*W+4*(x+w))/16);
  });
  function at(x,y){
    return data[grid[Math.floor(clamp(y,0,H-1)/4)*(W/4)+Math.floor(clamp(x,0,W-1)/4)]];
  }

  // Un échantillon de vecteurs réels, chacun ancré au centre de sa partition.
  // Les petites flèches illisibles sont omises. Aucune moyenne par zone.
  const sample = [];
  for (let y=56;y<H;y+=100) for(let x=45;x<W;x+=100) {
    const b = at(x,y);
    const len = Math.hypot(b[4],b[5])/4;
    if (b.length===6 && len>=1.5 && len<=17) sample.push(b);
  }
  const format = new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2});
  const describe = (v,negative,positive) => format.format(Math.abs(v)/4)+' px '+(v<0?negative:positive);
  let selected = at(325,480), focus = centre(selected);
  let crop;
  function view(canvas,img,x,y,w,h) {
    const css = canvas.clientWidth;
    const density = Math.max(2,Math.min(3,window.devicePixelRatio || 1));
    canvas.width = Math.round(css*density);
    canvas.height = Math.round(canvas.width*h/w);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,-x*canvas.width/w,-y*canvas.height/h);
    ctx.drawImage(img,0,0,W,H);
    ctx.fillStyle = 'rgba(0,0,0,.19)';
    ctx.fillRect(x,y,w,h);
    return [ctx,w/css];
  }
  function box(ctx,k,x,y,w,h,color,dash=false) {
    ctx.save();
    ctx.strokeStyle = '#090d0d';
    ctx.lineWidth = k*3.4;
    if(dash)ctx.setLineDash([k*4,k*3]);
    ctx.strokeRect(x,y,w,h);
    ctx.strokeStyle = color;
    ctx.lineWidth = k*1.9;
    ctx.strokeRect(x,y,w,h);
    ctx.restore();
  }
  function arrow(ctx,k,x,y,mx,my,color) {
    const len = Math.hypot(mx,my);
    if (!len) return;
    const r = Math.min(len*.5,k*5);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.atan2(my,mx));
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(len,0);
    ctx.moveTo(len-r,-r*.68);
    ctx.lineTo(len,0);
    ctx.lineTo(len-r,r*.68);
    ctx.lineJoin='round';
    ctx.lineCap='round';
    ctx.strokeStyle='#07130ec9';
    ctx.lineWidth=k*3.5;
    ctx.stroke();
    ctx.strokeStyle=color;
    ctx.lineWidth=k*1.8;
    ctx.stroke();
    ctx.restore();
  }
  function render() {
    const w = whole.clientWidth<480?80:112, h=64;
    const left=clamp(Math.round(focus[0]-w/2),0,W-w);
    const top=clamp(Math.round(focus[1]-h/2),0,H-h);
    crop=[left,top,w,h];
    const [main,k] = view(whole,pictures[0],0,0,W,H);
    for(const b of sample){
      const [x,y]=centre(b);
      if (x>left-20 && x<left+w+20 && y>top-20 && y<top+h+20)continue;
      arrow(main,k,x,y,3*b[4]/4,3*b[5]/4,green);
    }
    box(main,k,...crop,ivory);
    const [cur,z]=view(detail,pictures[0],...crop);
    const [x,y,bw,bh,qx,qy]=selected;
    const dx=(qx||0)/4,dy=(qy||0)/4;
    const [cx,cy]=centre(selected);
    cur.beginPath();
    for(const [a,b,u,v] of data) {
      if (a+u<=left||a>=left+w||b+v<=top||b>=top+h)continue;
      cur.rect(a,b,u,v);
    }
    cur.strokeStyle='rgba(0,0,0,.52)';cur.lineWidth=z*1.8;cur.stroke();
    cur.strokeStyle='rgba(255,255,255,.77)';cur.lineWidth=z*.73;cur.stroke();
    cur.fillStyle='#70ffd959';cur.fillRect(x,y,bw,bh);
    box(cur,z,x,y,bw,bh,green);

    // L’image de référence suit le même cadrage, élargi si nécessaire
    // pour garder visibles les deux extrémités d’un vecteur long.
    const extra = Math.max(1,(bw+Math.abs(dx)+8)/w,(bh+Math.abs(dy)+8)/h);
    const rw=w*extra,rh=h*extra;
    const rx=clamp(left, Math.max(x,x+dx)+bw+2-rw, Math.min(x,x+dx)-2);
    const ry=clamp(top, Math.max(y,y+dy)+bh+2-rh, Math.min(y,y+dy)-2);
    const [ref,r]=view(reference,pictures[1],rx,ry,rw,rh);
    let text='Bloc de '+bw+' × '+bh+' px';
    if(selected.length===4) {
      ref.fillStyle='#101212bd';ref.fillRect(rx,ry,rw,rh);
      ref.fillStyle=ivory;
      ref.textAlign='center';ref.textBaseline='middle';
      ref.font='500 '+(r*13)+'px system-ui';
      ref.fillText('Prédiction intra',rx+rw/2,ry+rh/2);
      text+=' · Prédit dans l’image courante, sans vecteur de mouvement.';
    } else {
      if (dx||dy) box(ref,r,x,y,bw,bh,ivory,true);
      ref.fillStyle='#70ffd940';ref.fillRect(x+dx,y+dy,bw,bh);
      box(ref,r,x+dx,y+dy,bw,bh,green);
      arrow(ref,r,cx,cy,dx,dy,gold);
      const offsets=[];
      if (dx) offsets.push(describe(qx,'vers la gauche','vers la droite'));
      if (dy) offsets.push(describe(qy,'vers le haut','vers le bas'));
      text+=' · '+(offsets.join(' et ')||'Même position dans l’image précédente')+'.';
    }
    reading.textContent=text;
    detail.style.aspectRatio=reference.style.aspectRatio=w+' / '+h;
  }

  function pick(x,y,move) {
    selected=at(x,y);
    if (move) focus=centre(selected);
    render();
  }
  function bind(button,canvas,move) {
    button.addEventListener('click',e=>{
      if(!e.detail){
        const [x,y]=centre(selected);
        pick((x+(move?96:16))%W,y,true);
        return;
      }
      const rect=canvas.getBoundingClientRect();
      const [x,y,w,h]=move?[0,0,W,H]:crop;
      pick(x+(e.clientX-rect.left)*w/rect.width,y+(e.clientY-rect.top)*h/rect.height,move);
    });
    button.addEventListener('keydown',e=>{
      const dir = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
      if (!dir) return;
      e.preventDefault();
      const [x,y]=centre(selected);
      const a=x+dir[0]*(move?48:selected[2]/2+1);
      const b=y+dir[1]*(move?32:selected[3]/2+1);
      pick(a,b,move||a<=crop[0]+4||b<=crop[1]+4||a>=crop[0]+crop[2]-4||b>=crop[1]+crop[3]-4);
    });
  }
  Promise.all(Array.from(pictures,img=>img.decode())).then(()=>{
    scene.classList.add('ready');
    render();
    bind(overviewButton,whole,true);
    bind(detailButton,detail,false);
    window.addEventListener('resize',render);
  }).catch(()=>scene.classList.remove('ready'));
})();
