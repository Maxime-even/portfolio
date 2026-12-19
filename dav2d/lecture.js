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

  // Each record contains the CAVLC coefficient bit count for one macroblock
  // and its decoded prediction partitions [x,y,w,h,dx,dy] in luma pixels, followed by the summed MVD bit count.
  const data=JSON.parse(document.querySelector('#partitions').textContent);
  const target=document.querySelector('.current');
  const canvases=[...document.querySelectorAll('.sync canvas')];
  const format=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:3});
  const number=n=>format.format(n).replace('-','−');
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  let index=33,part=0;
  function paint(canvas){
    const scale=112/canvas.clientWidth;
    canvas.width=canvas.height=Math.round(canvas.clientWidth*Math.max(devicePixelRatio,2));
    const c=canvas.getContext('2d');
    c.scale(canvas.width/112,canvas.width/112);
    c.lineJoin=c.lineCap='round';
    function stroke(color,width){
      c.strokeStyle='#090f10c9'; c.lineWidth=(width+1.5)*scale; c.stroke();
      c.strokeStyle=color; c.lineWidth=width*scale; c.stroke();
    }
    function box(x,y,w,h,color,width){
      c.beginPath(); c.rect(x,y,w,h); stroke(color,width);
    }
    return {c,scale,stroke,box};
  }
  function draw(){
    const [residualBits,parts,motionBits]=data[index], [x,y,w,h,dx,dy]=parts[part];
    const left=index%7*16, top=Math.floor(index/7)*16;
    const [prev,now,res]=canvases.map(paint);
    const mint='#98ffda',gold='#ffd08a';
    const sx=clamp(0,Math.max(...parts.map(([x,y,w,h,u])=>x+w+u-112)),Math.min(...parts.map(([x,y,w,h,u])=>x+u)));
    const sy=clamp(0,Math.max(...parts.map(([x,y,w,h,u,v])=>y+h+v-112)),Math.min(...parts.map(([x,y,w,h,u,v])=>y+v)));
    const img=document.querySelector('.prev img');
    img.style.left=(-(16+sx)*100/112)+'%'; img.style.top=(-(16+sy)*100/112)+'%';
    const {c,scale}=now;
    c.fillStyle='#080b1033';c.fillRect(0,0,112,112);
    c.beginPath();
    for(const [,list] of data) for(const [a,b,u,v] of list)c.rect(a,b,u,v);
    c.strokeStyle='#ffffff83';c.lineWidth=.68*scale;c.stroke();
    function vector([a,b,u,v,m,n],active){
      const size=Math.hypot(m,n);
      if(!size||(!active && size<.85))return;
      const length=Math.min(Math.max(3*scale,size*2.7),Math.min(u,v)*.82);
      const head=Math.min(length*.46,3.8*scale);
      c.save();c.translate(a+u/2,b+v/2);c.rotate(Math.atan2(n,m));c.translate(-length/2,0);
      c.beginPath();c.moveTo(0,0);c.lineTo(length,0);c.moveTo(length-head,-head*.72);c.lineTo(length,0);c.lineTo(length-head,head*.72);
      now.stroke(active?gold:mint,active?2:1.35);c.restore();
    }
    for(const [,list] of data)for(const p of list)vector(p,false);
    for(const [a,b,u,v,m,n] of parts)prev.box(a+m-sx,b+n-sy,u,v,mint,1.25);
    for(const panel of [now,res])panel.box(left,top,16,16,mint,2);
    if(parts.length>1){
      prev.box(x+dx-sx,y+dy-sy,w,h,gold,1.6);
      now.box(x,y,w,h,gold,1.6);
    }
    vector(parts[part],true);
    const label='Bloc '+(index+1)+' · Partition '+w+' × '+h+' px · MV ('+number(dx)+' ; '+number(dy)+') px';
    document.querySelector('.readout').textContent=label;
    const bits=residualBits+motionBits;
    const breakdown=residualBits+' bits de résidu + '+motionBits+' bits de mouvement';
    document.querySelector('#breakdown').textContent=breakdown;
    const cost=bits+' bit'+(bits===1?'':'s')+' · '+number(bits/8)+' octet'+(bits>8?'s':'');
    document.querySelector('#cost').textContent=cost;
    document.querySelector('#bar').style.width=(bits/6144*100)+'%';
    target.setAttribute('aria-label',label+' · '+breakdown+' · '+cost);
  }
  target.addEventListener('click',e=>{
    if(!e.detail){index=(index+1)%49;part=0;draw();return;}
    const r=target.getBoundingClientRect();
    const x=clamp((e.clientX-r.left)*112/r.width,0,111.999),y=clamp((e.clientY-r.top)*112/r.height,0,111.999);
    index=Math.floor(y/16)*7+Math.floor(x/16);
    part=data[index][1].findIndex(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h);
    draw();
  });
  target.addEventListener('keydown',e=>{
    const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!d)return;
    e.preventDefault();
    index=clamp(Math.floor(index/7)+d[1],0,6)*7+clamp(index%7+d[0],0,6);
    part=0;draw();
  });
  window.addEventListener('resize',draw);
  draw();
})();
