// Writes an uncompressed .zip (photos are already compressed).
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = d => { let c = -1; for (const b of d) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
const pack = parts => { const n = parts.reduce((s, [w]) => s + w, 0), v = new DataView(new ArrayBuffer(n)); let o = 0; for (const [w, x] of parts) { w === 2 ? v.setUint16(o, x, true) : v.setUint32(o, x, true); o += w; } return new Uint8Array(v.buffer); };
export function zip(files) {
  const body = [], dir = [], d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate(); let at = 0, dirSize = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), n = f.data.length, meta = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc(f.data)], [4, n], [4, n], [2, name.length], [2, 0]];
    const local = pack([[4, 0x04034b50], ...meta]), central = pack([[4, 0x02014b50], [2, 20], ...meta, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]);
    body.push(local, name, f.data); dir.push(central, name); at += local.length + name.length + n; dirSize += central.length + name.length;
  }
  return new Blob([...body, ...dir, pack([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, dirSize], [4, at], [2, 0]])], { type: 'application/zip' });
}
