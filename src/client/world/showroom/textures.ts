import * as THREE from 'three';
import { shade } from './kit';

/** The same numbers every time, so the office looks the same in everyone's browser. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Big light-grey stone tiles: two across a tile, thin dark grout, a little grain in each. One tile is 2.4 m. */
export function floorTiles(color: string): (g: CanvasRenderingContext2D) => void {
  return (g) => {
    const S = 512;
    const n = 2;
    const w = S / n;
    const rand = seeded(19);
    g.fillStyle = shade(color, -0.16);
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        g.fillStyle = shade(color, (rand() - 0.5) * 0.035);
        g.fillRect(i * w + 3, j * w + 3, w - 6, w - 6);
        // Faint stone grain: a few soft strokes across each tile.
        for (let k = 0; k < 14; k++) {
          g.strokeStyle = `rgba(255,255,255,${0.02 + rand() * 0.04})`;
          g.lineWidth = 1 + rand() * 2;
          g.beginPath();
          const x = i * w + 10 + rand() * (w - 20);
          const y = j * w + 10 + rand() * (w - 20);
          g.moveTo(x, y);
          g.lineTo(x + 20 + rand() * 60, y + (rand() - 0.5) * 12);
          g.stroke();
        }
      }
    }
  };
}

/** Walnut panelling: vertical boards with a warm grain and a shadowed joint between them. One tile is 2.4 m. */
export function woodPanels(color: string): (g: CanvasRenderingContext2D) => void {
  return (g) => {
    const S = 512;
    const rand = seeded(7);
    const boards = 4;
    const w = S / boards;
    g.fillStyle = color;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < boards; i++) {
      g.fillStyle = shade(color, (rand() - 0.5) * 0.05);
      g.fillRect(i * w + 2, 0, w - 4, S);
      // The grain: long wavy lines down each board.
      for (let k = 0; k < 9; k++) {
        g.strokeStyle = `rgba(30,16,8,${0.05 + rand() * 0.08})`;
        g.lineWidth = 0.8 + rand() * 1.6;
        g.beginPath();
        const x = i * w + 8 + rand() * (w - 16);
        g.moveTo(x, 0);
        for (let y = 0; y <= S; y += 48) g.lineTo(x + Math.sin(y * 0.02 + k) * 3 + (rand() - 0.5) * 3, y);
        g.stroke();
      }
      g.fillStyle = shade(color, -0.18);
      g.fillRect(i * w, 0, 2, S);
      g.fillStyle = shade(color, 0.09);
      g.fillRect(i * w + 2, 0, 2, S);
    }
  };
}

/** Grey stone in big slabs, with pale veins and a darker joint. One tile is 2.4 m. */
export function stoneSlabs(color: string): (g: CanvasRenderingContext2D) => void {
  return (g) => {
    const S = 512;
    const n = 2;
    const w = S / n;
    const rand = seeded(41);
    g.fillStyle = shade(color, -0.12);
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        g.fillStyle = shade(color, (rand() - 0.5) * 0.06);
        g.fillRect(i * w + 2, j * w + 2, w - 4, w - 4);
        for (let k = 0; k < 5; k++) {
          g.strokeStyle = `rgba(240,240,238,${0.04 + rand() * 0.06})`;
          g.lineWidth = 1 + rand() * 2;
          g.beginPath();
          const x = i * w + 20 + rand() * (w - 40);
          const y = j * w + 20 + rand() * (w - 40);
          g.moveTo(x, y);
          g.bezierCurveTo(x + 40, y + 20, x + 60, y - 20, x + 120, y + 10);
          g.stroke();
        }
      }
    }
  };
}

/** The city beyond the glazing: a soft sky, a distant skyline, and a little haze between. */
export function cityView(): (g: CanvasRenderingContext2D) => void {
  return (g) => {
    const W = 1024;
    const H = 512;
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#8fb6d6');
    sky.addColorStop(0.55, '#cfdbe2');
    sky.addColorStop(1, '#e8e3d9');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // A pale sun.
    g.fillStyle = 'rgba(255,244,214,0.75)';
    g.beginPath();
    g.arc(W * 0.72, H * 0.24, 42, 0, Math.PI * 2);
    g.fill();
    const rand = seeded(88);
    // Three ranks of buildings, further ones lighter.
    for (const [tone, base, height, step] of [
      ['#b9c6cc', 0.92, 0.34, 46],
      ['#9aa8ae', 0.94, 0.48, 64],
      ['#7c8a91', 0.97, 0.62, 84],
    ] as const) {
      let x = -20;
      while (x < W + 20) {
        const w = step * (0.6 + rand() * 0.8);
        const h = H * (height * (0.45 + rand() * 0.75));
        g.fillStyle = tone;
        g.fillRect(x, H * base - h, w, h);
        // Windows: a grid of soft lights.
        g.fillStyle = 'rgba(255,248,224,0.28)';
        for (let wy = H * base - h + 14; wy < H * base - 10; wy += 18) {
          for (let wx = x + 8; wx < x + w - 8; wx += 14) if (rand() > 0.62) g.fillRect(wx, wy, 4, 7);
        }
        x += w + 6;
      }
    }
    // Haze at the foot.
    const haze = g.createLinearGradient(0, H * 0.6, 0, H);
    haze.addColorStop(0, 'rgba(232,227,217,0)');
    haze.addColorStop(1, 'rgba(232,227,217,0.85)');
    g.fillStyle = haze;
    g.fillRect(0, H * 0.6, W, H * 0.4);
  };
}

/** A board's picture: a clean white productivity display with columns of cards, in the accent ink. */
export function boardFace(ink: string, seed: number): (g: CanvasRenderingContext2D) => void {
  return (g) => {
    const W = 512;
    const H = 256;
    const rand = seeded(seed);
    g.fillStyle = '#f5f4f0';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#20232a';
    g.fillRect(0, 0, W, 34);
    g.fillStyle = ink;
    g.fillRect(14, 12, 90, 10);
    g.fillStyle = 'rgba(255,255,255,0.65)';
    for (let i = 0; i < 4; i++) g.fillRect(W - 30 - i * 18, 14, 8, 8);
    const cols = 3;
    for (let c = 0; c < cols; c++) {
      const x = 16 + c * (W / cols);
      const w = W / cols - 26;
      g.fillStyle = 'rgba(32,35,42,0.06)';
      g.fillRect(x, 48, w, H - 64);
      g.fillStyle = '#20232a';
      g.fillRect(x + 10, 58, w * 0.4, 7);
      const cards = 3 + Math.floor(rand() * 3);
      for (let k = 0; k < cards; k++) {
        const y = 78 + k * 44;
        g.fillStyle = '#ffffff';
        g.fillRect(x + 8, y, w - 16, 34);
        g.fillStyle = c === 1 ? ink : 'rgba(32,35,42,0.35)';
        g.fillRect(x + 16, y + 9, w * 0.22, 5);
        g.fillStyle = 'rgba(32,35,42,0.5)';
        g.fillRect(x + 16, y + 20, w * (0.35 + rand() * 0.4), 4);
      }
    }
  };
}

/** A whiteboard: marker scribbles and a diagram or two. */
export function whiteboardFace(): (g: CanvasRenderingContext2D) => void {
  return (g) => {
    const W = 512;
    const H = 256;
    const rand = seeded(23);
    g.fillStyle = '#f7f7f4';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(40,80,140,0.75)';
    g.lineWidth = 3;
    g.strokeRect(30, 40, 120, 70);
    g.strokeRect(200, 40, 120, 70);
    g.beginPath();
    g.moveTo(150, 75);
    g.lineTo(200, 75);
    g.stroke();
    g.strokeStyle = 'rgba(190,60,60,0.7)';
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      const y = 140 + i * 20;
      g.moveTo(30, y);
      g.lineTo(160 + rand() * 130, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(40,110,70,0.75)';
    for (let i = 0; i < 8; i++) g.fillRect(320 + (i % 4) * 42, 150 + Math.floor(i / 4) * 34, 30, 22);
    g.fillStyle = 'rgba(40,80,140,0.7)';
    g.font = '700 22px ui-sans-serif, system-ui, sans-serif';
    g.fillText('Q4 plan', 30, 30);
  };
}
