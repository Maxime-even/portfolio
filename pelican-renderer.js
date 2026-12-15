/*
 * Pelican and bicycle geometry, glyph shading, and depth-tested rendering
 * adapted from pelican.ride by ChetasLua (copyright 2026).
 * https://github.com/ChetasLua/pelican-ride
 * Distributed under the MIT license. See LICENSE-pelican-ride.txt.
 */

export const PELICAN_HALF_HEIGHT = 3.31;
export const PELICAN_WHEELBASE = 3.2;

export function createPelicanRenderer(screen) {
  const TAU=Math.PI*2, sqrt=Math.sqrt, sin=Math.sin, cos=Math.cos, abs=Math.abs, min=Math.min, max=Math.max, floor=Math.floor, atan2=Math.atan2;
  const clamp=(v,a,b)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t;
  const fract=x=>x-floor(x);

  /* ---------------- palette: every material gets 6 shades ---------------- */
  const MATS = {
    1:['#3d4552','#eef2f7'],  2:['#1a1e26','#8590a3'],  3:['#8f8a80','#fffaf0'],  4:['#9a958c','#fffdf6'],
    5:['#7a6440','#f8de9c'],  6:['#7a1c12','#ff5a3c'],  7:['#7a2e24','#ffa07c'],  8:['#8a7a30','#fff6a0'],
    9:['#040404','#141414'], 10:['#7a3a10','#ffa850'], 11:['#6a0c14','#ff4456'], 12:['#0b4a4a','#52f2de'],
   13:['#141418','#626474'], 14:['#4a5566','#f4f9ff'], 15:['#3a1e0e','#c8803f'], 16:['#0e0e10','#55555e'],
   17:['#4a2e10','#ecb86a'], 18:['#1e4a7a','#c4ecff'], 19:['#8a7a20','#fffbd0'], 21:['#4f5b6b','#e2ebf8'],
   22:['#353944','#a0a8b8'], 23:['#1f2c42','#86acdc'], 24:['#4a3a24','#d2b07e'], 25:['#c0a040','#fff3a8'],
   26:['#8a8578','#fffaf0'], 27:['#4a4010','#fae47a'], 30:['#353b52','#eef0ff'], 31:['#b04010','#ffe58a'],
   32:['#2a1a40','#7a5a9a'], 33:['#170e24','#503468'], 34:['#3a1a40','#ffa0b8'], 35:['#1c1c22','#5c5c68'],
   36:['#6a5a10','#ffe24c'], 37:['#55555c','#ececf2'], 38:['#0d2a12','#72d652'], 39:['#6a1a40','#ff6cbc'],
   40:['#6a5a10','#fff266'], 41:['#5a5a6a','#ffffff'], 42:['#08080c','#262834'], 43:['#1a6a7a','#a6fcff'],
   44:['#34343a','#d6d6de'], 45:['#36405a','#8c98b4'], 46:['#7a4a10','#ffba4c'], 47:['#8a3a10','#ffc678'],
   48:['#3e2212','#b8743e'], 49:['#7a5a0c','#ffe45a'], 50:['#7a5a00','#ffd23a'], 51:['#2a1020','#c0588a'],
   52:['#203a20','#b6f59a'], 53:['#3a2c20','#d8c0a0'], 54:['#0e3a2a','#5af0a0'], 55:['#3a2614','#b48454'], 56:['#3a0606','#ff2a2a']
  };
  const NSH=6;
  const palette = document.createElement('style');
  for (const [material, [dark, light]] of Object.entries(MATS)) {
    const rgb = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    const low = rgb(dark), high = rgb(light);
    for (let shade = 0; shade < NSH; shade++) {
      const fraction = Math.pow(shade / (NSH - 1), 0.85);
      const color = low.map((channel, i) => Math.round(mix(channel, high[i], fraction)));
      palette.textContent += '.margin-pelican .c' + (material * NSH + shade) +
        '{color:rgb(' + color.join(',') + ')}';
    }
  }
  document.head.append(palette);

  const COLS = 60, ROWS = 34, CW = 0.6, CH = 1;
  const NC = COLS * ROWS, ASP = COLS * CW / (ROWS * CH);
  const DEP = new Float32Array(NC);
  const ISR = new Uint8Array(NC), FM = new Uint8Array(NC), PK = new Uint8Array(NC);
  const FCH = new Array(NC), FL = new Float32Array(NC);
  const SNX = new Float32Array(NC), SNY = new Float32Array(NC);

  /* ---------------- glyph ramps ---------------- */
  const RAMP=" .:-=+*#%@", WING=" .,-~=#%", POUCH=" .:;o0O@", SCARF=" :+*%#&@", BILLR=" .-=+=#%";
  const rampCh=(r,l)=>r[clamp(Math.round(l*(r.length-1)),0,r.length-1)];
  function slopeGlyph(a){ if(a<22.5||a>=157.5) return '-'; if(a<67.5) return '/'; if(a<112.5) return '|'; return '\\'; }

  /* ---------------- SDF primitives ---------------- */
  function sEll(x,y,z,a,b,c){ const ia=1/a, ib=1/b, ic=1/c, X=x*ia, Y=y*ib, Z=z*ic, k0=sqrt(X*X+Y*Y+Z*Z);
    const X2=X*ia, Y2=Y*ib, Z2=Z*ic, k1=sqrt(X2*X2+Y2*Y2+Z2*Z2); return k1<1e-9? -min(a,b,c) : k0*(k0-1)/k1; }
  function sCone(px,py,pz,ax,ay,az,bx,by,bz,ra,rb){ const pax=px-ax,pay=py-ay,paz=pz-az,bax=bx-ax,bay=by-ay,baz=bz-az;
    let h=(pax*bax+pay*bay+paz*baz)/(bax*bax+bay*bay+baz*baz); h=h<0?0:h>1?1:h;
    const dx=pax-bax*h, dy=pay-bay*h, dz=paz-baz*h; return sqrt(dx*dx+dy*dy+dz*dz)-(ra+(rb-ra)*h); }
  const sSph=(x,y,z,r)=>sqrt(x*x+y*y+z*z)-r;
  function sTorZ(x,y,z,R,r){ const q=sqrt(x*x+y*y)-R; return sqrt(q*q+z*z)-r; }
  function sBox(x,y,z,bx,by,bz){ const qx=abs(x)-bx, qy=abs(y)-by, qz=abs(z)-bz, ox=qx>0?qx:0, oy=qy>0?qy:0, oz=qz>0?qz:0;
    return sqrt(ox*ox+oy*oy+oz*oz)+min(max(qx,max(qy,qz)),0); }
  function smin(a,b,k){ const h=max(k-abs(a-b),0)/k; return min(a,b)-h*h*k*0.25; }

  /* ---------------- rig geometry constants ---------------- */
  const RWX=-PELICAN_WHEELBASE/2, FWX=PELICAN_WHEELBASE/2, WY=1.0, BBX=-0.1, BBY=0.95, NKX=0.58, NKY=4.35, CRANK=0.42, GEAR=1.6;
  /* per-frame pose */
  let BOB=0, P1X=0,P1Y=0,P2X=0,P2Y=0, K1X=0,K1Y=0,K2X=0,K2Y=0;
  let RLc=1, RLs=0, TAILF=0, REARON=false;
  let steerCos=1, steerSin=0;
  // The axis runs down the head tube and fork, with the axle slightly ahead of it.
  const steeringAxis = y => 1.15 + (2.5-y)*0.27;
  let HYc=1,HYs=0,HPc=1,HPs=0, BOc=1,BOs=0, SAG=0, CREST=0, FWAG=0, BLINK=false;
  const SC=[]; for(let i=0;i<7;i++) SC.push([0,0,0]);

  let MAT=0;
  function map(x,y0,z0){
    // Transform the world point into the tilted bike's local coordinates.
    const y=y0*RLc+z0*RLs, z=-y0*RLs+z0*RLc;
    const az=abs(z);
    const pivot=steeringAxis(y), offsetX=x-pivot;
    const fx=pivot+offsetX*steerCos+z*steerSin;
    const fz=-offsetX*steerSin+z*steerCos, afz=abs(fz);
    let best=1e9, m=0, d, bd;

    /* rear wheel */
    bd=sBox(x-RWX,y-WY,z,1.06,1.06,0.16);
    if (bd>0.2){ if(bd<best){best=bd;m=0;} } else {
      const dx=x-RWX, dy=y-WY;
      d=sTorZ(dx,dy,z,0.95,0.078); if(d<best){best=d;m=13;}
      d=sCone(dx,dy,z,0,0,-0.1,0,0,0.1,0.06,0.06); if(d<best){best=d;m=14;}
      d=max(sqrt(dx*dx+dy*dy)-0.125,abs(z-0.12)-0.016); if(d<best){best=d;m=22;}
    }
    /* front wheel */
    bd=sBox(fx-FWX,y-WY,fz,1.06,1.06,0.16);
    if (bd>0.2){ if(bd<best){best=bd;m=0;} } else {
      const dx=fx-FWX, dy=y-WY;
      d=sTorZ(dx,dy,fz,0.95,0.078); if(d<best){best=d;m=13;}
      d=sCone(dx,dy,fz,0,0,-0.12,0,0,0.12,0.06,0.06); if(d<best){best=d;m=14;}
    }
    /* frame, saddle, bars, cranks */
    bd=sBox(x-0.03,y-1.7,z,1.72,1.3,0.58);
    if (bd>0.2){ if(bd<best){best=bd;m=0;} } else {
      d=sCone(x,y,z,BBX,BBY,0,-0.5,2.4,0,0.062,0.052);
      d=min(d,sCone(x,y,z,-0.48,2.3,0,1.15,2.45,0,0.052,0.05));
      d=min(d,sCone(x,y,z,BBX,BBY,0,1.27,2.02,0,0.068,0.056));
      d=min(d,sCone(x,y,z,1.15,2.5,0,1.29,1.96,0,0.078,0.078));
      d=min(d,sCone(x,y,az,BBX,BBY,0.07,RWX,WY,0.1,0.042,0.03));
      d=min(d,sCone(x,y,az,-0.47,2.25,0.04,RWX,WY,0.1,0.036,0.03));
      d=min(d,sCone(fx,y,afz,1.29,1.97,0.06,1.46,1.45,0.11,0.046,0.04));
      d=min(d,sCone(fx,y,afz,1.46,1.45,0.11,FWX,WY,0.11,0.04,0.034));
      if(d<best){best=d;m=12;}
      d=sCone(x,y,z,-0.5,2.4,0,-0.53,2.58,0,0.036,0.036);
      d=min(d,sCone(fx,y,fz,1.15,2.48,0,1.1,2.8,0,0.042,0.04));
      d=min(d,sCone(fx,y,fz,1.1,2.8,-0.42,1.1,2.8,0.42,0.036,0.036));
      d=min(d,sSph(fx-1.06,y-2.885,fz-0.27,0.056));
      d=min(d,sSph(x-1.37,y-2.2,z,0.078));
      d=min(d,sCone(x,y,z,BBX,BBY,-0.11,BBX,BBY,0.11,0.07,0.07));
      d=min(d,sCone(x,y,z,BBX,BBY,0.15,P1X,P1Y,0.27,0.036,0.03));
      d=min(d,sCone(x,y,z,BBX,BBY,-0.15,P2X,P2Y,-0.27,0.036,0.03));
      d=min(d,sCone(x,y,z,1.6,2.3,0,1.38,2.06,0,0.026,0.026));
      if(d<best){best=d;m=14;}
      d=sCone(fx,y,afz,1.1,2.8,0.42,0.9,2.84,0.5,0.048,0.048);
      d=min(d,sBox(x-P1X,y-P1Y,z-0.34,0.1,0.022,0.07));
      d=min(d,sBox(x-P2X,y-P2Y,z+0.34,0.1,0.022,0.07));
      if(d<best){best=d;m=16;}
      d=sEll(x-1.445,y-2.2,z,0.03,0.058,0.058); if(d<best){best=d;m=19;}
      d=sCone(x,y,z,0.237,1.36,0,0.67,1.7,0,0.062,0.062); if(d<best){best=d;m=54;}
      d=sCone(x,y,z,0.67,1.7,0,0.71,1.73,0,0.04,0.03); if(d<best){best=d;m=14;}
      d=sSph(x+0.8,y-2.42,z,0.05); if(d<best){best=d;m=56;}
      d=sEll(x+0.57,y-2.63+0.03*(x+0.57)*(x+0.57),z,0.31,0.065,0.13-0.06*clamp(x+0.4,0,0.3)); if(d<best){best=d;m=15;}
      d=max(sqrt((x-BBX)*(x-BBX)+(y-BBY)*(y-BBY))-0.27,abs(z-0.13)-0.016); if(d<best){best=d;m=22;}
    }
    /* basket + fish */
    bd=sBox(x-1.8,y-2.5,z,0.36,0.45,0.32);
    if (bd>0.2){ if(bd<best){best=bd;m=0;} } else {
      const bx=x-1.8, by=y-2.42;
      d=max(sBox(bx,by,z,0.3,0.19,0.26)-0.015, -sBox(bx,by-0.05,z,0.27,0.19,0.23)); if(d<best){best=d;m=17;}
      const fx=x-1.84-FWAG*0.4;
      d=sEll(fx,y-2.56,z-0.05,0.065,0.2,0.05);
      const tx=x-1.84-FWAG;
      d=min(d,sEll(tx-0.06,y-2.8-tx*0.3,z-0.05,0.08,0.035,0.016));
      d=min(d,sEll(tx+0.06,y-2.8+tx*0.3,z-0.05,0.08,0.035,0.016));
      if(d<best){best=d;m=18;}
    }
    /* pelican torso, wings, neck, scarf (bobbing) */
    const yb=y-BOB;
    bd=sBox(x+0.2,yb-3.7,z,1.3,1.0,0.98);
    if (bd>0.2){ if(bd<best){best=bd;m=0;} } else {
      let dx=x+0.25, dy=yb-3.2;
      let db=sEll(dx*0.989+dy*0.149,-dx*0.149+dy*0.989,z,0.82,0.5,0.5);
      db=smin(db,sEll(x-0.25,yb-3.33,z,0.42,0.44,0.4),0.25);
      for (let i=-1;i<=1;i++){ const tz=i*0.13, ux=x+1.08;
        db=smin(db,sEll(ux,yb-3.17-ux*(0.22+TAILF),z-tz-ux*tz*(0.6+TAILF*2),0.33,0.04,0.075),0.08); }
      if(db<best){best=db;m=1;}
      d=sEll(x+0.35,yb-3.36+(x+0.35)*0.22,az-0.44,0.72,0.28,0.09); if(d<best){best=d;m=53;}
      d=sCone(x,yb,az,0.2,3.42,0.44,0.6,3.1,0.56,0.11,0.08);
      d=min(d,sCone(x,yb,az,0.6,3.1,0.56,0.9,2.9,0.5,0.08,0.055));
      if(d<best){best=d;m=1;}
      d=sEll(x+0.98,yb-3.2+(x+0.98)*0.12,az-0.4,0.56,0.1,0.06);
      d=min(d,sCone(x,yb,az,0.9,2.9,0.5,0.99,2.81,0.5,0.05,0.03));
      if(d<best){best=d;m=2;}
      d=smin(sCone(x,yb,z,0.42,3.55,0,0.98,3.9,0,0.2,0.16),sCone(x,yb,z,0.98,3.9,0,0.58,4.35,0,0.16,0.14),0.1);
      if(d<best){best=d;m=3;}
      { const cx=x-0.72, cy=yb-4.14; d=sEll(cx*-0.559+cy*0.829, cx*0.829+cy*0.559, z, 0.075,0.23,0.23); }
      for (let i=0;i<6;i++){ const a=SC[i], b=SC[i+1]; d=min(d,sCone(x,yb,z,a[0],a[1],a[2],b[0],b[1],b[2],0.065-0.006*i,0.059-0.006*i)); }
      if(d<best){best=d;m=11;}
    }
    /* head group: rotated about the neck pivot */
    {
      let hx=x-NKX, hy=yb-NKY, hz=z;
      { const x1=hx*HYc-hz*HYs, z1=hx*HYs+hz*HYc; hx=x1*HPc+hy*HPs; hy=-x1*HPs+hy*HPc; hz=z1; }
      const ex=hx-0.8, ey=hy-0.3; bd=sqrt(ex*ex+ey*ey+hz*hz)-1.25;
      if (bd>0.2){ if(bd<best){best=bd;m=0;} } else {
        const ahz=abs(hz);
        d=sCone(hx,hy,hz,0,0,0,0.05,0.4,0,0.14,0.13); if(d<best){best=d;m=3;}
        d=smin(d,sEll(hx-0.17,hy-0.5,hz,0.28,0.22,0.2),0.08);
        if(d<best){best=d;m=4;}
        d=sCone(hx,hy,ahz,0.0,0.62,0.05,-0.25+CREST,0.72+CREST*0.4,0.08,0.05,0.012); if(d<best){best=d;m=48;}
        d=sSph(hx-0.33,hy-0.56,ahz-0.16,0.078); if(d<best){best=d;m=8;}
        d=sSph(hx-0.37,hy-0.565,ahz-0.205,0.04); if(d<best){best=d;m=9;}
        /* upper mandible, hinged */
        let ux=hx-0.38, uy=hy-0.56; { const a=ux*BOc+uy*BOs, b=-ux*BOs+uy*BOc; ux=a; uy=b; }
        const u=ux*0.952-uy*0.306, v=ux*0.306+uy*0.952, L=1.41, f=1-0.45*clamp(u/L,0,1);
        d=sEll(u-L*0.5,v,hz,L*0.5,0.05*f+0.006,0.1*f)*0.85; if(d<best){best=d;m=5;}
        d=min(sSph(u-L+0.01,v+0.02,hz,0.05),sCone(u,v,hz,L-0.01,0,0,L+0.03,-0.1,0,0.042,0.018)); if(d<best){best=d;m=6;}
        /* lower mandible + throat pouch */
        const pu=(hx-0.38)*0.952-(hy-0.56)*0.306, pv=(hx-0.38)*0.306+(hy-0.56)*0.952;
        const lm=sEll(pu-0.7,pv+0.06,hz,0.7,0.025,0.09);
        const pp=sEll(pu-0.72,pv+0.17+SAG,hz,0.6,0.12,0.075);
        if(lm<best){best=lm;m=5;}
        if(pp<best){best=smin(pp,lm,0.05);m=7;}
      }
    }
    /* legs + webbed feet */
    bd=sBox(x-0.07,y-1.72,z,0.72,1.32,0.46);
    if (bd>0.2){ if(bd<best){best=bd;m=0;} } else {
      const hy=2.85+BOB;
      d=min(sCone(x,y,z,-0.3,hy,0.24,K1X,K1Y,0.29,0.1,0.065), sCone(x,y,z,-0.3,hy,-0.24,K2X,K2Y,-0.29,0.1,0.065));
      if(d<best){best=d;m=1;}
      d=min(sCone(x,y,z,K1X,K1Y,0.29,P1X,P1Y+0.07,0.32,0.052,0.04), sCone(x,y,z,K2X,K2Y,-0.29,P2X,P2Y+0.07,-0.32,0.052,0.04));
      d=min(d,sEll(x-P1X-0.1,y-P1Y-0.045,z-0.335,0.2,0.024,0.1));
      d=min(d,sEll(x-P2X-0.1,y-P2Y-0.045,z+0.335,0.2,0.024,0.1));
      if(d<best){best=d;m=10;}
    }
    MAT=m;
    return best;
  }

  function rigX(x,y,z,out) {
    out[0] = x;
    out[1] = y * RLc - z * RLs;
    out[2] = y * RLs + z * RLc;
    return out;
  }

  function headX(lx,ly,lz,out){ const x1=lx*HPc-ly*HPs, y1=lx*HPs+ly*HPc, x2=x1*HYc+lz*HYs, z2=-x1*HYs+lz*HYc;
    return rigX(x2+NKX,y1+NKY+BOB,z2,out); }

  function frontX(x,y,z,out) {
    const pivot=steeringAxis(y), offsetX=x-pivot;
    return rigX(pivot+offsetX*steerCos-z*steerSin, y, offsetX*steerSin+z*steerCos, out);
  }

  /* Perspective rays show the front and rear wheels at different depths. */
  let RO = [0, 0, 0], FWD = [0, 0, -1], RGT = [1, 0, 0], UPV = [0, 1, 0];
  const TGT = [0, 2.57, 0], CAMERA_DISTANCE = 9.5;
  const TANF = PELICAN_HALF_HEIGHT / CAMERA_DISTANCE;
  function setCamera(yaw, pitch) {
    const cp = cos(pitch), sp = sin(pitch), cy = cos(yaw), sy = sin(yaw);
    RO = [TGT[0] + CAMERA_DISTANCE * cp * sy, TGT[1] + CAMERA_DISTANCE * sp, CAMERA_DISTANCE * cp * cy];
    FWD = [-cp * sy, -sp, -cp * cy];
    RGT = [cy, 0, -sy];
    UPV = [-sp * sy, cp, -sp * cy];
  }

  function proj(x,y,z){
    const dx=x-RO[0], dy=y-RO[1], dz=z-RO[2], zc=dx*FWD[0]+dy*FWD[1]+dz*FWD[2];
    if (zc<0.3) return null;
    const xView=(dx*RGT[0]+dy*RGT[1]+dz*RGT[2])/zc;
    const yView=(dx*UPV[0]+dy*UPV[1]+dz*UPV[2])/zc;
    return [((xView/(TANF*ASP))+1)*COLS/2-0.5, (1-yView/TANF)*ROWS/2-0.5, sqrt(dx*dx+dy*dy+dz*dz)];
  }

  /* ---------------- lights ---------------- */
  const nrm=v=>{ const l=Math.hypot(...v); return v.map(x=>x/l); };
  const LK=nrm([0.32,0.76,0.58]);        // key light (front, warm white)
  const SUN=nrm([-0.62,0.13,-0.78]);     // visible setting sun behind the rig

  function ik(hx,hy,px,py,L1,L2){ let dx=px-hx, dy=py-hy, d=sqrt(dx*dx+dy*dy); d=clamp(d,0.2,L1+L2-1e-3);
    const a=atan2(dy,dx), al=Math.acos(clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1)); return [hx+L1*cos(a+al), hy+L1*sin(a+al)]; }

  // Pedals and feet share the same crank angles. The wheels turn through the gear ratio.
  const ST = {psi: 0, wheel: 0, frontWheel: 0};
  let T = 0, wind = 0.4;
  const tmp = [0, 0, 0], tmp2 = [0, 0, 0];

  function pose(seconds, distance, lean, steering) {
    T += seconds;
    const wheelTurn = distance / (0.95 + 0.078);
    const crankTurn = wheelTurn / GEAR;
    ST.psi = (ST.psi + crankTurn) % TAU;
    steerCos = cos(steering);
    steerSin = sin(steering);
    ST.wheel = (ST.wheel - wheelTurn) % TAU;
    ST.frontWheel = (ST.frontWheel - wheelTurn / steerCos) % TAU;
    if (seconds > 0) wind = 0.4 + (crankTurn / seconds / TAU) * (60 / 70);
    const psi = ST.psi;
    RLc = cos(lean);
    RLs = sin(lean);
    BOB = 0.022 * sin(2 * psi) - 0.01;
    P1X = BBX + CRANK * cos(-psi);
    P1Y = BBY + CRANK * sin(-psi);
    P2X = BBX + CRANK * cos(Math.PI - psi);
    P2Y = BBY + CRANK * sin(Math.PI - psi);
    [K1X, K1Y] = ik(-0.3, 2.85 + BOB, P1X, P1Y + 0.07, 0.88, 0.92);
    [K2X, K2Y] = ik(-0.3, 2.85 + BOB, P2X, P2Y + 0.07, 0.88, 0.92);

    SAG = 0.025 * sin(2 * psi - 0.9);
    const headYaw = 0.16 * sin(T * 0.37) + 0.06 * sin(T * 1.13);
    const headPitch = 0.05 * sin(T * 0.6);
    HYc = cos(headYaw);
    HYs = sin(headYaw);
    HPc = cos(headPitch);
    HPs = sin(headPitch);
    const clack = T % 5.2;
    const open = clack < 0.24 ? 0.1 * sin(Math.PI * clack / 0.24) : 0;
    BOc = cos(-open);
    BOs = sin(-open);
    BLINK = (T + 1.7) % 4.2 > 4.06;

    /* wind-driven bits */
    CREST=0.05*sin(T*7*wind)+0.03*sin(T*13.1);
    const ph=T*(4+wind*4);
    SC[0][0]=0.62; SC[0][1]=4.1; SC[0][2]=0.19;
    for (let i=1;i<7;i++){ const amp=0.035*i*(0.6+0.4*wind);
      SC[i][0]=0.62-0.2*i; SC[i][1]=4.1-0.025*i+amp*sin(ph-i*0.85); SC[i][2]=0.19+0.03*i+amp*0.55*cos(ph*0.8-i*0.9); }
    FWAG = 0.03*sin(T*11)*(sin(T*0.7)>0.4?1.6:0.25);
    TAILF = 0.05 * sin(T * 2.3) + 0.03 * sin(T * 5.1);
    REARON = fract(T * 1.6) < 0.45;
  }

  /* ---------------- shading ---------------- */
  const SCR={ch:' ',m:0,l:0};
  function shadeRig(px,py,pz,nx,ny,nz,mat,rdx,rdy,rdz){
    const diff=max(0,nx*LK[0]+ny*LK[1]+nz*LK[2]);
    const back=max(0,nx*SUN[0]+ny*SUN[1]+nz*SUN[2]);
    const ndv=max(0,-(nx*rdx+ny*rdy+nz*rdz)), fres=(1-ndv)*(1-ndv)*(1-ndv);
    let hx=LK[0]-rdx, hy=LK[1]-rdy, hz=LK[2]-rdz; const hl=sqrt(hx*hx+hy*hy+hz*hz);
    const sp=Math.pow(max(0,(nx*hx+ny*hy+nz*hz)/hl),28);
    let lum=0.1+0.66*diff+0.12*(0.5+0.5*ny);
    const rim=fres*back*1.5;
    let ch, m=mat;
    switch(mat){
      case 1: { lum*=0.95; const v=py*9, u=px*7+(floor(v)&1)*0.5;
        ch = (fract(v)<0.22 && fract(u)<0.75 && lum>0.25) ? (lum>0.6?'w':'v') : rampCh(RAMP,lum); break; }
      case 2: ch=rampCh(WING,lum); break;
      case 53: { const v=py*11+px*2.5; ch = fract(v)<0.3 ? (lum>0.45?'=':'-') : (fract(px*6)<0.18?'/':rampCh(WING,lum)); break; }
      case 3: { headX(0.3,0.3,0,tmp); const front=(px-NKX)*0.8>(-0.1) && nx>-0.15; if(!front || nx<-0.2) m=48;
        ch=rampCh(RAMP,lum); if (m===48 && fract(py*14)<0.3 && lum>0.2) ch='|'; break; }
      case 4: { headX(0.17,0.62,0,tmp); if (py>tmp[1]-0.02) m=49; ch=rampCh(RAMP,lum); break; }
      case 5: lum+=sp*0.6; ch=rampCh(BILLR,lum); break;
      case 6: lum+=sp*0.5; ch=rampCh(RAMP,lum*0.9+0.1); break;
      case 7: ch = fract(px*9+sin(py*25)*0.3)<0.17 ? '~' : rampCh(POUCH,lum); break;
      case 8: if (BLINK){ m=4; ch='-'; lum=0.8; } else { ch='O'; lum=0.75+sp; } break;
      case 9: if (BLINK){ m=4; ch='-'; lum=0.8; } else { ch='@'; lum=0.5; } break;
      case 10: lum+=sp*0.3; ch=rampCh(RAMP,lum); break;
      case 11: if (floor(px*5+py*2.2)&1) m=50; ch=rampCh(SCARF,lum); break;
      case 12: lum+=sp*1.1; ch = sp>0.55 ? '*' : rampCh(RAMP,lum); break;
      case 13: {
        const y=py*RLc+pz*RLs, z=-py*RLs+pz*RLc, pivot=steeringAxis(y);
        const front=px>0;
        const x=front ? pivot+(px-pivot)*steerCos+z*steerSin : px;
        const a=atan2(y-WY,x-(front?FWX:RWX))-(front?ST.frontWheel:ST.wheel);
        ch=fract(a*16/TAU)<0.35?'#':(lum>0.35?'@':'%'); lum*=0.8; break;
      }
      case 14: lum=lum*0.8+sp*1.3; ch = sp>0.5 ? '*' : rampCh(RAMP,lum); break;
      case 15: ch=rampCh(RAMP,lum); if (abs(pz)>0.08 && fract(px*14)<0.4) ch='+'; break;
      case 16: lum*=0.7; ch='#'; break;
      case 17: ch = ((floor(px*16)+floor(py*16)+floor(pz*16))&1) ? (lum>0.3?'X':'x') : (lum>0.3?'#':'+'); break;
      case 18: lum+=sp*0.6; ch = fract(py*18)<0.35 ? ')' : rampCh(RAMP,lum); break;
      case 19: ch='@'; lum=1; break;
      case 54: lum+=sp*0.8; ch = fract(px*9+py*7)<0.3 ? '=' : rampCh(RAMP,lum); break;
      case 56: ch = REARON?'@':'o'; lum = REARON?1:0.3; break;
      case 22: lum*=0.85; ch = fract(atan2(py-BBY,px-BBX)*12/TAU+ST.psi*12/TAU)<0.4 ? '*' : 'o'; break;
      default: ch=rampCh(RAMP,lum);
    }
    if (rim>0.32 && mat!==9 && mat!==56 && !(BLINK&&(mat===8))){ m=47; lum=clamp(lum*0.4+rim,0,1); if (ch===' '||ch==='.') ch=':'; }
    SCR.ch=ch; SCR.m=m; SCR.l=clamp(lum,0,1);
  }

  function putCell(c,r,dep,ch,m,l){
    c=Math.round(c); r=Math.round(r); if (c<0||r<0||c>=COLS||r>=ROWS) return;
    const k=r*COLS+c; if (dep<DEP[k]-0.025){ DEP[k]=dep; FCH[k]=ch; FM[k]=m; FL[k]=l; ISR[k]=0; }
  }
  function line3(ax,ay,az,bx,by,bz,m,l,chf){
    const p=proj(ax,ay,az), q=proj(bx,by,bz); if (!p||!q) return;
    const dc=q[0]-p[0], dr=q[1]-p[1], n=Math.ceil(max(abs(dc),abs(dr))*1.25)+1; if (n>500) return;
    let a=atan2(-dr*CH,dc*CW)*57.2958; if (a<0) a+=180; if (a>=180) a-=180;
    const g=slopeGlyph(a);
    for (let i=0;i<=n;i++){ const f=i/n; const ch=chf?chf(f):g; if (ch) putCell(p[0]+dc*f,p[1]+dr*f,mix(p[2],q[2],f),ch,m,l); }
  }
  const A=[0,0,0], B=[0,0,0];
  function rigLine(ax,ay,az,bx,by,bz,m,l,chf,transform=rigX){ transform(ax,ay,az,A); transform(bx,by,bz,B); line3(A[0],A[1],A[2],B[0],B[1],B[2],m,l,chf); }

  function drawOverlays(){
    /* rims, spokes, valve stems */
    for (const wx of [RWX,FWX]){
      const transform=wx===FWX ? frontX : rigX;
      const roll=wx===FWX ? ST.frontWheel : ST.wheel;
      for (let i=0;i<48;i++){ const a0=i/48*TAU, a1=(i+1)/48*TAU; rigLine(wx+0.9*cos(a0),WY+0.9*sin(a0),0,wx+0.9*cos(a1),WY+0.9*sin(a1),0,21,0.75,null,transform); }
      for (let i=0;i<16;i++){ const a=roll+i*TAU/16, s=(i&1)?0.06:-0.06;
        rigLine(wx+0.07*cos(a),WY+0.07*sin(a),s,wx+0.88*cos(a),WY+0.88*sin(a),0,21,0.5+0.3*(i&1),null,transform); }
      const va=roll+0.4; rigLine(wx+0.9*cos(va),WY+0.9*sin(va),0,wx+0.8*cos(va),WY+0.8*sin(va),0,14,0.9,null,transform);
      const ra=roll+2.2; transform(wx+0.55*cos(ra),WY+0.55*sin(ra),0.05,A); { const p=proj(A[0],A[1],A[2]); if (p) putCell(p[0],p[1],p[2]-0.05,'@',46,0.95); }
    }
    /* chain with moving links */
    const lp=ST.psi*1.3;
    rigLine(BBX,BBY+0.29,0.13,RWX,WY+0.12,0.13,22,0.7,f=>(floor(f*22+lp)&1)?'o':'-');
    rigLine(BBX,BBY-0.29,0.13,RWX,WY-0.12,0.13,22,0.6,f=>(floor(f*22-lp)&1)?'o':'-');
    /* brake cable, sweeping along the top tube */
    let px=1.0,py=2.82,pz=0.38;
    for (let i=1;i<=12;i++){ const t=i/12, u=1-t;
      const x=u*u*u*1.0+3*u*u*t*0.75+3*u*t*t*0.2+t*t*t*-0.42, y=u*u*u*2.82+3*u*u*t*2.95+3*u*t*t*2.47+t*t*t*2.36, z=u*u*u*0.38+3*u*u*t*0.25+3*u*t*t*0.06;
      rigLine(px,py,pz,x,y,z,22,0.55,null); px=x; py=y; pz=z; }
    /* scarf fringe */
    { const e=SC[6]; for (let j=-1;j<=1;j++) rigLine(e[0],e[1]+BOB,e[2],e[0]-0.18,e[1]+BOB+j*0.06+0.03*sin(T*14+j),e[2]+0.03*j,11,0.8,()=>(j===0?'~':'-')); }
    /* whisker of the culmen ridge on the bill */
    { headX(0.45,0.66,0,A); headX(1.6,0.2,0,B); line3(A[0],A[1],A[2],B[0],B[1],B[2],5,0.95,null); }
  }

  /* ---------------- edges: outline the silhouette with slope glyphs ---------------- */
  function edgeGlyph(sx,sy){ const ax=abs(sx), ay=abs(sy);
    if (ay<0.38*ax) return '|'; if (ax<0.38*ay) return sy>0?'-':'_'; return (sx*sy>0)?'\\':'/'; }

  /* screen-space box of the rig, to skip marching most sky/ground cells */
  function rigScreenBox(){
    let c0=1e9,c1=-1e9,r0=1e9,r1=-1e9;
    for (const x of [-2.9,2.7]) for (const y of [-0.1,5.6]) for (const z of [-1.45,1.45]){
      rigX(x,y,z,tmp); const p=proj(tmp[0],tmp[1],tmp[2]); if (!p) return [0,0,COLS-1,ROWS-1];
      c0=min(c0,p[0]); c1=max(c1,p[0]); r0=min(r0,p[1]); r1=max(r1,p[1]); }
    return [max(0,floor(c0)-1),max(0,floor(r0)-1),min(COLS-1,Math.ceil(c1)+1),min(ROWS-1,Math.ceil(r1)+1)];
  }

  function render() {
    DEP.fill(Infinity);
    ISR.fill(0);
    FCH.fill(' ');
    const [left, top, right, bottom] = rigScreenBox();

    // Only march rays through the screen bounds and bounding sphere of the bike.
    rigX(-0.1, 2.65, 0, tmp2);
    const ox = RO[0] - tmp2[0], oy = RO[1] - tmp2[1], oz = RO[2] - tmp2[2];
    const sphere = ox * ox + oy * oy + oz * oz - 3.5 * 3.5;
    for (let r = top; r <= bottom; r++) {
      const v = (1 - 2 * (r + 0.5) / ROWS) * TANF;
      for (let c = left; c <= right; c++) {
        const k = r * COLS + c;
        const u = (2 * (c + 0.5) / COLS - 1) * TANF * ASP;
        const x = FWD[0] + RGT[0] * u + UPV[0] * v;
        const y = FWD[1] + RGT[1] * u + UPV[1] * v;
        const z = FWD[2] + RGT[2] * u + UPV[2] * v;
        const length = sqrt(x*x + y*y + z*z);
        const dx = x / length, dy = y / length, dz = z / length;
        const b = ox * dx + oy * dy + oz * dz;
        const discriminant = b * b - sphere;
        if (discriminant <= 0) continue;
        const radius = sqrt(discriminant);
        let t = max(0, -b - radius);
        const far = -b + radius;

        for (let step = 0; step < 64 && t < far; step++) {
          const px = RO[0] + dx * t, py = RO[1] + dy * t, pz = RO[2] + dz * t;
          const distance = map(px, py, pz);
          if (distance >= 0.0016 * t) {
            t += distance * 0.92;
            continue;
          }

          const mat = MAT;
          const e = 0.003;
          const a = map(px + e, py - e, pz - e), b = map(px - e, py - e, pz + e);
          const c = map(px - e, py + e, pz - e), d = map(px + e, py + e, pz + e);
          const nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d;
          const normalLength = sqrt(nx * nx + ny * ny + nz * nz) || 1;
          shadeRig(px, py, pz, nx / normalLength, ny / normalLength, nz / normalLength, mat, dx, dy, dz);

          FCH[k] = SCR.ch;
          FM[k] = SCR.m;
          FL[k] = SCR.l;
          DEP[k] = t;
          ISR[k] = 1;
          PK[k] = mat;
          SNX[k] = (nx * RGT[0] + ny * RGT[1] + nz * RGT[2]) / normalLength;
          SNY[k] = (nx * UPV[0] + ny * UPV[1] + nz * UPV[2]) / normalLength;
          break;
        }
      }
    }

    /* silhouette pass */
    for (let r=0;r<ROWS;r++) for (let c=0;c<COLS;c++){ const k=r*COLS+c; if (!ISR[k]) continue;
      const m=PK[k]; if (m===8||m===9||m===19) continue;
      const d=DEP[k]+0.45;
      const edge = (c>0&&(!ISR[k-1]||DEP[k-1]>d)) || (c<COLS-1&&(!ISR[k+1]||DEP[k+1]>d)) || (r>0&&(!ISR[k-COLS]||DEP[k-COLS]>d)) || (r<ROWS-1&&(!ISR[k+COLS]||DEP[k+COLS]>d));
      if (edge){ FCH[k]=edgeGlyph(SNX[k],SNY[k]); FL[k]=max(FL[k],0.55)*0.95+0.05; }
    }
    drawOverlays();
    compose();
  }

  // Palette runs use only the glyphs generated by the renderer.
  const ESC = {'<': '&lt;', '>': '&gt;', '&': '&amp;'};
  function compose() {
    let html = '';
    for (let r = 0; r < ROWS; r++) {
      let run = '', current = -1;
      for (let c = 0; c < COLS; c++) {
        const k = r * COLS + c;
        const ch = FCH[k];
        if (ch === ' ') {
          run += ' ';
          continue;
        }

        const color = FM[k] * NSH + clamp(floor(FL[k] * NSH), 0, NSH - 1);
        if (color !== current) {
          if (run) html += current < 0 ? run : '<i class="c' + current + '">' + run + '</i>';
          run = '';
          current = color;
        }
        run += ESC[ch] || ch;
      }
      if (run) html += current < 0 ? run : '<i class="c' + current + '">' + run + '</i>';
      if (r + 1 < ROWS) html += '\n';
    }
    screen.innerHTML = html;
  }

  return ({seconds, distance, yaw, pitch, lean, steering = 0}) => {
    pose(seconds, distance, lean, steering);
    setCamera(yaw, pitch);
    render();
  };
}
