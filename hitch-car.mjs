/* Car geometry with the pelican.ride ASCII renderer adapted by Maxime-even/portfolio.

MIT License

Copyright (c) 2026 ChetasLua

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/

export function createCarRenderer(screen) {
  const TAU=Math.PI*2, sqrt=Math.sqrt, sin=Math.sin, cos=Math.cos, abs=Math.abs, min=Math.min, max=Math.max, floor=Math.floor, atan2=Math.atan2;
  const clamp=(v,a,b)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t;

  /* ---------------- palette: every material gets 6 shades ---------------- */
  const MATS = {
    12: ['#811531', '#ff805f'], // paint
    13: ['#282438', '#78758a'], // rubber
    14: ['#68758e', '#eaf5ff'], // alloy
    16: ['#201e2e', '#625973'], // grille and trim
    19: ['#eaa44f', '#fff5c3'], // headlights
    23: ['#143459', '#729dd7'], // side windows
    43: ['#12577e', '#aceeff'], // windshield
    45: ['#373c79', '#9db7ef'], // rear glass
    47: ['#a43646', '#ffad86'], // paint rim light
    56: ['#a90033', '#ff4760'], // taillights
    57: ['#941b37', '#ff9d73'], // rear wing
  };
  const NSH=6;
  const palette = document.createElement('style');
  for (const [material, [dark, light]] of Object.entries(MATS)) {
    const rgb = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    const low = rgb(dark), high = rgb(light);
    for (let shade = 0; shade < NSH; shade++) {
      const fraction = Math.pow(shade / (NSH - 1), 0.85);
      const color = low.map((channel, i) => Math.round(mix(channel, high[i], fraction)));
      palette.textContent += '.trip-car .c' + (material * NSH + shade) +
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
  const RAMP = " .:-=+*#%@";
  const rampCh = (ramp, lum) => ramp[clamp(Math.round(lum * (ramp.length - 1)), 0, ramp.length - 1)];

  // Coordinates use X along the car, Y up, and Z across the axle.
  const AXLE = 1.64, WHEEL_Y = 0.53, TIRE_RADIUS = 0.52, WHEEL_Z = 0.99;
  let roll = 0, leanCos = 1, leanSin = 0, steerCos = 1, steerSin = 0;
  let MAT = 0;

  function box(x, y, z, width, height, depth, round = 0) {
    const a = abs(x) - width, b = abs(y) - height, c = abs(z) - depth;
    return Math.hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - round;
  }

  function map(x, worldY, worldZ) {
    const y = worldY * leanCos + worldZ * leanSin;
    const z = worldZ * leanCos - worldY * leanSin;
    const side = abs(z);
    const axle = x > 0 ? AXLE : -AXLE;
    const axleX = x - axle, axleY = y - WHEEL_Y;

    // Rounded rocker panels, tapered nose, and raised fenders.
    const nose = max(0, x - 1.32);
    let body = box(x, y - 0.85, z, 2.26, 0.35, 0.96, 0.15);
    body = max(body, (y - 1.34 + 0.21 * nose) / 1.022,
      (side - 1.10 + 0.12 * nose) / 1.008);
    const arch = max(Math.hypot(axleX, axleY) - 0.63, 0.63 - side);
    body = max(body, -arch);
    let best = body;
    MAT = 12;

    const spoilerX = x + 2.12;
    const support = box(spoilerX, y - 1.46, side - 0.60, 0.091, 0.24, 0.052, 0.023);
    if (support < best) { best = support; MAT = 16; }

    const blade = box(spoilerX, y - 1.71 - spoilerX * 0.22, z, 0.23, 0.05, 0.91, 0.034);
    const endplate = box(spoilerX + 0.04, y - 1.71, side - 0.92, 0.23, 0.114, 0.036, 0.024);
    const wing = min(blade, endplate);
    if (wing < best) { best = wing; MAT = 57; }

    // Each glass panel is inset inside its own face of the roof shell.
    const front = (x + 1.23 * (y - 1.30) - 1.07) / 1.586;
    const rear = (-x + 1.32 * (y - 1.30) - 1.90) / 1.656;
    const flank = (side + 0.26 * (y - 1.30) - 0.88) / 1.034;
    const cabin = max(front, rear, flank, y - 2.00, 1.23 - y);
    if (cabin - 0.035 < best) {
      best = cabin - 0.035;
      MAT = 12;
      if (y > 1.39 && y < 1.93) {
        const glassWidth = 0.80 - 0.26 * (y - 1.30);
        if (front === cabin && side < glassWidth) MAT = 43;
        if (rear === cabin && side < glassWidth && y > 1.47) MAT = 45;
        const pillarX = -0.32 - (y - 1.34) * 0.27;
        if (flank === cabin && max(front, rear) < -0.075 && abs(x - pillarX) > 0.07) MAT = 23;
      }
    }

    const bumper = box(x - 2.32, y - 0.73, z, 0.12, 0.095, 0.56, 0.04);
    const rearTrim = box(x + 2.34, y - 0.66, z, 0.12, 0.085, 0.77, 0.035);
    const sill = box(x + 0.02, y - 0.51, side - 0.98, 1.02, 0.048, 0.095, 0.028);
    const trim = min(bumper, rearTrim, sill);
    if (trim < best) { best = trim; MAT = 16; }

    const rearPlate = box(x + 2.47, y - 0.84, z, 0.02, 0.068, 0.26, 0.018);
    if (rearPlate < best) { best = rearPlate; MAT = 14; }

    const handle = box(x + 0.49, y - 1.23, side - 1.055, 0.15, 0.023, 0.04, 0.025);
    if (handle < best) { best = handle; MAT = 14; }

    const headlight = box(x - 2.13, y - 1.02, side - 0.68, 0.25, 0.056, 0.22, 0.05);
    if (headlight < best) { best = headlight; MAT = 19; }
    const taillight = box(x + 2.33, y - 1.10, side - 0.65, 0.075, 0.065, 0.28, 0.035);
    if (taillight < best) { best = taillight; MAT = 56; }

    const mirror = box(x - 0.62, y - 1.44, side - 0.98, 0.12, 0.039, 0.135, 0.04);
    if (mirror < best) { best = mirror; MAT = 12; }

    const wheelZ = z - (z < 0 ? -WHEEL_Z : WHEEL_Z);
    const tireX = axle > 0 ? axleX * steerCos + wheelZ * steerSin : axleX;
    const tireZ = axle > 0 ? wheelZ * steerCos - axleX * steerSin : wheelZ;
    const r = Math.hypot(tireX, axleY);
    const outside = z < 0 ? -tireZ : tireZ;
    const tire = max(r - (TIRE_RADIUS - 0.042), abs(tireZ) - 0.122, 0.319 - r) - 0.042;
    if (tire < best) { best = tire; MAT = 13; }

    const rim = max(r - 0.32, abs(tireZ) - 0.127);
    if (rim < best) {
      best = rim;
      const spoke = abs(cos(5 * (atan2(axleY, tireX) - roll))) > 0.79;
      MAT = outside > 0 && (r < 0.097 || r > 0.264 || spoke) ? 14 : 16;
    }
    return best;
  }

  function rigX(x, y, z, result) {
    result[0] = x;
    result[1] = y * leanCos - z * leanSin;
    result[2] = y * leanSin + z * leanCos;
  }
  /* Perspective rays show the front and rear wheels at different depths. */
  let RO = [0, 0, 0], FWD = [0, 0, -1], RGT = [1, 0, 0], UPV = [0, 1, 0];
  const TGT = [0, 1.03, 0], CAMERA_DISTANCE = 9.5;
  const TANF = 3.02 / CAMERA_DISTANCE;
  function setCamera(yaw, pitch) {
    const cp = cos(pitch), sp = sin(pitch), cy = cos(yaw), sy = sin(yaw);
    RO = [TGT[0] + CAMERA_DISTANCE * cp * sy, TGT[1] + CAMERA_DISTANCE * sp, CAMERA_DISTANCE * cp * cy];
    FWD = [-cp * sy, -sp, -cp * cy];
    RGT = [cy, 0, -sy];
    UPV = [-sp * sy, cp, -sp * cy];
  }

  /* ---------------- lights ---------------- */
  const nrm=v=>{ const l=Math.hypot(...v); return v.map(x=>x/l); };
  const LK=nrm([0.32,0.76,0.58]);        // key light (front, warm white)
  const SUN=nrm([-0.62,0.13,-0.78]);     // visible setting sun behind the rig

  const SCR = {ch: ' ', m: 0, l: 0};
  function shadeRig(nx, ny, nz, mat, rdx, rdy, rdz) {
    const diffuse = max(0, nx * LK[0] + ny * LK[1] + nz * LK[2]);
    const back = max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
    const fresnel = (1 - max(0, -(nx * rdx + ny * rdy + nz * rdz))) ** 3;
    const hx = LK[0] - rdx, hy = LK[1] - rdy, hz = LK[2] - rdz;
    const shine = max(0, (nx * hx + ny * hy + nz * hz) / Math.hypot(hx, hy, hz)) ** 28;
    let lum = 0.1 + 0.66 * diffuse + 0.12 * (0.5 + 0.5 * ny);
    let ch;
    switch (mat) {
      case 12:
        lum += 1.1 * shine;
        ch = shine > 0.55 ? '*' : rampCh(RAMP, lum);
        break;
      case 13:
        lum = lum * 0.78 + 0.12;
        ch = diffuse > 0.32 ? '%' : '#';
        break;
      case 14:
        lum = lum * 0.8 + 0.25 + 1.3 * shine;
        ch = shine > 0.5 ? '*' : rampCh(RAMP, lum);
        break;
      case 16:
        lum *= 0.65;
        ch = diffuse > 0.3 ? '=' : ':';
        break;
      case 19: lum = 1; ch = '@'; break;
      case 43:
      case 45:
        lum = 0.36 + 0.43 * diffuse + 0.25 * shine + 0.25 * fresnel;
        ch = rampCh(" .:-=+*#", lum);
        break;
      case 56: lum = 0.94; ch = 'o'; break;
      default:
        lum = lum * 0.68 + 0.65 * shine + 0.24 * fresnel;
        ch = rampCh(RAMP, lum);
    }
    const rim = fresnel * back * 1.5;
    if (rim > 0.32 && mat === 12) {
      mat = 47;
      lum = lum * 0.4 + rim;
      if (ch === ' ' || ch === '.') ch = ':';
    }
    SCR.ch = ch;
    SCR.m = mat;
    SCR.l = clamp(lum, 0, 1);
  }
  /* ---------------- edges: outline the silhouette with slope glyphs ---------------- */
  function edgeGlyph(sx,sy){ const ax=abs(sx), ay=abs(sy);
    if (ay<0.38*ax) return '|'; if (ax<0.38*ay) return sy>0?'-':'_'; return (sx*sy>0)?'\\':'/'; }

  function render() {
    DEP.fill(Infinity);
    ISR.fill(0);
    FCH.fill(' ');


    // Only march rays through the screen bounds and bounding sphere of the car.
    const center = [0, 0, 0];
    rigX(0, 1.03, 0, center);
    const ox = RO[0] - center[0], oy = RO[1] - center[1], oz = RO[2] - center[2];
    const sphere = ox * ox + oy * oy + oz * oz - 2.95 * 2.95;
    for (let r = 0; r < ROWS; r++) {
      const v = (1 - 2 * (r + 0.5) / ROWS) * TANF;
      for (let c = 0; c < COLS; c++) {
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
          shadeRig(nx / normalLength, ny / normalLength, nz / normalLength, mat, dx, dy, dz);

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
      const m=PK[k]; if (m===19||m===56) continue;
      const d=DEP[k]+0.45;
      const edge = (c>0&&(!ISR[k-1]||DEP[k-1]>d)) || (c<COLS-1&&(!ISR[k+1]||DEP[k+1]>d)) || (r>0&&(!ISR[k-COLS]||DEP[k-COLS]>d)) || (r<ROWS-1&&(!ISR[k+COLS]||DEP[k+COLS]>d));
      if (edge){ FCH[k]=edgeGlyph(SNX[k],SNY[k]); FL[k]=max(FL[k],0.55)*0.95+0.05; }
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

  return ({distance = 0, yaw = 0.6, pitch = 0.36, lean = 0, steering = 0} = {}) => {
    roll = (roll - distance / TIRE_RADIUS) % TAU;
    leanCos = cos(lean);
    leanSin = sin(lean);
    steerCos = cos(steering);
    steerSin = sin(steering);
    setCamera(yaw, pitch);
    render();
  };
}
