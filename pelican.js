import {createPelicanRenderer, PELICAN_HALF_HEIGHT, PELICAN_WHEELBASE} from "./pelican-renderer.js?v=836be81568";
import {makeTrack} from "./pelican-route.js?v=1708052039";

const screen = document.querySelector("#pelican");
const toggle = document.querySelector("#pause-pelican");
const column = document.querySelector("main");
const wideScreen = matchMedia("(min-width: 42rem)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const cameraElevation = 0.36;
const groundForeshortening = Math.sin(cameraElevation);
const frameInterval = 1000 / 24;
const gravity = 29;
const maxLean = 0.33;

let renderPelican;
let frame = 0;
let lastFrameAt = 0;
let lastScrollY = window.scrollY;
let position = 0;
let speed = 0;
let speedBoost = 0;
let lean = 0;
let steering = 0;
let paused = false;
let route;
let pointer;
let dodgeX = 0;
let dodgeHeading = 0;

const clamp = (value, lower, upper) => Math.max(lower, Math.min(upper, value));
const headingDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function measureRoute() {
  const progress = route ? position / route.track.length : null;
  const margin = 8;
  const columnRight = column.getBoundingClientRect().right;
  const viewportWidth = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const gutter = viewportWidth - columnRight;
  // Leave room to travel even in the narrower browser pane.
  screen.style.fontSize = Math.min(6.25, (gutter - 2 * margin) * 0.60 / 36, height * 0.29 / 34) + "px";
  const halfWidth = screen.offsetWidth / 2;
  const halfHeight = screen.offsetHeight / 2;
  const left = columnRight + margin + halfWidth;
  const top = margin + halfHeight;
  const width = Math.max(1, viewportWidth - margin - halfWidth - left);
  const heightOnScreen = Math.max(1, height - 36 - halfHeight - top);
  const track = makeTrack(left, top / groundForeshortening, width, heightOnScreen / groundForeshortening);

  route = {
    left,
    right: left + width,
    halfWidth,
    halfHeight,
    track,
    pixelsPerUnit: screen.offsetHeight / (2 * PELICAN_HALF_HEIGHT),
    cruise: track.length / 19
  };
  position = progress === null ? track.start : progress * track.length;
  if (progress === null) speed = route.cruise;
}

function draw(seconds, advance) {
  renderPelican ??= createPelicanRenderer(screen);
  const point = route.track.at(position);
  const x = clamp(point.x + dodgeX, route.left, route.right) - route.halfWidth;
  const y = point.y * groundForeshortening - route.halfHeight;
  screen.style.transform = "translate(" + x + "px, " + y + "px)";
  renderPelican({
    seconds,
    distance: advance / route.pixelsPerUnit,
    yaw: Math.atan2(point.dy, point.dx) + dodgeHeading,
    pitch: cameraElevation,
    lean,
    steering
  });
}

function avoidPointer(point, seconds, advance) {
  let target = 0;
  if (pointer) {
    const radius = Math.max(70, route.halfWidth + 26);
    const distance = Math.hypot(pointer.x - point.x, pointer.y - point.y * groundForeshortening);
    const proximity = clamp(1.6 * (1 - distance / radius), 0, 1);
    const fartherEdge = pointer.x < (route.left + route.right) / 2 ? route.right : route.left;
    target = clamp(fartherEdge - point.x, -58, 58) * proximity ** 2 * (3 - 2 * proximity);
  }

  const previous = dodgeX;
  const change = (target - previous) * (1 - Math.exp(-5.5 * seconds));
  dodgeX = clamp(previous + clamp(change, -0.65 * advance, 0.65 * advance),
    route.left - point.x, route.right - point.x);
  return dodgeX - previous;
}

function ride(now) {
  const elapsed = now - lastFrameAt;
  if (elapsed >= frameInterval) {
    const seconds = Math.min(elapsed / 1000, 0.08);
    lastFrameAt = now;
    speedBoost *= Math.exp(-1.7 * seconds);

    // Anticipate curvature so the bike eases into a corner, then accelerates out of it.
    const current = route.track.at(position);
    const ahead = route.track.at(position + speed * 0.28);
    const curvature = Math.max(Math.abs(current.curvature), Math.abs(ahead.curvature));
    const turnSpeed = curvature ? Math.sqrt(gravity * Math.tan(maxLean) * route.pixelsPerUnit / curvature) : Infinity;
    const targetSpeed = Math.min(route.cruise * (1 + 0.75 * speedBoost), turnSpeed);
    speed += (targetSpeed - speed) * (1 - Math.exp(-5 * seconds));

    const advance = speed * seconds;
    const middle = route.track.at(position + advance / 2);
    const arc = advance * (middle.distanceScale ?? 1);
    position = (position + advance) % route.track.length;
    const turn = route.track.at(position);
    const sideways = avoidPointer(turn, seconds, advance);
    const course = Math.atan2(turn.dy, turn.dx);
    const heading = Math.atan2(arc * turn.dy, arc * turn.dx + sideways);
    const correction = headingDelta(heading, course);
    const traveled = Math.hypot(arc * middle.dx + sideways, arc * middle.dy);
    const drivenCurvature = turn.curvature + headingDelta(correction, dodgeHeading) / Math.max(1, traveled);
    dodgeHeading = correction;

    const desiredLean = Math.atan(speed * speed * drivenCurvature / (gravity * route.pixelsPerUnit));
    const desiredSteering = Math.atan(PELICAN_WHEELBASE * drivenCurvature * route.pixelsPerUnit);
    steering += (Math.max(-0.4, Math.min(0.4, desiredSteering)) - steering) * (1 - Math.exp(-13 * seconds));
    lean += (Math.max(-maxLean, Math.min(maxLean, desiredLean)) - lean) * (1 - Math.exp(-9 * seconds));
    draw(seconds, traveled);
  }
  frame = requestAnimationFrame(ride);
}

function syncAnimation() {
  cancelAnimationFrame(frame);
  frame = 0;
  lastScrollY = window.scrollY;
  const showPause = wideScreen.matches && !reducedMotion.matches;
  toggle.hidden = !showPause;
  if (!wideScreen.matches || document.hidden) return;

  measureRoute();
  draw(0, 0);
  if (!showPause || paused) return;
  lastFrameAt = performance.now();
  frame = requestAnimationFrame(ride);
}

function onScroll() {
  const positionY = window.scrollY;
  const distance = Math.abs(positionY - lastScrollY);
  lastScrollY = positionY;
  if (frame) speedBoost = Math.min(1, speedBoost + distance / 135);
}

toggle.addEventListener("click", () => {
  paused = !paused;
  toggle.setAttribute("aria-label", paused ? "Resume pelican animation" : "Pause pelican animation");
  toggle.textContent = paused ? "▶" : "Ⅱ";
  syncAnimation();
});
window.addEventListener("scroll", onScroll, {passive: true});
window.addEventListener("pointermove", event => {
  if (event.pointerType === "mouse") pointer = {x: event.clientX, y: event.clientY};
}, {passive: true});
window.addEventListener("pointerout", event => {
  if (!event.relatedTarget) pointer = undefined;
}, {passive: true});
window.addEventListener("resize", syncAnimation);
document.addEventListener("visibilitychange", syncAnimation);
wideScreen.addEventListener("change", syncAnimation);
reducedMotion.addEventListener("change", syncAnimation);
syncAnimation();
