import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { reviewBundle, saveBundle } from '../lib/support';
import { SupportBundle } from './SupportBundle';
vi.mock('../lib/support', () => ({ reviewBundle: vi.fn(), saveBundle: vi.fn() }));
vi.mock('./tactical-hud/settings/use-support-report', () => ({ useSupportReport: () => ({}) }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const data = {
  bytes: 3280,
  token: 'one',
  key_missing: false,
  revision_missing: false,
  summary: {
    events: 3,
    journal: 1,
    hud: 0,
    helper: 0,
    snapshot: 0,
    intel: 0,
    checkpoints: 1,
    gaps: 0,
    recovered: 0,
    helper_identified: false,
  },
};
it('requires a new review after selection changes and after a cancelled native save', async () => {
  vi.mocked(reviewBundle).mockResolvedValue(data);
  vi.mocked(saveBundle).mockResolvedValue('Cancelled');
  render(<SupportBundle enabled available />);
  const review = screen.getByRole('button', { name: 'Review bundle' });
  expect(screen.queryByText(/relative timings/)).toBeNull();
  fireEvent.click(review);
  expect(await screen.findByText(/relative timings/)).toBeVisible();
  expect(screen.getByText(/Excludes names/)).toBeVisible();
  expect(saveBundle).not.toHaveBeenCalled();
  expect(await screen.findByText('Save encrypted file')).toBeEnabled();
  expect(reviewBundle).toHaveBeenCalledWith('Quarter', null);
  fireEvent.change(screen.getByLabelText('Time range'), { target: { value: 'Hour' } });
  expect(screen.queryByText('Save encrypted file')).toBeNull();
  fireEvent.change(screen.getByLabelText('Symptom (optional)'), {
    target: { value: 'MissingHud' },
  });
  fireEvent.click(review);
  fireEvent.click(await screen.findByText('Save encrypted file'));
  expect(reviewBundle).toHaveBeenLastCalledWith('Hour', 'MissingHud');
  expect(saveBundle).toHaveBeenCalledWith('one');
  await screen.findByText('Save cancelled.');
  expect(screen.queryByText('Save encrypted file')).toBeNull();
});
it('reviews the optional additional activity counts', async () => {
  vi.mocked(reviewBundle).mockResolvedValue({
    ...data,
    summary: {
      ...data.summary,
      extra: {
        navigation: 1,
        providers: 2,
        mining: 3,
        exobiology: 4,
        combat: 5,
        playback: 6,
        vr: 7,
        recovery: 8,
      },
    },
  });
  render(<SupportBundle enabled available />);
  fireEvent.click(screen.getByText('Review bundle'));
  const label = await screen.findByText('VR runtime');
  expect(label.nextElementSibling).toHaveTextContent('7');
});
it('shows missing coverage and refuses export without a configured recipient', async () => {
  vi.mocked(reviewBundle).mockResolvedValue({ ...data, token: null, key_missing: true });
  render(<SupportBundle enabled={false} available />);
  expect(screen.getByText('Current recording session')).toBeDisabled();
  fireEvent.click(screen.getByText('Review bundle'));
  await screen.findByText(/Review only/);
  expect(screen.getAllByText('No records')).toHaveLength(4);
  expect(screen.queryByText('Save encrypted file')).toBeNull();
  expect(saveBundle).not.toHaveBeenCalled();
});
