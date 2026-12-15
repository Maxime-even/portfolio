// The route is measured in ground-plane pixels before camera foreshortening.
export function makeTrack(left, top, width, height, seed) {
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const radius = Math.min(width, height) / 2;
  const vertical = height - 2 * radius;
  const horizontal = width - 2 * radius;
  const right = left + width;
  const bottom = top + height;
  const quarter = Math.PI / 2;
  const arcLength = radius * quarter;
  const figureEight = vertical > Math.max(450, 2.5 * width) && random() < 0.28;

  function slopeRun(edge, startY, direction) {
    // Match position, heading and curvature at successive waypoints.
    const inward = edge === left ? 1 : -1;
    const lane = ratio => edge + inward * width * ratio;
    let waypoints = [[0, edge], [1, edge]];
    if (figureEight) {
      // Both diagonals cross at the same height, between two opposite turns.
      const hold = 0.08 + 0.12 * random();
      waypoints = [[0, edge], [hold, edge], [1 - hold, lane(1)], [1, lane(1)]];
    } else if (vertical > Math.max(300, width)) {
      const far = lane(0.74 + 0.24 * random());
      const near = lane(0.06 + 0.29 * random());
      const middle = random() < 0.60 ? far : lane(0.38 + 0.48 * random());
      waypoints = [
        [0, edge],
        [0.20 + 0.07 * random(), far],
        [0.42 + 0.09 * random(), middle],
        [0.67 + 0.09 * random(), near],
        [1, edge]
      ];
    }

    return {
      length: vertical,
      at(distance) {
        const index = waypoints.findIndex(([end]) => end * vertical > distance);
        const [start, from] = waypoints[index - 1];
        const [end, to] = waypoints[index];
        const span = (end - start) * vertical;
        const t = (distance - start * vertical) / span;
        const delta = to - from;
        const mix = t ** 3 * (10 + t * (-15 + 6 * t));
        const slope = 30 * delta * t ** 2 * (1 - t) ** 2 / span;
        const bend = 60 * delta * t * (1 - t) * (1 - 2 * t) / span ** 2;
        const distanceScale = Math.hypot(slope, 1);
        return {
          x: from + delta * mix,
          y: startY + direction * distance,
          dx: slope / distanceScale,
          dy: direction / distanceScale,
          curvature: -direction * bend / distanceScale ** 3,
          distanceScale
        };
      }
    };
  }

  const straight = (x, y, dx, dy, length) => ({
    length,
    at: distance => ({x: x + dx * distance, y: y + dy * distance, dx, dy, curvature: 0})
  });
  const corner = (x, y, start, direction = 1) => ({
    length: arcLength,
    at(distance) {
      const angle = start + direction * distance / radius;
      return {
        x: x + radius * Math.cos(angle),
        y: y + radius * Math.sin(angle),
        dx: -direction * Math.sin(angle),
        dy: direction * Math.cos(angle),
        curvature: direction / radius
      };
    }
  });

  // In a figure eight the descent begins at the left edge and ends on the right.
  const upper = figureEight
    ? [
      corner(right - radius, top + radius, 0, -1),
      straight(right - radius, top, -1, 0, horizontal),
      corner(left + radius, top + radius, -quarter, -1)
    ]
    : [
      corner(left + radius, top + radius, Math.PI),
      straight(left + radius, top, 1, 0, horizontal),
      corner(right - radius, top + radius, 3 * quarter)
    ];
  const descent = slopeRun(figureEight ? left : right, top + radius, 1);
  const segments = [
    slopeRun(left, bottom - radius, -1),
    ...upper,
    descent,
    corner(right - radius, bottom - radius, 0),
    straight(right - radius, bottom, -1, 0, horizontal),
    corner(left + radius, bottom - radius, quarter)
  ].filter(segment => segment.length > 0);

  const length = segments.reduce((total, segment) => total + segment.length, 0);
  return {
    length,
    start: Math.max(0, vertical - Math.min(290, vertical * 0.30)),
    at(distance) {
      let remaining = distance % length;
      for (const segment of segments) {
        if (remaining < segment.length) return segment.at(remaining);
        remaining -= segment.length;
      }
      return segments[0].at(0);
    }
  };
}
