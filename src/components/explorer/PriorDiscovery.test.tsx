import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { PriorDiscovery } from './PriorDiscovery';
afterEach(cleanup);
it('distinguishes prior discovery from personal scans, mapping and first footfall', () => {
  const { getByLabelText, rerender } = render(
    <PriorDiscovery body={{ WasDiscovered: false, mapped_at: 'now', FirstFootfall: true }} />,
  );
  expect(getByLabelText('Not previously discovered').title).toContain('determined on sale');
  rerender(<PriorDiscovery body={{ WasDiscovered: true, WasMapped: false }} />);
  expect(getByLabelText('Previously discovered')).toBeTruthy();
  rerender(<PriorDiscovery body={{ scanned_at: 'now', WasMapped: true }} />);
  expect(getByLabelText('Prior discovery unknown')).toBeTruthy();
});
