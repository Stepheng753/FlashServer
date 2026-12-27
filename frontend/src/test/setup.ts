import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());
// jsdom has no canvas; charts simply are not drawn
HTMLCanvasElement.prototype.getContext = () => null;
