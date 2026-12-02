// Sunset Circuit GP — the circuit itself.
// Samples the control-point loop into a dense centreline, then answers the
// questions the race needs: how far along the lap is a point, is it on the
// road, and which way does the road point here.

import { ROAD_HALF_WIDTH, TRACK_POINTS } from './config.js';

// One Catmull-Rom segment between p1 and p2, eased by p0 and p3.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

function buildCentreline(points, perSegment) {
  const samples = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < perSegment; k++) {
      samples.push(catmullRom(p0, p1, p2, p3, k / perSegment));
    }
  }
  return samples;
}

// Cumulative distance along the samples, so a sample index maps to metres
// of road. The loop closes: the last sample leads back to the first.
function buildDistances(samples) {
  const dist = [0];
  for (let i = 1; i < samples.length; i++) {
    const dx = samples[i][0] - samples[i - 1][0];
    const dy = samples[i][1] - samples[i - 1][1];
    dist.push(dist[i - 1] + Math.hypot(dx, dy));
  }
  const dx = samples[0][0] - samples[samples.length - 1][0];
  const dy = samples[0][1] - samples[samples.length - 1][1];
  const total = dist[dist.length - 1] + Math.hypot(dx, dy);
  return { dist, total };
}

// Curvature at each sample, smoothed, so the AI knows where to brake and
// the renderer knows where to paint kerbs. A sharp bend scores near 1.
function buildCurvature(samples) {
  const n = samples.length;
  const raw = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = samples[(i - 6 + n) % n];
    const b = samples[i];
    const c = samples[(i + 6) % n];
    const v1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const v2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let turn = v2 - v1;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    raw[i] = Math.abs(turn);
  }
  const smooth = new Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -10; k <= 10; k++) sum += raw[(i + k + n) % n];
    smooth[i] = sum / 21;
  }
  const peak = Math.max(...smooth, 0.0001);
  return smooth.map((v) => v / peak);
}

export class Track {
  constructor() {
    this.samples = buildCentreline(TRACK_POINTS, 48);
    const { dist, total } = buildDistances(this.samples);
    this.distances = dist;
    this.length = total;
    this.curvature = buildCurvature(this.samples);
    this.count = this.samples.length;
  }

  // The sample nearest (x, y), searched only in a window around a previous
  // index so a car never snaps across the loop. Returns index + distance.
  nearest(x, y, hint) {
    const n = this.count;
    const window = 60;
    let best = hint;
    let bestD = Infinity;
    for (let k = -window; k <= window; k++) {
      const i = (((hint + k) % n) + n) % n;
      const dx = this.samples[i][0] - x;
      const dy = this.samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, distance: Math.sqrt(bestD) };
  }

  // Distance along the lap (0..length) for a sample index.
  distanceAt(index) {
    return this.distances[index];
  }

  // Road direction at a sample, as an angle.
  headingAt(index) {
    const n = this.count;
    const a = this.samples[(index - 2 + n) % n];
    const b = this.samples[(index + 2) % n];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  // Point on the centreline plus a sideways offset in pixels.
  pointAt(index, lateral) {
    const n = this.count;
    const p = this.samples[((index % n) + n) % n];
    const heading = this.headingAt(index);
    const nx = -Math.sin(heading);
    const ny = Math.cos(heading);
    return [p[0] + nx * lateral, p[1] + ny * lateral];
  }

  // True when (x, y) is on the asphalt, using the nearest sample.
  onRoad(x, y, hint) {
    const near = this.nearest(x, y, hint);
    return { onRoad: near.distance <= ROAD_HALF_WIDTH, near };
  }

  // Curvature 0..1 a little ahead of a sample, for braking decisions.
  cornerAhead(index, lookAhead) {
    const n = this.count;
    let worst = 0;
    for (let k = 0; k < lookAhead; k++) {
      worst = Math.max(worst, this.curvature[(index + k) % n]);
    }
    return worst;
  }

  // Where the start/finish line sits: sample 0, the first control point.
  startPoint() {
    return this.samples[0];
  }

  startHeading() {
    return this.headingAt(0);
  }
}
