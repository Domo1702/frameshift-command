import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createUpdateController } from '../lib/updates';

vi.mock('../lib/build-info', () => ({ previewBuild: true, applicationVersion: '0.3.0-preview.1' }));
const checker = vi.fn();
let controller: ReturnType<typeof createUpdateController>;
vi.mock('../lib/updates', async (original) => {
  const actual = await original<typeof import('../lib/updates')>();
  return {
    ...actual,
    get appUpdates() {
      return controller;
    },
  };
});
import { UpdateSettings, UpdateBanner } from './AppUpdates';
afterEach(cleanup);

it('private preview explains isolation and cannot check, download or install production updates', async () => {
  controller = createUpdateController(checker, false);
  render(
    <>
      <UpdateSettings />
      <UpdateBanner />
    </>,
  );
  expect(screen.getByRole('status')).toHaveTextContent(
    'Private preview: automatic updates and update installation are disabled',
  );
  expect(screen.getByRole('checkbox')).toBeDisabled();
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Check for updates' })).toBeDisabled();
  expect(screen.queryByRole('region', { name: 'App update' })).toBeNull();
  controller.start()();
  await controller.check(true);
  await controller.install();
  expect(checker).not.toHaveBeenCalled();
});
