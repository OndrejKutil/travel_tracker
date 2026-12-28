/* Map markers, drawn on a canvas. */
import { ICONS } from '../lib/icons';
import { C } from './style';

function canvas(size: number) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  return c.getContext('2d')!;
}

/** `size` 1 is one place; several in one dot are larger. */
export function marker(shape: 'city' | 'peak', fill: string, stroke: string, size = 1) {
  const x = canvas(44 * size);
  x.scale(size, size);
  x.beginPath();
  if (shape === 'peak') {
    x.moveTo(22, 7);
    x.lineTo(38, 35);
    x.lineTo(6, 35);
    x.closePath();
  } else x.arc(22, 22, 10, 0, 7);
  x.lineJoin = 'round';
  x.lineWidth = 4 / size;
  x.fillStyle = fill;
  x.strokeStyle = stroke;
  x.fill();
  x.stroke();
  return x.getImageData(0, 0, 44 * size, 44 * size);
}

export function house() {
  const x = canvas(56);
  x.beginPath();
  x.arc(28, 28, 24, 0, 7);
  x.fillStyle = C.ink;
  x.strokeStyle = C.sea;
  x.lineWidth = 4;
  x.fill();
  x.stroke();
  x.beginPath();
  const corners = [
    [28, 14],
    [42, 27],
    [38, 27],
    [38, 40],
    [31, 40],
    [31, 32],
    [25, 32],
    [25, 40],
    [18, 40],
    [18, 27],
    [14, 27],
  ];
  for (const [a, b] of corners) x.lineTo(a, b);
  x.closePath();
  x.lineJoin = 'round';
  x.lineWidth = 2;
  x.fillStyle = x.strokeStyle = C.sea;
  x.fill();
  x.stroke();
  return x.getImageData(0, 0, 56, 56);
}

/** Pins of a plan: a disc for a number or a letter, one with a bed, and a small dot. */
export function pin(tone: 'num' | 'bed' | 'opt' | 'dot') {
  const x = canvas(68);
  x.beginPath();
  x.arc(34, 34, tone === 'dot' ? 15 : 29, 0, 7);
  x.fillStyle = tone === 'num' || tone === 'dot' ? C.wish : C.ink;
  x.strokeStyle = C.sea;
  x.lineWidth = 5;
  x.fill();
  x.stroke();
  if (tone === 'bed') {
    x.translate(12, 12);
    x.scale(1.83, 1.83);
    x.strokeStyle = '#1a222c';
    x.lineWidth = 2.1;
    x.lineCap = x.lineJoin = 'round';
    x.stroke(new Path2D(ICONS.stay));
  }
  return x.getImageData(0, 0, 68, 68);
}
