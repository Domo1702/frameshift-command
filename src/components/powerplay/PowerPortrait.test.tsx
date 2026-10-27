import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { PowerPortrait } from './PowerPortrait';

afterEach(cleanup);
it('replaces the image immediately for a changed pledge and clears it on leaving', () => {
  const { rerender } = render(<PowerPortrait power="Aisling Duval" />);
  expect(screen.getByRole('img', { name: 'Aisling Duval portrait' })).toHaveAttribute(
    'src',
    '/powers/aisling-duval.jpg',
  );
  rerender(<PowerPortrait power="Nakato Kaine" />);
  expect(screen.queryByRole('img', { name: 'Aisling Duval portrait' })).not.toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Nakato Kaine portrait' })).toBeInTheDocument();
  rerender(<PowerPortrait power={null} />);
  expect(screen.getByRole('img', { name: 'Power portrait unavailable' })).toBeInTheDocument();
  expect(document.querySelector('img')).toBeNull();
});

it('falls back on an image error without breaking the next Commander portrait', () => {
  const { rerender } = render(<PowerPortrait power="Aisling Duval" />);
  fireEvent.error(screen.getByRole('img', { name: 'Aisling Duval portrait' }));
  expect(screen.getByRole('img', { name: 'Power portrait unavailable' })).toBeInTheDocument();
  rerender(<PowerPortrait power="Jerome Archer" />);
  expect(screen.getByRole('img', { name: 'Jerome Archer portrait' })).toBeInTheDocument();
  rerender(<PowerPortrait power="Future Power" />);
  expect(document.querySelector('img')).toBeNull();
});
