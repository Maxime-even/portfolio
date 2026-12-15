import {createPelicanRenderer} from "./pelican-renderer.js";

const screen = document.querySelector("#pelican");
const wideScreen = matchMedia("(min-width: 42rem)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const restingYaw = 0.41;
const frameInterval = 1000 / 28;
const orbitDelay = 600;
const orbitDuration = 3600;

let renderPelican;
let frame = 0;
let lastFrameAt = 0;
let lastScrollAt = 0;
let lastScrollY = window.scrollY;
let verticalOffset = 0;
let speedBoost = 0;
let yaw = restingYaw;
let orbitStartedAt = 0;
let orbitStartYaw = restingYaw;

function draw(seconds, x, y, pitch, lean) {
  renderPelican ??= createPelicanRenderer(screen);
  screen.style.transform = "translate(" + x + "px, calc(-50% + " + y + "px))";
  renderPelican({seconds, cadence: 42 + speedBoost * 76, yaw, pitch, lean});
}

function ride(now) {
  const elapsed = now - lastFrameAt;
  if (elapsed < frameInterval) {
    frame = requestAnimationFrame(ride);
    return;
  }
  const seconds = Math.min(elapsed / 1000, 0.08);
  lastFrameAt = now;

  verticalOffset *= Math.exp(-4.5 * seconds);
  speedBoost *= Math.exp(-2.2 * seconds);
  if (!orbitStartedAt && now - lastScrollAt >= orbitDelay) {
    orbitStartedAt = now;
    orbitStartYaw = yaw;
  }

  let progress = 0;
  let x = 0, y = verticalOffset, pitch = 0.12, lean = 0;
  if (orbitStartedAt) {
    progress = Math.min(1, (now - orbitStartedAt) / orbitDuration);
    const eased = progress * progress * (3 - 2 * progress);
    const angle = 2 * Math.PI * eased;
    yaw = orbitStartYaw + angle;
    x = 7 * Math.sin(angle);
    y += 6 * (1 - Math.cos(angle));
    pitch += 0.08 * Math.sin(angle);
    lean = 0.10 * Math.sin(angle);
  } else {
    const targetYaw = restingYaw + 0.65 * speedBoost;
    const turn = Math.atan2(Math.sin(targetYaw - yaw), Math.cos(targetYaw - yaw));
    yaw += turn * (1 - Math.exp(-5 * seconds));
  }

  draw(seconds, x, y, pitch, lean);
  frame = progress < 1 ? requestAnimationFrame(ride) : 0;
}

function startRide(now) {
  if (frame) return;
  lastFrameAt = now - frameInterval;
  frame = requestAnimationFrame(ride);
}

function onScroll() {
  const position = window.scrollY;
  const distance = position - lastScrollY;
  lastScrollY = position;
  if (!distance || !wideScreen.matches || reducedMotion.matches) return;

  // Catch up to the middle of the viewport, with faster pedaling during scrolling.
  verticalOffset = Math.max(-100, Math.min(120, verticalOffset + distance * 0.23));
  speedBoost = Math.min(1, speedBoost + Math.abs(distance) / 135);
  lastScrollAt = performance.now();
  orbitStartedAt = 0;
  startRide(lastScrollAt);
}

function resetRide() {
  cancelAnimationFrame(frame);
  frame = 0;
  lastScrollY = window.scrollY;
  lastScrollAt = performance.now();
  orbitStartedAt = 0;
  speedBoost = 0;
  yaw = restingYaw;
  if (!wideScreen.matches) return;

  verticalOffset = reducedMotion.matches ? 0 : Math.min(135, window.innerHeight * 0.17);
  draw(0, 0, verticalOffset, 0.12, 0);
  if (!reducedMotion.matches) startRide(lastScrollAt);
}

window.addEventListener("scroll", onScroll, {passive: true});
wideScreen.addEventListener("change", resetRide);
reducedMotion.addEventListener("change", resetRide);
resetRide();
