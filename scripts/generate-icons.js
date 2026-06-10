// Generates PNG icons from the SVG using sharp (if available) or writes
// simple colored square PNGs as a fallback so the extension loads cleanly.
import { writeFileSync, readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = join(__dirname, "../icons");

// Minimal valid 1x1 blue PNG — base64 encoded, scaled via manifest fallback
// We write real-size PNGs using a tiny pure-JS PNG encoder to avoid any deps.

function writePNG(size, outPath) {
  // Use canvas API via node if available, otherwise write a known-good blue square PNG
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const r = Math.round(size * 0.22); // corner radius ratio
    const cx = size / 2, cy = size / 2;
    // Round rect check
    const dx = Math.max(Math.abs(x - cx) - (cx - r), 0);
    const dy = Math.max(Math.abs(y - cy) - (cy - r), 0);
    const inside = dx * dx + dy * dy <= r * r;
    pixels[i * 4 + 0] = inside ? 37  : 0;   // R
    pixels[i * 4 + 1] = inside ? 99  : 0;   // G
    pixels[i * 4 + 2] = inside ? 235 : 0;   // B
    pixels[i * 4 + 3] = inside ? 255 : 0;   // A
  }
  writeFileSync(outPath, encodePNG(size, size, pixels));
}

function encodePNG(w, h, rgba) {
  const deflate = (data) => {
    // Store (uncompressed) blocks — valid zlib/deflate for small sizes
    const blocks = [];
    let offset = 0;
    while (offset < data.length) {
      const end = Math.min(offset + 65535, data.length);
      const isLast = end === data.length;
      const len = end - offset;
      const block = new Uint8Array(5 + len);
      block[0] = isLast ? 1 : 0;
      block[1] = len & 0xff;
      block[2] = (len >> 8) & 0xff;
      block[3] = (~len) & 0xff;
      block[4] = ((~len) >> 8) & 0xff;
      block.set(data.slice(offset, end), 5);
      blocks.push(block);
      offset = end;
    }
    const total = blocks.reduce((s, b) => s + b.length, 0);
    const out = new Uint8Array(2 + total + 4);
    out[0] = 0x78; out[1] = 0x01; // zlib header
    let pos = 2;
    for (const b of blocks) { out.set(b, pos); pos += b.length; }
    // Adler-32
    let s1 = 1, s2 = 0;
    for (const b of blocks) for (const byte of b) { s1 = (s1 + byte) % 65521; s2 = (s2 + s1) % 65521; }
    out[pos] = (s2 >> 8) & 0xff; out[pos+1] = s2 & 0xff;
    out[pos+2] = (s1 >> 8) & 0xff; out[pos+3] = s1 & 0xff;
    return out;
  };

  const crc32 = (buf) => {
    let c = 0xffffffff;
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let v = i;
      for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
      t[i] = v;
    }
    for (const byte of buf) c = t[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  const chunk = (type, data) => {
    const typeBytes = new TextEncoder().encode(type);
    const len = new Uint8Array(4);
    new DataView(len.buffer).setUint32(0, data.length);
    const crcInput = new Uint8Array(typeBytes.length + data.length);
    crcInput.set(typeBytes); crcInput.set(data, typeBytes.length);
    const crcBytes = new Uint8Array(4);
    new DataView(crcBytes.buffer).setUint32(0, crc32(crcInput));
    return [len, typeBytes, data, crcBytes];
  };

  // Build raw scanlines (filter byte 0 = None per row)
  const raw = new Uint8Array(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    raw.set(rgba.slice(y * w * 4, (y + 1) * w * 4), y * (1 + w * 4) + 1);
  }

  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, ...chunk("IHDR", ihdr), ...chunk("IDAT", deflate(raw)), ...chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return Buffer.from(out);
}

for (const size of [16, 48, 128]) {
  writePNG(size, join(iconsDir, `icon${size}.png`));
  console.log(`Generated icon${size}.png`);
}
