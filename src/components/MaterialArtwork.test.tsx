import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MaterialArtwork } from './MaterialArtwork';
import { materialArtwork } from '../lib/material-artwork';

afterEach(cleanup);
it('keeps the adjacent name as the accessible label and recovers after a failed image', () => {
  const { container, rerender } = render(<MaterialArtwork symbol="iron" category="Raw" />);
  const img = container.querySelector('img')!;
  expect(img).toHaveAttribute('alt', '');
  expect(img).toHaveAttribute('loading', 'lazy');
  expect(img.closest('[aria-hidden]')).toHaveAttribute('aria-hidden', 'true');
  fireEvent.error(img);
  expect(container.querySelector('img')).toBeNull();
  expect(container.querySelector('svg')).not.toBeNull();
  rerender(<MaterialArtwork symbol="polonium" category="Raw" eager />);
  expect(container.querySelector('img')).toHaveAttribute('src', materialArtwork('polonium'));
  expect(container.querySelector('img')).toHaveAttribute('loading', 'eager');
});
it('has a graceful category fallback for future or unknown materials', () => {
  const { container } = render(<MaterialArtwork symbol="future_material" category="Encoded" />);
  expect(container.querySelector('img')).toBeNull();
  expect(container.querySelector('svg')).not.toBeNull();
});
