// 의존성 없이 PNG를 직접 인코딩한다. 크림 바탕(#FCFDFA)에 연둣빛 원(#8CBF62).
// 실행: node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([len, name, data, crc]);
}

function pixels(size) {
  const bg = [0xFC, 0xFD, 0xFA];
  const fg = [0x8C, 0xBF, 0x62];
  const c = size / 2;
  const r = size * 0.30;
  const rows = [];

  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    row[0] = 0;                       // 필터 없음
    for (let x = 0; x < size; x++) {
      let hits = 0;                   // 4x4 초과표본으로 계단을 없앤다
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const dx = x + (sx + 0.5) / 4 - c;
          const dy = y + (sy + 0.5) / 4 - c;
          if (dx * dx + dy * dy <= r * r) hits++;
        }
      }
      const a = hits / 16;
      for (let i = 0; i < 3; i++) {
        row[1 + x * 3 + i] = Math.round(bg[i] * (1 - a) + fg[i] * a);
      }
    }
    rows.push(row);
  }
  return Buffer.concat(rows);
}

function png(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;    // 비트 깊이
  ihdr[9] = 2;    // 컬러 타입 2 = RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(pixels(size), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('icons', { recursive: true });
for (const size of [180, 192, 512]) {
  const file = `icons/icon-${size}.png`;
  writeFileSync(file, png(size));
  console.log(`${file} 생성`);
}
