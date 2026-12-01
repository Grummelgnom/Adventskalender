import * as THREE from 'three';
import type { DoorTheme } from '../calendar/adventData';

const THEME_PALETTE: Record<
  DoorTheme,
  { bg: string; accent: string; border: string; text: string }
> = {
  crimson: {
    bg: '#5f0f1a',
    accent: '#821625',
    border: '#e7c172',
    text: '#fdf6e7',
  },
  spruce: {
    bg: '#103622',
    accent: '#184b31',
    border: '#e7c172',
    text: '#fdf6e7',
  },
  midnight: {
    bg: '#11203d',
    accent: '#1a3059',
    border: '#e7c172',
    text: '#fdf6e7',
  },
  gold: {
    bg: '#755118',
    accent: '#996c22',
    border: '#f7dfa4',
    text: '#fffaf0',
  },
};

/**
 * Erzeugt eine hochauflösende, dekorative Türtextur mit goldener Zierleiste
 * und klar lesbarer Ziffer (1–24).
 */
export function createDoorTexture(
  day: number,
  theme: DoorTheme,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const palette = THEME_PALETTE[theme];

  // Edler Farbverlauf für lackierte Holzoberfläche
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, palette.accent);
  grad.addColorStop(1, palette.bg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Feine vertikale Holzmaserung
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 2;
  for (let x = 10; x < size; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (x % 24 === 0 ? 2 : -2), size);
    ctx.stroke();
  }

  // Äußerer & innerer goldener Zierrahmen
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, size - 28, size - 28);

  ctx.strokeStyle = 'rgba(247, 223, 164, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, size - 52, size - 52);

  // Kleine Ecksterne & goldene Bögen als Filigran-Ornament
  const corners = [
    [34, 34],
    [size - 34, 34],
    [34, size - 34],
    [size - 34, size - 34],
  ];
  ctx.fillStyle = palette.border;
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Zarte Innen-Zierlinie oben und unten
  ctx.strokeStyle = 'rgba(247, 223, 164, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(48, 36);
  ctx.lineTo(size - 48, 36);
  ctx.moveTo(48, size - 36);
  ctx.lineTo(size - 48, size - 36);
  ctx.stroke();

  // Dezenter Schatten unter der Zahl für maximale Lesbarkeit
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 108px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillText(String(day), size / 2 + 2, size / 2 + 5);

  ctx.fillStyle = palette.text;
  ctx.fillText(String(day), size / 2, size / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Erzeugt eine gestreifte Pfefferminz-Textur für Zuckerstangen und Trommeln.
 */
export function createStripeTexture(
  colorA: string,
  colorB: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = colorB;
  for (let i = -size; i < size * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i + 16 + size, size);
    ctx.lineTo(i + size, size);
    ctx.closePath();
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 4);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/**
 * Weicher radialer Schneeflocken-Sprite für das Partikelsystem.
 */
export function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(235, 244, 255, 0.85)');
  grad.addColorStop(1, 'rgba(235, 244, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Warmer goldener Lichtschein (Halo) für Sternspitze und Laternen.
 */
export function createWarmGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    2,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(255, 232, 168, 0.95)');
  grad.addColorStop(0.35, 'rgba(255, 186, 86, 0.42)');
  grad.addColorStop(1, 'rgba(255, 160, 50, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Prozedurale Tannennadel-Textur für detailreichere Zweigebenen.
 */
export function createPineTexture(
  baseHex: string,
  highlightHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Deterministischer PRNG verhindert sichtbare diagonale Wiederholungsmuster
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 1400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 5 + rand() * 8;
    const angle = -Math.PI / 2 + (rand() - 0.5) * 1.1;
    const r = rand();
    ctx.strokeStyle =
      r < 0.12
        ? 'rgba(10, 34, 21, 0.45)'
        : r < 0.94
          ? highlightHex
          : 'rgba(210, 232, 240, 0.14)';
    ctx.lineWidth = 1.1 + rand() * 0.9;
    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;
    for (const ox of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(x + ox, y);
      ctx.lineTo(x + ox + dx, y + dy);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 2);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/**
 * Sanfte Schneefeld-Textur mit zarten Verwehungen für die Winterlichtung.
 */
export function createSnowGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dae6f7';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(176,198,228,0.16)';
    ctx.beginPath();
    ctx.ellipse(
      (y * 19) % size,
      y,
      54,
      6,
      0.12,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/**
 * Weicher radialer Kontaktschatten unter dem Baum.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    12,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(5, 10, 22, 0.72)');
  grad.addColorStop(0.55, 'rgba(5, 10, 22, 0.34)');
  grad.addColorStop(1, 'rgba(5, 10, 22, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Kachelbare Graustufen-Reliefmap (Holz/Rinde) für PBR-Mikrostruktur.
 */
export function createWoodBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const shade = 112 + Math.floor(Math.sin(y * 0.45) * 24 + Math.cos(y * 1.3) * 14);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = maxAnisotropy;
  return texture;
}
