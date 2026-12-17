import { beforeEach, describe, expect, it } from 'vitest';
import { openStudioFeature, useStudioNavigation } from './studio-navigation';
import { useSystemNavigation } from './system-workspace';
import { useApp } from './store';

beforeEach(() => {
  useStudioNavigation.setState({ request: undefined });
  useSystemNavigation.setState({ request: undefined });
});

describe('opening a Ships & Builds feature from another screen', () => {
  it('leaves a request for that page with its own id and time, and opens the page', () => {
    openStudioFeature('Engineers', 'F1:Live', false, { engineer: 'Felicity Farseer' });
    const request = useStudioNavigation.getState().request;
    expect(request).toMatchObject({
      page: 'Engineers',
      owner: 'F1:Live',
      demo: false,
      engineer: 'Felicity Farseer',
    });
    expect(request?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(request!.at).getTime()).toBe(request!.serial);
    expect(useApp.getState().page).toBe('Engineers');
    openStudioFeature('Engineers', 'F1:Live', false);
    expect(useStudioNavigation.getState().request?.id).not.toBe(request?.id);
  });
  it('sends module lookups to the outfitting search instead', () => {
    openStudioFeature('Components', 'F1:Live', false, { moduleId: 'fsd-5a' });
    expect(useStudioNavigation.getState().request).toBeUndefined();
    expect(useSystemNavigation.getState().request).toMatchObject({
      mode: 'Outfitting',
      moduleId: 'fsd-5a',
      returnTo: 'Ships & Builds',
    });
  });
});
