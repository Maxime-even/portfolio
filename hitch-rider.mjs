/*
 * ASCII renderer adapted from ChetasLua’s pelican.ride and the Maxime-even/portfolio adaptation.
 * https://github.com/ChetasLua/pelican-ride
 * Human model and hitchhiking gesture are original geometry.
 *
 * MIT License
 *
 * Copyright (c) 2026 ChetasLua
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

export function createHitchhikerRenderer(screen) {
  const TAU=Math.PI*2, sqrt=Math.sqrt, sin=Math.sin, cos=Math.cos, abs=Math.abs, min=Math.min, max=Math.max, floor=Math.floor;
  const clamp=(v,a,b)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t;
  const fract=x=>x-floor(x);

  const MATS = {
    7:['#7a2e24','#ffa07c'],
    9:['#040404','#141414'],
    10:['#7a3a10','#ffa850'],
    12:['#0b4a4a','#52f2de'],
    14:['#4a5566','#f4f9ff'],
    15:['#3a1e0e','#c8803f'],
    17:['#4a2e10','#ecb86a'],
    21:['#4f5b6b','#e2ebf8'],
    22:['#353944','#a0a8b8'],
    23:['#1f2c42','#86acdc'],
    24:['#4a3a24','#d2b07e'],
    30:['#353b52','#eef0ff'],
    45:['#36405a','#8c98b4'],
    47:['#8a3a10','#ffc678'],
    54:['#0e3a2a','#5af0a0'],
    56:['#3a0606','#ff2a2a']
  };
  const NSH=6;
  screen.setAttribute('data-ascii-hitchhiker', '');
  const palette = document.createElement('style');
  for (const [material, [dark, light]] of Object.entries(MATS)) {
    const rgb = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    const low = rgb(dark), high = rgb(light);
    for (let shade = 0; shade < NSH; shade++) {
      const fraction = Math.pow(shade / (NSH - 1), 0.85);
      const color = low.map((channel, i) => Math.round(mix(channel, high[i], fraction)));
      palette.textContent += '[data-ascii-hitchhiker] .c' + (material * NSH + shade) +
        '{color:rgb(' + color.join(',') + ')}';
    }
  }
  if (!document.querySelector('#ascii-hitchhiker-palette')) {
    palette.id = 'ascii-hitchhiker-palette';
    document.head.append(palette);
  }

  const COLS = 60, ROWS = 34, CW = 0.6, CH = 1;
  const NC = COLS * ROWS, ASP = COLS * CW / (ROWS * CH);
  const DEP = new Float32Array(NC);
  const ISR = new Uint8Array(NC), FM = new Uint8Array(NC), PK = new Uint8Array(NC);
  const FCH = new Array(NC), FL = new Float32Array(NC);
  const SNX = new Float32Array(NC), SNY = new Float32Array(NC);

  const RAMP = " .:-=+*#%@", WING = " .,-~=#%";
  const rampCh=(r,l)=>r[clamp(Math.round(l*(r.length-1)),0,r.length-1)];
  /* ---------------- SDF primitives ---------------- */
  function sEll(x,y,z,a,b,c){ const ia=1/a, ib=1/b, ic=1/c, X=x*ia, Y=y*ib, Z=z*ic, k0=sqrt(X*X+Y*Y+Z*Z);
    const X2=X*ia, Y2=Y*ib, Z2=Z*ic, k1=sqrt(X2*X2+Y2*Y2+Z2*Z2); return k1<1e-9? -min(a,b,c) : k0*(k0-1)/k1; }
  function sCone(px,py,pz,ax,ay,az,bx,by,bz,ra,rb){ const pax=px-ax,pay=py-ay,paz=pz-az,bax=bx-ax,bay=by-ay,baz=bz-az;
    let h=(pax*bax+pay*bay+paz*baz)/(bax*bax+bay*bay+baz*baz); h=h<0?0:h>1?1:h;
    const dx=pax-bax*h, dy=pay-bay*h, dz=paz-baz*h; return sqrt(dx*dx+dy*dy+dz*dz)-(ra+(rb-ra)*h); }
  function smin(a,b,k){ const h=max(k-abs(a-b),0)/k; return min(a,b)-h*h*k*0.25; }

  // Coordinates use +Y for up and +Z for the face.
  const LOOP = 5.2;
  const smooth = t => { t = clamp(t, 0, 1); return t*t*(3-2*t); };
  let elbow, wrist, palm, thumbBase, thumbJoint, thumbTip, fingers, sway, headCos, headSin, blink;

  function pose(time) {
    const phase = ((time % LOOP) + LOOP) % LOOP;
    const wave = TAU * phase / LOOP;
    const arm = smooth((phase-0.65)/0.88) * (1-smooth((phase-3.54)/0.86));
    const thumb = smooth((phase-1.10)/0.48) * (1-smooth((phase-3.22)/0.49));
    const upperAngle = mix(-1.32,-0.28,arm);
    const lowerAngle = mix(-1.41,0.27,arm);
    sway = 0.045*sin(wave);
    const shoulder = [0.64+sway,4.32,0.02];
    elbow = [shoulder[0]+0.72*cos(upperAngle),shoulder[1]+0.72*sin(upperAngle),0.12];
    wrist = [elbow[0]+0.68*cos(lowerAngle),elbow[1]+0.68*sin(lowerAngle),0.27];
    palm = [wrist[0]+0.17*cos(lowerAngle),wrist[1]+0.17*sin(lowerAngle),0.29];
    thumbBase = [palm[0]-0.06,palm[1]+0.08,0.38];
    const thumbAngle = mix(-0.2,1.66,thumb) + 0.17*(lowerAngle-0.27);
    thumbJoint = [thumbBase[0]+0.24*cos(thumbAngle),thumbBase[1]+0.24*sin(thumbAngle),0.38];
    thumbTip = [thumbJoint[0]+0.20*cos(thumbAngle+0.13),thumbJoint[1]+0.20*sin(thumbAngle+0.13),0.35];
    fingers = [-0.12,-0.027,0.066].map(offset => [
      palm[0]+0.105*cos(lowerAngle)-offset*sin(lowerAngle),
      palm[1]+0.105*sin(lowerAngle)+offset*cos(lowerAngle),0.405
    ]);
    const headAngle = -0.10+0.21*sin(wave-0.6);
    headCos = cos(headAngle);
    headSin = sin(headAngle);
    blink = phase > 2.64 && phase < 2.78;
  }

  let MAT = 0;
  let best;
  function surface(distance, material) {
    if (distance < best) {
      best = distance;
      MAT = material;
    }
  }

  function map(x,y,z) {
    best = 1e9;
    MAT = 0;
    // Keep the upper body intact while shortening the legs below the hips.
    y += 0.53;
    const legY = y < 3.27 ? (y-0.64)*(3.27/2.63) : y;
    const shoeY = (y-0.54)*1.46;
    const bodyX = x-sway*clamp((y-2.6)/1.7,0,1);

    // Jeans, cuffs, hiking boots and soles.
    for (const side of [-1,1]) {
      const ankle = side*0.43;
      const footZ = side*0.13;
      surface(sCone(x,legY,z,side*0.26,2.77,0,side*0.32,1.52,0.08+footZ,0.31,0.23),23);
      surface(sCone(x,legY,z,side*0.32,1.52,0.08+footZ,ankle,0.49,footZ,0.23,0.18),23);
      surface(sEll(x-ankle,legY-0.49,z-footZ,0.185,0.14,0.19),21);
      surface(sCone(x,y,z,ankle,0.94,footZ,ankle,1.08,footZ,0.15,0.135),15);
      surface(sEll(x-ankle,shoeY-0.29,z-0.18-footZ,0.225,0.205,0.42),15);
      surface(sEll(x-ankle,shoeY-0.12,z-0.19-footZ,0.237,0.055,0.44),22);
      surface(sEll(x-ankle,shoeY-0.38,z-0.45-footZ,0.185,0.125,0.19),24);
    }
    surface(sEll(x,y-2.74,z,0.55,0.35,0.34),23);

    // Outdoor jacket, zipper, pockets and buckled backpack straps.
    surface(smin(sEll(bodyX,y-3.88,z,0.67,0.79,0.38),
      sEll(bodyX,y-3.24,z,0.55,0.49,0.35),0.17),12);
    surface(sEll(bodyX,y-3.0,z,0.53,0.13,0.34),54);
    surface(sCone(bodyX,y,z,0,3.0,0.27,0,4.51,0.27,0.026,0.034),22);
    surface(sEll(bodyX,y-4.47,z,0.34,0.17,0.30),54);
    surface(sEll(bodyX,y-3.83,z+0.55,0.75,0.92,0.54),17);
    surface(sEll(bodyX,y-3.60,z+0.94,0.60,0.46,0.27),24);
    surface(sEll(bodyX,y-4.57,z+0.62,0.66,0.26,0.49),15);
    for (const side of [-1,1]) {
      surface(sCone(bodyX,y,z,side*0.39,4.47,0.12,side*0.39,3.72,0.335,0.075,0.058),24);
      surface(sCone(bodyX,y,z,side*0.39,3.72,0.335,side*0.50,3.17,0.16,0.058,0.04),24);
      surface(sEll(bodyX-side*0.39,y-3.88,z-0.37,0.082,0.12,0.045),14);
      surface(sCone(bodyX,y,z,side*0.25,3.29,0.32,side*0.46,3.48,0.24,0.025,0.025),54);
    }

    // Relaxed arm, then the articulated shoulder, elbow, wrist and thumb.
    surface(sCone(bodyX,y,z,-0.53,4.30,0,-0.77,3.58,0.065,0.235,0.162),12);
    surface(sCone(bodyX,y,z,-0.77,3.58,0.065,-0.81,2.94,0.28,0.164,0.112),12);
    surface(sEll(bodyX+0.81,y-2.96,z-0.28,0.131,0.125,0.132),54);
    surface(sEll(bodyX+0.815,y-2.75,z-0.31,0.14,0.23,0.137),7);

    const wx = wrist[0], wy = wrist[1], wz = wrist[2];
    surface(sCone(x,y,z,0.53+sway,4.32,0.02,...elbow,0.235,0.16),12);
    surface(sCone(x,y,z,...elbow,wx,wy,wz,0.16,0.115),12);
    surface(sCone(x,y,z,mix(elbow[0],wx,0.86),mix(elbow[1],wy,0.86),
      mix(elbow[2],wz,0.86),wx,wy,wz,0.13,0.119),54);
    surface(sCone(x,y,z,wx,wy,wz,...palm,0.106,0.155),7);
    surface(sEll(x-palm[0],y-palm[1],z-palm[2],0.229,0.164,0.147),7);
    for (const [fx,fy,fz] of fingers) surface(sEll(x-fx,y-fy,z-fz,0.128,0.046,0.043),10);
    surface(sCone(x,y,z,...thumbBase,...thumbJoint,0.104,0.092),7);
    surface(sCone(x,y,z,...thumbJoint,...thumbTip,0.093,0.077),10);

    // Face and cap share the same local rotation.
    surface(sEll(bodyX,y-4.55,z,0.21,0.28,0.23),7);
    const hx = bodyX*headCos-z*headSin;
    const hz = bodyX*headSin+z*headCos;
    const hy = y-5.06;
    surface(smin(sEll(hx,hy,hz,0.435,0.56,0.394),
      sEll(hx,hy+0.24,hz-0.09,0.335,0.29,0.326),0.13),7);
    surface(sEll(abs(hx)-0.414,hy+0.03,hz-0.015,0.109,0.16,0.115),10);
    surface(sEll(hx,hy+0.035,hz-0.367,0.108,0.145,0.132),10);
    surface(sEll(hx,hy+0.219,hz-0.323,0.158,0.035,0.040),15);
    surface(sEll(abs(hx)-0.178,hy-0.084,hz-0.342,0.082,blink?0.013:0.039,0.038),9);
    surface(sEll(abs(hx)-0.18,hy-0.17,hz-0.33,0.105,0.025,0.036),15);
    surface(sEll(hx,hy-0.255,hz+0.08,0.45,0.29,0.398),15);
    surface(max(sEll(hx,hy-0.36,hz+0.022,0.397,0.244,0.349),0.282-hy),30);
    surface(sEll(hx,hy-0.290+0.24*hx*hx,hz-0.315,0.357,0.035,0.360),45);
    surface(sEll(hx,hy-0.59,hz+0.022,0.055,0.024,0.055),45);
    surface(sEll(hx,hy-0.431,hz-0.302,0.132,0.109,0.052),56);
    return best;
  }

  /* Perspective rays show the front and rear wheels at different depths. */
  let RO = [0, 0, 0], FWD = [0, 0, -1], RGT = [1, 0, 0], UPV = [0, 1, 0];
  const TGT = [0.37, 2.62, 0], CAMERA_DISTANCE = 9.5;
  const TANF = 4.55 / CAMERA_DISTANCE;
  function setCamera(yaw, pitch) {
    const cp = cos(pitch), sp = sin(pitch), cy = cos(yaw), sy = sin(yaw);
    RO = [TGT[0] + CAMERA_DISTANCE * cp * sy, TGT[1] + CAMERA_DISTANCE * sp, TGT[2] + CAMERA_DISTANCE * cp * cy];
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

  /* ---------------- shading ---------------- */
  const SCR={ch:' ',m:0,l:0};
  function shadeRig(px,py,pz,nx,ny,nz,mat,rdx,rdy,rdz){
    const diff=max(0,nx*LK[0]+ny*LK[1]+nz*LK[2]);
    const back=max(0,nx*SUN[0]+ny*SUN[1]+nz*SUN[2]);
    const ndv=max(0,-(nx*rdx+ny*rdy+nz*rdz)), fres=(1-ndv)*(1-ndv)*(1-ndv);
    const hx=LK[0]-rdx, hy=LK[1]-rdy, hz=LK[2]-rdz; const hl=sqrt(hx*hx+hy*hy+hz*hz);
    const sp=Math.pow(max(0,(nx*hx+ny*hy+nz*hz)/hl),28);
    let lum=0.1+0.66*diff+0.12*(0.5+0.5*ny);
    const rim=fres*back*1.5;
    let ch, m=mat;
    switch (mat) {
      case 7: ch = rampCh(RAMP,lum*0.83+0.05); break;
      case 9: ch = blink ? '-' : 'o'; lum = 0.24; break;
      case 12: {
        const seam = fract(py*10+px*1.6)<0.20;
        ch = seam && lum>0.27 ? (lum>0.48?'=':'-') : rampCh(WING,lum);
        break;
      }
      case 17:
      case 24:
        ch = (floor(px*18)+floor(py*16)+floor(pz*14))&1
          ? rampCh(' .:-+xX%',lum) : rampCh(RAMP,lum);
        break;
      case 23:
        ch = fract(py*13-px*6)<0.27 ? rampCh(' .:/=+#%',lum) : rampCh(WING,lum);
        break;
      case 30: ch = rampCh(RAMP,lum); break;
      case 56: ch = 'o'; lum = 0.96; break;
      default: ch = rampCh(RAMP,lum+sp*0.17);
    }
    if (rim>0.32 && mat!==9 && mat!==56) {
      m=47;
      lum=clamp(lum*0.4+rim,0,1);
      if (ch===' '||ch==='.') ch=':';
    }
    SCR.ch=ch; SCR.m=m; SCR.l=clamp(lum,0,1);
  }

  /* ---------------- edges: outline the silhouette with slope glyphs ---------------- */
  function edgeGlyph(sx,sy){ const ax=abs(sx), ay=abs(sy);
    if (ay<0.38*ax) return '|'; if (ax<0.38*ay) return sy>0?'-':'_'; return (sx*sy>0)?'\\':'/'; }

  /* screen-space box of the rig, to skip marching most sky/ground cells */
  function personScreenBox(){
    let c0=1e9,c1=-1e9,r0=1e9,r1=-1e9;
    for (const x of [-1.25,2.85]) for (const y of [-0.03,5.40]) for (const z of [-1.27,0.78]){
      const p=proj(x,y,z); if (!p) return [0,0,COLS-1,ROWS-1];
      c0=min(c0,p[0]); c1=max(c1,p[0]); r0=min(r0,p[1]); r1=max(r1,p[1]); }
    return [max(0,floor(c0)-1),max(0,floor(r0)-1),min(COLS-1,Math.ceil(c1)+1),min(ROWS-1,Math.ceil(r1)+1)];
  }

  function render() {
    let badgeCell = -1;
    let badgeDepth = Infinity;
    DEP.fill(Infinity);
    ISR.fill(0);
    FCH.fill(' ');
    const [left, top, right, bottom] = personScreenBox();

    // Only march rays through the screen bounds and bounding sphere of the person.
    const ox = RO[0] - 0.30, oy = RO[1] - 2.62, oz = RO[2];
    const sphere = ox * ox + oy * oy + oz * oz - 3.32 * 3.32;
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
          if (mat === 56 && t < badgeDepth) {
            badgeCell = k;
            badgeDepth = t;
          }
          shadeRig(px, py, pz, nx / normalLength, ny / normalLength, nz / normalLength, mat === 56 ? 30 : mat, dx, dy, dz);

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
      const m=PK[k]; if (m===9||m===56) continue;
      const d=DEP[k]+0.45;
      const edge = (c>0&&(!ISR[k-1]||DEP[k-1]>d)) || (c<COLS-1&&(!ISR[k+1]||DEP[k+1]>d)) || (r>0&&(!ISR[k-COLS]||DEP[k-COLS]>d)) || (r<ROWS-1&&(!ISR[k+COLS]||DEP[k+COLS]>d));
      if (edge){ FCH[k]=edgeGlyph(SNX[k],SNY[k]); FL[k]=max(FL[k],0.55)*0.95+0.05; }
    }
    if (badgeCell >= 0) {
      FCH[badgeCell] = 'o';
      FM[badgeCell] = 56;
      FL[badgeCell] = 1;
    }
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

  return ({time = 0, yaw = -0.55, pitch = 0.36} = {}) => {
    pose(time);
    setCamera(yaw, pitch);
    render();
  };
}
