// The route is measured in ground-plane pixels before camera foreshortening.
export function makeTrack(left, top, width, height) {
  const radius = Math.min(width, height) / 2;
  const vertical = height - 2 * radius;
  const horizontal = width - 2 * radius;
  const right = left + width;
  const bottom = top + height;
  const quarter = Math.PI / 2;
  const arcLength = radius * quarter;
  const sway = Math.min(22, width * 0.23);
  const swayCycles = Math.floor(vertical / 220);
  const swayRate = swayCycles ? 2 * Math.PI * swayCycles / vertical : 0;

  const slopeRun = (edge, startY, direction) => ({
    length: vertical,
    at(distance) {
      // Both runs weave toward the inside of the track and meet the corners straight.
      const phase = swayRate * distance;
      const offset = (1 - Math.cos(phase)) / 2;
      const slope = -direction * sway * swayRate * Math.sin(phase) / 2;
      const distanceScale = Math.hypot(slope, 1);
      return {
        x: edge - direction * sway * offset,
        y: startY + direction * distance,
        dx: slope / distanceScale,
        dy: direction / distanceScale,
        curvature: sway * swayRate ** 2 * Math.cos(phase) / (2 * distanceScale ** 3),
        distanceScale
      };
    }
  });

  const straight = (x, y, dx, dy, length) => ({
    length,
    at: distance => ({x: x + dx * distance, y: y + dy * distance, dx, dy, curvature: 0})
  });
  const corner = (x, y, start) => ({
    length: arcLength,
    at(distance) {
      const angle = start + distance / radius;
      return {
        x: x + radius * Math.cos(angle),
        y: y + radius * Math.sin(angle),
        dx: -Math.sin(angle),
        dy: Math.cos(angle),
        curvature: 1 / radius
      };
    }
  });

  const segments = [
    slopeRun(left, bottom - radius, -1),
    corner(left + radius, top + radius, Math.PI),
    straight(left + radius, top, 1, 0, horizontal),
    corner(right - radius, top + radius, 3 * quarter),
    slopeRun(right, top + radius, 1),
    corner(right - radius, bottom - radius, 0),
    straight(right - radius, bottom, -1, 0, horizontal),
    corner(left + radius, bottom - radius, quarter)
  ].filter(segment => segment.length > 0);

  const length = segments.reduce((total, segment) => total + segment.length, 0);
  return {
    length,
    // Start just before the first corner so both the rear view and the turn are visible.
    start: Math.max(0, vertical - 90),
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
