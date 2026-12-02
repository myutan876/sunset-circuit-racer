// Sunset Circuit GP — everything the eye sees.
// Draws the circuit, the cars, the drift smoke and the skid marks on one
// canvas, in world space. The HUD lives in the DOM (see main.js) so it
// never covers the road.

import { COLOURS, ROAD_HALF_WIDTH, WORLD } from './config.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.skids = [];
    this.particles = [];
    this.view = { scale: 1, ox: 0, oy: 0 };
    this.fitView();
    this.buildScenery();
  }

  fitView() {
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const scale = Math.min(cw / (WORLD.width + 120), ch / (WORLD.height + 120));
    this.view.scale = scale;
    this.view.ox = (cw - WORLD.width * scale) / 2;
    this.view.oy = (ch - WORLD.height * scale) / 2;
  }

  // Deterministic scenery: trees, sand traps and a pond, placed once with a
  // seeded shuffle so every load looks the same.
  buildScenery() {
    let seed = 20261203;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    this.trees = [];
    this.sand = [
      { x: 1180, y: 330, r: 90 },
      { x: 330, y: 470, r: 70 },
    ];
    this.pond = { x: 900, y: 620, r: 85 };
    for (let i = 0; i < 90; i++) {
      const x = 60 + rnd() * (WORLD.width - 120);
      const y = 60 + rnd() * (WORLD.height - 120);
      this.trees.push({ x, y, r: 9 + rnd() * 9 });
    }
  }

  // A point is clear of the road when it is well outside the asphalt, so
  // trees never grow on the racing line. This scans the whole centreline:
  // the windowed lookup is for cars that move a little per frame, not for
  // one-off scenery placement.
  clearOfRoad(track, x, y) {
    let best = Infinity;
    for (const s of track.samples) {
      const dx = s[0] - x;
      const dy = s[1] - y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
    return Math.sqrt(best) > ROAD_HALF_WIDTH + 70;
  }

  toScreen(x, y) {
    const v = this.view;
    return [v.ox + x * v.scale, v.oy + y * v.scale];
  }

  addSkid(x, y, heading) {
    this.skids.push({ x, y, heading, life: 1 });
    if (this.skids.length > 420) this.skids.splice(0, this.skids.length - 420);
  }

  addSmoke(x, y, colour) {
    this.particles.push({ x, y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, r: 5, life: 1, colour });
    if (this.particles.length > 260) this.particles.splice(0, this.particles.length - 260);
  }

  update(dt) {
    for (const s of this.skids) s.life -= dt * 0.12;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += 26 * dt;
      p.life -= dt * 1.6;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  drawTrack(ctx, track) {
    const pts = track.samples;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };
    // Kerbs first: a fat red-white ribbon under the asphalt edge. Dashes of
    // red show only where the road bends hard.
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    path();
    ctx.strokeStyle = COLOURS.curbWhite;
    ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 16;
    ctx.stroke();
    path();
    ctx.strokeStyle = COLOURS.curbRed;
    ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 16;
    ctx.setLineDash([46, 92]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Asphalt.
    path();
    ctx.strokeStyle = COLOURS.asphalt;
    ctx.lineWidth = ROAD_HALF_WIDTH * 2;
    ctx.stroke();
    // Edge lines and a dashed centre line.
    path();
    ctx.strokeStyle = COLOURS.asphaltEdge;
    ctx.lineWidth = ROAD_HALF_WIDTH * 2 - 10;
    ctx.stroke();
    path();
    ctx.strokeStyle = COLOURS.centreLine;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  drawStartLine(ctx, track) {
    const [sx, sy] = track.startPoint();
    const heading = track.startHeading();
    const nx = -Math.sin(heading);
    const ny = Math.cos(heading);
    const half = ROAD_HALF_WIDTH;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(heading);
    // Chequered band across the road.
    const cell = 14;
    const rows = 2;
    const cols = Math.ceil((half * 2) / cell);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f1e6';
        ctx.fillRect(-half + c * cell, -7 + r * 7, cell, 7);
      }
    }
    ctx.restore();
  }

  drawCar(ctx, car) {
    const def = car.def;
    const length = 34;
    const width = 18;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 3, length / 2 + 2, width / 2 + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: the nose shape is the silhouette that tells cars apart.
    ctx.fillStyle = def.body;
    ctx.beginPath();
    if (def.nose === 'pointed') {
      ctx.moveTo(length / 2, 0);
      ctx.lineTo(length / 2 - 10, -width / 2);
      ctx.lineTo(-length / 2 + 4, -width / 2);
      ctx.lineTo(-length / 2, -width / 2 + 3);
      ctx.lineTo(-length / 2, width / 2 - 3);
      ctx.lineTo(-length / 2 + 4, width / 2);
      ctx.lineTo(length / 2 - 10, width / 2);
    } else if (def.nose === 'rounded') {
      ctx.moveTo(length / 2 - 6, -width / 2);
      ctx.quadraticCurveTo(length / 2 + 2, 0, length / 2 - 6, width / 2);
      ctx.lineTo(-length / 2 + 2, width / 2);
      ctx.lineTo(-length / 2, 0);
      ctx.lineTo(-length / 2 + 2, -width / 2);
    } else {
      ctx.rect(-length / 2, -width / 2, length, width);
    }
    ctx.closePath();
    ctx.fill();
    // Roof and stripe.
    ctx.fillStyle = def.roof;
    ctx.beginPath();
    ctx.roundRect(-6, -width / 2 + 4, 14, width - 8, 4);
    ctx.fill();
    ctx.fillStyle = def.stripe;
    ctx.fillRect(-length / 2 + 2, -2, length - 8, 4);
    // Wheels.
    ctx.fillStyle = '#16181c';
    const wheelY = [-width / 2 - 1, width / 2 - 1];
    for (const wy of wheelY) {
      ctx.fillRect(length / 2 - 12, wy - 1, 8, 4);
      ctx.fillRect(-length / 2 + 4, wy - 1, 8, 4);
    }
    // Player marker: a small gold triangle above the player's car.
    if (car.isPlayer) {
      ctx.fillStyle = COLOURS.hudAccent;
      ctx.beginPath();
      ctx.moveTo(0, -width / 2 - 12);
      ctx.lineTo(-6, -width / 2 - 20);
      ctx.lineTo(6, -width / 2 - 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawMinimap(ctx, track, cars, x, y, w, h) {
    ctx.save();
    ctx.translate(x, y);
    const scale = Math.min(w / WORLD.width, h / WORLD.height);
    ctx.scale(scale, scale);
    ctx.beginPath();
    const pts = track.samples;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.strokeStyle = '#e8e4d2';
    ctx.lineWidth = 14;
    ctx.stroke();
    for (const car of cars) {
      ctx.fillStyle = car.isPlayer ? COLOURS.hudAccent : car.def.body;
      ctx.beginPath();
      ctx.arc(car.x, car.y, car.isPlayer ? 16 : 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  render(track, race, cars, countdownText) {
    const ctx = this.ctx;
    const v = this.view;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Grass, mown in stripes.
    ctx.fillStyle = COLOURS.grassLight;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = COLOURS.grassDark;
    for (let i = 0; i < 8; i++) {
      if (i % 2 === 0) continue;
      ctx.fillRect(0, (this.canvas.height / 8) * i, this.canvas.width, this.canvas.height / 8);
    }
    ctx.save();
    ctx.translate(v.ox, v.oy);
    ctx.scale(v.scale, v.scale);

    // Pond and sand traps, under the road.
    ctx.fillStyle = COLOURS.water;
    ctx.beginPath();
    ctx.arc(this.pond.x, this.pond.y, this.pond.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOURS.sand;
    for (const s of this.sand) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Trees, kept off the road.
    for (const t of this.trees) {
      if (!this.clearOfRoad(track, t.x, t.y)) continue;
      ctx.fillStyle = '#2e6b2f';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f8a41';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawTrack(ctx, track);
    this.drawStartLine(ctx, track);

    // Skid marks, then smoke, then the cars.
    for (const s of this.skids) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.heading);
      ctx.globalAlpha = Math.max(0, s.life) * 0.5;
      ctx.fillStyle = '#1c1e22';
      ctx.fillRect(-9, -8, 18, 3);
      ctx.fillRect(-9, 5, 18, 3);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life) * 0.55;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Speed lines behind fast cars: the speed you can see.
    for (const car of cars) {
      if (Math.abs(car.speed) < 220) continue;
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.heading);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const yy = -10 + k * 10;
        ctx.beginPath();
        ctx.moveTo(-22, yy);
        ctx.lineTo(-22 - Math.abs(car.speed) * 0.06, yy);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const car of cars) this.drawCar(ctx, car);
    ctx.restore();

    // Countdown, big in the middle of the screen.
    if (countdownText) {
      ctx.save();
      ctx.font = 'bold 92px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.fillStyle = countdownText === 'GO!' ? '#7dc72a' : '#ffd23f';
      const cx = this.canvas.width / 2;
      const cy = this.canvas.height / 2 - 40;
      ctx.strokeText(countdownText, cx, cy);
      ctx.fillText(countdownText, cx, cy);
      ctx.restore();
    }
  }
}
