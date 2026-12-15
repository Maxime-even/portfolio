const pelican = document.querySelector("#pelican");
const wideScreen = matchMedia("(min-width: 71rem)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const rideLength = 4200;
const spokes = ["|", "/", "-", "\\"];
let frame = 0;
let lastFrameAt = 0;
let lastScrollAt = 0;
let lastScrollY = window.scrollY;
let verticalOffset = 0;
let speedBoost = 0;
let pedalTurns = 0;
let previousSpoke;

function draw(x, y, facing, lean, spoke) {
  if (spoke !== previousSpoke) {
    const wheel = spokes[spoke];
    const crank = spokes[(spoke + 1) % spokes.length];
    pelican.textContent = [
      "          .--.",
      "         / o  \\______",
      "   ,_   /   .-------->",
      "   \\ '--    \\_______/",
      "    \\   .-._  /",
      "     '-------'",
      "          \\,       __",
      "      __  /|\\_____/ ",
      "    .'  './ +---/ '.",
      "   (  " + wheel + "---" + crank + "------" + wheel + "   )",
      "    '.__.'      '.__.'"
    ].join("\n");
    previousSpoke = spoke;
  }

  pelican.style.transform =
    "translate(" + x + "px, calc(-50% + " + y + "px)) " +
    "rotate(" + lean + "deg) scaleX(" + facing + ")";
}

function ride(now) {
  const seconds = Math.min((now - lastFrameAt) / 1000, 0.05);
  const idle = now - lastScrollAt;
  lastFrameAt = now;

  verticalOffset *= Math.exp(-4.5 * seconds);
  speedBoost *= Math.exp(-2.2 * seconds);
  pedalTurns += (5 + 15 * speedBoost) * seconds;

  const orbit = Math.max(0, Math.min(1, (idle - 350) / 550, (rideLength - idle) / 700));
  const angle = idle * 2 * Math.PI / 2500;
  const x = 14 * orbit * Math.sin(angle);
  const y = verticalOffset + 11 * orbit * Math.cos(angle);
  const facing = orbit > 0.2 && Math.cos(angle) < 0 ? -1 : 1;
  draw(x, y, facing, 4 * orbit * Math.sin(angle), Math.floor(pedalTurns) % spokes.length);

  frame = idle < rideLength ? requestAnimationFrame(ride) : 0;
}

function startRide() {
  if (!frame) {
    lastFrameAt = lastScrollAt;
    frame = requestAnimationFrame(ride);
  }
}

function onScroll() {
  const position = window.scrollY;
  const distance = position - lastScrollY;
  lastScrollY = position;
  if (!distance || !wideScreen.matches || reducedMotion.matches) return;

  // Fall a little behind during a scroll, then pedal back to the middle.
  verticalOffset = Math.max(-110, Math.min(135, verticalOffset + distance * 0.21));
  speedBoost = Math.min(1, speedBoost + Math.abs(distance) / 135);
  lastScrollAt = performance.now();
  startRide();
}

function resetRide() {
  cancelAnimationFrame(frame);
  frame = 0;
  lastScrollY = window.scrollY;
  speedBoost = 0;
  if (!wideScreen.matches || reducedMotion.matches) {
    draw(0, 0, 1, 0, 0);
    return;
  }

  verticalOffset = Math.min(155, window.innerHeight * 0.2);
  draw(0, verticalOffset, 1, 0, 0);
  lastScrollAt = performance.now();
  startRide();
}

window.addEventListener("scroll", onScroll, {passive: true});
wideScreen.addEventListener("change", resetRide);
reducedMotion.addEventListener("change", resetRide);
resetRide();
