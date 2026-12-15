import {createCarRenderer} from "./hitch-car.mjs";
import {createHitchhikerRenderer} from "./hitch-rider.mjs";
import {land, points, stops, ferry} from "./hitch-map-data.mjs";

const map = document.querySelector("#trip-map");
const car = document.querySelector("#trip-car");
const rider = document.querySelector("#trip-rider");
const fireworks = document.querySelector("#trip-fireworks");
const control = document.querySelector("#trip-control");
const status = document.querySelector("#trip-stop");
const settings = matchMedia("(prefers-reduced-motion: reduce)");
const width = 760;
const height = 635;
const pickup = 2.5;
const drive = 24;
const finale = 2.4;
const endTime = pickup + drive + finale;

function svg(tag, attributes, text = "") {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.textContent = text;
  map.append(element);
  return element;
}

function path(vertices) {
  return vertices.map(([x, y], i) => (i ? "L" : "M") + x + " " + y).join(" ");
}

for (const [outline, accent] of land) {
  svg("path", {d: outline, class: accent ? "trip-land trip-land-tint" : "trip-land", "fill-rule": "evenodd"});
}
for (const [text, x, y] of [["FRANCE", 210, 568], ["GERMANY", 510, 458], ["DENMARK", 468, 292], ["SWEDEN", 610, 100], ["BALTIC SEA", 640, 290]]) {
  svg("text", {x, y, class: "trip-country", "text-anchor": "middle"}, text);
}

const parts = [
  {from: 0, to: ferry[0], sea: false},
  {from: ferry[0], to: ferry[1], sea: true},
  {from: ferry[1], to: points.length - 1, sea: false}
];
for (const part of parts) {
  const d = path(points.slice(part.from, part.to + 1));
  svg("path", {d, class: part.sea ? "trip-base trip-ferry" : "trip-base"});
  part.trace = svg("path", {d, class: part.sea ? "trip-trace trip-ferry" : "trip-trace"});
}
const labels = new Map([
  ["Rennes", [-8, 21]], ["Mont-Saint-Michel", [9, -11]],
  ["Saint-Hippolyte", [-10, 22]], ["Karlsruhe", [12, 12]],
  ["Hambourg", [-10, 22]], ["Lübeck–Travemünde", [-12, -14]],
  ["Trelleborg", [12, 16]], ["Helsingborg", [-12, -8]],
  ["Jönköping", [-13, 16]], ["Stockholm", [-10, -13]]
]);
for (const stop of stops) {
  const [x, y] = points[stop.index];
  const offset = labels.get(stop.name);
  const marker = svg("circle", {cx: x, cy: y, r: offset ? 4.2 : 2.4, class: offset ? "trip-major" : "trip-node"});
  const name = document.createElementNS("http://www.w3.org/2000/svg", "title");
  name.textContent = stop.name;
  marker.append(name);
  if (offset) {
    const [dx, dy] = offset;
    const minor = !["Rennes", "Mont-Saint-Michel", "Saint-Hippolyte", "Hambourg", "Stockholm"].includes(stop.name);
    svg("text", {x: x + dx, y: y + dy, class: minor ? "trip-label trip-secondary-label" : "trip-label", "text-anchor": dx < 0 ? "end" : "start"}, stop.name);
  }
}
const finish = points.at(-1);
const [flagX, flagY] = finish;
const flag = svg("path", {d: "M0 0 V-25 L17 -21 L0 -15 Z", transform: "translate(" + flagX + " " + flagY + ")", class: "trip-flag"});

const distances = [0];
for (let i = 1; i < points.length; i++) {
  distances.push(distances.at(-1) + Math.hypot(points[i][0] - points[i-1][0], points[i][1] - points[i-1][1]));
}
const total = distances.at(-1);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function at(distance) {
  let left = 0, right = points.length - 1;
  while (left + 1 < right) {
    const middle = (left + right) >> 1;
    if (distances[middle] <= distance) left = middle;
    else right = middle;
  }
  const span = distances[right] - distances[left];
  const fraction = span ? clamp((distance - distances[left]) / span, 0, 1) : 0;
  return points[left].map((p, i) => p + (points[right][i] - p) * fraction);
}
function position(element, [x, y]) {
  element.style.left = x / width * 100 + "%";
  element.style.top = y / height * 100 + "%";
}

const drawCar = createCarRenderer(car);
const drawRider = createHitchhikerRenderer(rider);
const origin = points[0];
position(rider, [origin[0] - 13, origin[1] + 4]);
position(fireworks, [finish[0] - 15, finish[1] - 5]);
let elapsed = 0;
let last = 0;
let frame = 0;
let lastSprite = -Infinity;
let lastDistance = 0;

function burst(age) {
  const grid = Array.from({length: 12}, () => Array(27).fill(" "));
  for (let i = 0; i < 27; i++) {
    const time = age - (i % 3) * .32;
    if (time < 0 || time > 1.15) continue;
    const angle = 2 * Math.PI * i / 27;
    const reach = 2 + time * (7 + i % 4);
    const x = Math.round(13 + reach * Math.cos(angle));
    const y = Math.round(5 + .44 * reach * Math.sin(angle) + time);
    if (grid[y]?.[x] !== undefined) grid[y][x] = time < .32 ? "*" : time < .7 ? "+" : ".";
  }
  fireworks.textContent = grid.map(row => row.join("")).join("\n");
}

function draw(time) {
  const distance = total * clamp((time - pickup) / drive, 0, 1);
  const moving = time >= pickup && distance < total;
  rider.hidden = time >= pickup;
  rider.style.opacity = String(clamp((pickup - time) / .23, 0, 1));
  car.hidden = time < .48 || distance >= total;
  fireworks.hidden = distance < total || time >= endTime;
  flag.style.visibility = distance >= total ? "visible" : "hidden";

  for (const part of parts) {
    const length = distances[part.to] - distances[part.from];
    const covered = clamp(distance - distances[part.from], 0, length);
    if (part.sea) {
      part.trace.style.visibility = covered > 0 ? "visible" : "hidden";
    } else {
      part.trace.setAttribute("stroke-dasharray", covered + " " + (length + 1));
    }
  }
  const reached = stops.findLast(stop => distances[stop.index] <= distance + .01);
  const onFerry = distance > distances[ferry[0]] && distance < distances[ferry[1]];
  status.textContent = onFerry ? "Baltic Sea · Ferry" : reached.name;

  if (!car.hidden) {
    const ahead = at(Math.min(total, distance + 7));
    const behind = at(Math.max(0, distance - 5));
    const place = moving ? at(distance) : [origin[0] - 42 * clamp((pickup - time) / 2, 0, 1), origin[1]];
    position(car, place);
    if (time - lastSprite >= .064) {
      const yaw = moving ? Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0]) : .29;
      drawCar({distance: moving ? (distance - lastDistance) * .22 : .32, yaw});
      lastDistance = distance;
    }
  }
  if (time - lastSprite >= .064) {
    if (!rider.hidden) drawRider({time});
    if (!fireworks.hidden) burst(time - pickup - drive);
    lastSprite = time;
  }
}

function tick(now) {
  if (!last) last = now;
  elapsed = Math.min(endTime, elapsed + (now - last) / 1000);
  last = now;
  draw(elapsed);
  if (elapsed < endTime) frame = requestAnimationFrame(tick);
  else {
    frame = 0;
    control.textContent = "Replay";
  }
}

function start() {
  control.textContent = "Pause";
  last = 0;
  frame = requestAnimationFrame(tick);
}

control.disabled = false;
control.addEventListener("click", () => {
  if (frame) {
    cancelAnimationFrame(frame);
    frame = 0;
    control.textContent = "Resume";
  } else {
    if (elapsed >= endTime) {
      elapsed = 0;
      lastSprite = -Infinity;
      lastDistance = 0;
      draw(0);
    }
    start();
  }
});
if (settings.matches) {
  elapsed = endTime;
  draw(elapsed);
} else {
  draw(0);
  start();
}
