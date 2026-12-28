// One padlock per owner. The sign on it (flame, drop, bolt, rising heat, waves) says whose it is without relying on colour.
import { node } from './garden.js';
const SIGNS = {
  gas: ['M24 28c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2.500-6.500c1 1 1.700 1.600 2 3c1.600-2 2-4.500 1.500-7.500z', ''],
  water: ['M24 28c3 4.500 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 3-6.500 6-11z', ''],
  power: ['M26 27l-8 10.500h5l-1.500 7.500l8-10.500h-5z', ''],
  heat: ['M17 45c-3-3 3-5 0-8s3-5 0-8M24 45c-3-3 3-5 0-8s3-5 0-8M31 45c-3-3 3-5 0-8s3-5 0-8', ' lines'],
  fibre: ['M16 32c3-3 5-3 8 0s5 3 8 0M16 40c3-3 5-3 8 0s5 3 8 0', ' lines'],
};
export function padlock(id) {
  const svg = node('svg', { viewBox: '0 0 48 52', class: 'padlock', 'aria-hidden': 'true' });
  node('path', { d: 'M12 26V15a12 12 0 0 1 24 0v11', class: 'shackle' }, svg);
  node('rect', { x: 5, y: 23, width: 38, height: 27, rx: 5, class: 'body' }, svg);
  node('path', { d: SIGNS[id]?.[0] || '', class: 'sign' + (SIGNS[id]?.[1] || '') }, svg);
  return svg;
}
