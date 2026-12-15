import {createPelicanRenderer} from "./pelican-renderer.js";

const screen = document.querySelector("#pelican");
const toggle = document.querySelector("#pause-pelican");
const column = document.querySelector("main");
const wideScreen = matchMedia("(min-width: 42rem)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const restingYaw = 0.41;
const cameraElevation = 0.31;
const frameInterval = 1000 / 24;
const orbitSeconds = 10.5;
const turn = 2 * Math.PI;

let renderPelican;
let frame = 0;
let lastFrameAt = 0;
let lastScrollY = window.scrollY;
let phase = 0;
let paused = false;
let speedBoost = 0;
let catchUp = 0;
let route;

function measureRoute() {
  const margin = 6;
  const left = parseFloat(getComputedStyle(screen).left);
  const first = Math.max(-20, column.getBoundingClientRect().right + margin - left);
  const last = Math.min(48, document.documentElement.clientWidth - margin - left - screen.offsetWidth);
  const verticalLimit = Math.max(0, (window.innerHeight - screen.offsetHeight) / 2 - 16);
  route = {
    middle: (Math.min(first, last) + last) / 2,
    horizontal: Math.max(0, (last - first) / 2),
    vertical: Math.min(62, verticalLimit * 0.5),
    verticalLimit
  };
}

function draw(seconds) {
  renderPelican ??= createPelicanRenderer(screen);
  const x = route.middle + route.horizontal * Math.sin(phase);
  const height = route.vertical * Math.cos(phase) + catchUp;
  const y = Math.max(-route.verticalLimit, Math.min(route.verticalLimit, height));
  screen.style.transform = "translate(" + x + "px, calc(-50% + " + y + "px))";
  renderPelican({
    seconds,
    cadence: 42 + speedBoost * 76,
    yaw: restingYaw + phase,
    pitch: cameraElevation + 0.04 * Math.sin(phase),
    lean: 0.09 * Math.sin(phase)
  });
}

function ride(now) {
  const elapsed = now - lastFrameAt;
  if (elapsed >= frameInterval) {
    const seconds = Math.min(elapsed / 1000, 0.08);
    lastFrameAt = now;
    phase = (phase + turn * seconds / orbitSeconds) % turn;
    speedBoost *= Math.exp(-2.2 * seconds);
    catchUp *= Math.exp(-4.5 * seconds);
    draw(seconds);
  }
  frame = requestAnimationFrame(ride);
}

function syncAnimation() {
  cancelAnimationFrame(frame);
  frame = 0;
  const showPause = wideScreen.matches && !reducedMotion.matches;
  toggle.hidden = !showPause;
  if (!wideScreen.matches || document.hidden) return;

  measureRoute();
  draw(0);
  if (!showPause || paused) return;
  lastFrameAt = performance.now();
  frame = requestAnimationFrame(ride);
}

function onScroll() {
  const position = window.scrollY;
  const distance = position - lastScrollY;
  lastScrollY = position;
  if (!frame || !distance) return;

  // Speed up during scrolling and settle back into the route.
  catchUp = Math.max(-100, Math.min(120, catchUp + distance * 0.23));
  speedBoost = Math.min(1, speedBoost + Math.abs(distance) / 135);
}

toggle.addEventListener("click", () => {
  paused = !paused;
  toggle.setAttribute("aria-label", paused ? "Resume pelican animation" : "Pause pelican animation");
  toggle.textContent = paused ? "▶" : "Ⅱ";
  syncAnimation();
});
window.addEventListener("scroll", onScroll, {passive: true});
window.addEventListener("resize", syncAnimation);
document.addEventListener("visibilitychange", syncAnimation);
wideScreen.addEventListener("change", syncAnimation);
reducedMotion.addEventListener("change", syncAnimation);
syncAnimation();
