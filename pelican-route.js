// The route is measured in ground-plane pixels before camera foreshortening.
export function makeTrack(left, top, width, height) {
  const radius = Math.min(width, height) / 2;
  const vertical = height - 2 * radius;
  const horizontal = width - 2 * radius;
  const right = left + width;
  const bottom = top + height;
  const quarter = Math.PI / 2;
  const arcLength = radius * quarter;
  const sway = Math.min(11, width * 0.14);
  const swayCycles = Math.floor(vertical / 340);
  const swayRate = swayCycles ? 2 * Math.PI * swayCycles / vertical : 0;

  const climb = {
    length: vertical,
    at(distance) {
      // Whole waves make both ends tangent to the corners and never cross the left edge.
      const phase = swayRate * distance;
      const offset = (1 - Math.cos(phase)) / 2;
      const slope = sway * swayRate * Math.sin(phase) / 2;
      const distanceScale = Math.hypot(slope, 1);
      return {
        x: left + sway * offset,
        y: bottom - radius - distance,
        dx: slope / distanceScale,
        dy: -1 / distanceScale,
        curvature: 0,
        distanceScale
      };
    }
  };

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
    climb,
    corner(left + radius, top + radius, Math.PI),
    straight(left + radius, top, 1, 0, horizontal),
    corner(right - radius, top + radius, 3 * quarter),
    straight(right, top + radius, 0, 1, vertical),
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
