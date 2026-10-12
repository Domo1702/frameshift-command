// Synthetic tetrahedron for exercising GLB loading; never shipped as ship artwork.
export function testGlb(external = false) {
  const binary = Buffer.alloc(72);
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((n, i) => binary.writeFloatLE(n, i * 4));
  [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3].forEach((n, i) => binary.writeUInt16LE(n, 48 + i * 2));
  const json = Buffer.from(
    JSON.stringify({
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
      buffers: [
        { byteLength: 72, ...(external ? { uri: 'https://example.invalid/mesh.bin' } : {}) },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: 48 },
        { buffer: 0, byteOffset: 48, byteLength: 24 },
      ],
      accessors: [
        {
          bufferView: 0,
          componentType: 5126,
          count: 4,
          type: 'VEC3',
          min: [0, 0, 0],
          max: [1, 1, 1],
        },
        { bufferView: 1, componentType: 5123, count: 12, type: 'SCALAR' },
      ],
    }),
  );
  const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20);
  json.copy(padded);
  const result = Buffer.alloc(12 + 8 + padded.length + 8 + binary.length);
  result.writeUInt32LE(0x46546c67, 0);
  result.writeUInt32LE(2, 4);
  result.writeUInt32LE(result.length, 8);
  result.writeUInt32LE(padded.length, 12);
  result.writeUInt32LE(0x4e4f534a, 16);
  padded.copy(result, 20);
  const offset = 20 + padded.length;
  result.writeUInt32LE(binary.length, offset);
  result.writeUInt32LE(0x004e4942, offset + 4);
  binary.copy(result, offset + 8);
  return result;
}
