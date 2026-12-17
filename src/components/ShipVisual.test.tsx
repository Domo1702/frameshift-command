import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShipVisual } from './ShipVisual';
import { shipPhoto } from '../lib/ship-photos';
vi.mock('../lib/ship-models', async (original) => ({
  ...(await original<typeof import('../lib/ship-models')>()),
  modelStorage: vi.fn().mockResolvedValue(undefined),
}));
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
describe('Matching hull photo slideshow', () => {
  it('displays the available photo immediately for a hull without a vector or imported model', () => {
    render(<ShipVisual symbol="MediumSmuggler01" />);
    const photo = screen.getByAltText('Copperhead ship photo');
    expect(photo).toBeVisible();
    fireEvent.load(photo);
    act(() => {
      vi.advanceTimersByTime(60000);
    });
    expect(photo).toBeVisible();
    expect(screen.queryByRole('group', { name: 'Ship image slideshow' })).toBeNull();
    fireEvent.error(photo);
    expect(screen.queryByAltText('Copperhead ship photo')).toBeNull();
  });
  it('keeps the current hull for 30 seconds, alternates, pauses and selects manually', () => {
    render(<ShipVisual symbol="anaconda" compact />);
    const photo = screen.getByAltText('Anaconda ship photo');
    expect(photo).toHaveAttribute('src', '/ships/photos/anaconda.webp');
    expect(photo).not.toBeVisible();
    fireEvent.load(photo);
    act(() => {
      vi.advanceTimersByTime(29999);
    });
    expect(photo).not.toBeVisible();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(photo).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(30000);
    });
    expect(photo).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Show matching ship photo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause ship slideshow' }));
    act(() => {
      vi.advanceTimersByTime(90000);
    });
    expect(photo).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Show current ship visual' }));
    expect(photo).not.toBeVisible();
  });
  it('resets to the new hull on ship changes and falls back safely when an image fails', () => {
    const view = render(<ShipVisual symbol="anaconda" />);
    fireEvent.load(screen.getByAltText('Anaconda ship photo'));
    act(() => {
      vi.advanceTimersByTime(30000);
    });
    view.rerender(<ShipVisual symbol="python" />);
    expect(screen.queryByAltText('Anaconda ship photo')).toBeNull();
    const photo = screen.getByAltText('Python ship photo');
    expect(photo).not.toBeVisible();
    fireEvent.error(photo);
    act(() => {
      vi.advanceTimersByTime(60000);
    });
    expect(screen.getByAltText('Python hull illustration')).toBeVisible();
    expect(screen.queryByRole('group', { name: 'Ship image slideshow' })).toBeNull();
    expect(shipPhoto('unknown-hull')).toBeUndefined();
    expect(shipPhoto('Federation_Corvette')?.name).toBe('Federal Corvette');
    expect(shipPhoto('CobraMkIV')?.name).toBe('Cobra Mk IV');
  });
});
