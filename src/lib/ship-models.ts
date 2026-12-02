import { record, rows } from './source-row';
export type ShipModelAsset = {
  hull: string;
  name: string;
  format: 'glb' | 'stl';
  data: ArrayBuffer;
};

export const hullKey = (symbol: string) => symbol.toLowerCase().replace(/[^a-z0-9_]/g, '');
const openModels = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('frameshift-ship-models', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('models', { keyPath: 'hull' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Local model storage is unavailable.'));
  });
export async function modelStorage(
  hull: string,
  action: 'get' | 'put' | 'delete',
  asset?: ShipModelAsset,
) {
  const db = await openModels();
  try {
    return await new Promise<ShipModelAsset | undefined>((resolve, reject) => {
      const tx = db.transaction('models', action === 'get' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('models');
      const request =
        action === 'get'
          ? store.get(hull)
          : action === 'put'
            ? store.put(asset)
            : store.delete(hull);
      // WHY: IndexedDB returns stored values untyped; this store only ever holds the assets `put` writes here.
      tx.oncomplete = () =>
        resolve(action === 'get' ? (request.result as ShipModelAsset | undefined) : undefined);
      tx.onerror = () => reject(new Error('Could not save the model locally.'));
      tx.onabort = () => reject(new Error('Local model storage was interrupted.'));
    });
  } finally {
    db.close();
  }
}

export async function readModelFile(file: File, hull: string): Promise<ShipModelAsset> {
  const format = file.name.toLowerCase().endsWith('.glb')
    ? 'glb'
    : file.name.toLowerCase().endsWith('.stl')
      ? 'stl'
      : null;
  if (!format) throw new Error('Choose a GLB or STL file.');
  if (!file.size || file.size > 25 * 1024 * 1024)
    throw new Error('Choose a model smaller than 25 MB.');
  const data = await file.arrayBuffer();
  if (format === 'glb') {
    const view = new DataView(data);
    if (
      data.byteLength < 20 ||
      view.getUint32(0, true) !== 0x46546c67 ||
      view.getUint32(4, true) !== 2 ||
      view.getUint32(8, true) !== data.byteLength ||
      view.getUint32(16, true) !== 0x4e4f534a
    )
      throw new Error('This is not a valid GLB 2.0 file.');
    const length = view.getUint32(12, true);
    if (length > data.byteLength - 20) throw new Error('The GLB file is incomplete.');
    const json = record(JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, length))));
    for (const resource of [...rows(json?.buffers), ...rows(json?.images)]) {
      const uri = resource.uri;
      if (uri && (typeof uri !== 'string' || !uri.startsWith('data:')))
        throw new Error('Use a self-contained GLB with embedded textures and buffers.');
    }
    if (Array.isArray(json?.extensionsRequired) && json.extensionsRequired.length)
      throw new Error('Export an uncompressed GLB without required extensions.');
  } else if (
    data.byteLength >= 84 &&
    new DataView(data).getUint32(80, true) * 50 + 84 === data.byteLength &&
    new DataView(data).getUint32(80, true) > 400_000
  ) {
    throw new Error('This mesh is too detailed. Use fewer than 400,000 triangles.');
  }
  return { hull, name: file.name, format, data };
}
