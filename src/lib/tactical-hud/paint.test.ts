import { afterEach, expect, it, vi } from 'vitest';
import { previewArtwork } from './paint';

afterEach(() => vi.unstubAllGlobals());

it('releases a rejected artwork load instead of poisoning the shared cache', async () => {
  const decode = vi
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(new Error('Temporary artwork failure'))
    .mockResolvedValue(undefined);
  vi.stubGlobal(
    'Image',
    class {
      decode = decode;
    },
  );
  vi.stubGlobal(
    'FontFace',
    class {
      load() {
        return Promise.resolve(this);
      }
    },
  );
  const original = Object.getOwnPropertyDescriptor(document, 'fonts');
  Object.defineProperty(document, 'fonts', { configurable: true, value: { add: vi.fn() } });
  try {
    await expect(previewArtwork([])).rejects.toThrow('Temporary artwork failure');
    await expect(previewArtwork([])).resolves.toEqual([]);
    await expect(previewArtwork([])).resolves.toEqual([]);
    expect(decode).toHaveBeenCalledTimes(2);
  } finally {
    if (original) Object.defineProperty(document, 'fonts', original);
    else Reflect.deleteProperty(document, 'fonts');
  }
});
