// A small zip writer: no dependency, runs on Windows and macOS alike.
// Entries are { name, data: Buffer, mode?: 0o644 }. Names use "/". It writes
// deflate, or "store" when deflate does not make the file smaller (jpg, webp,
// gz). Unix modes go into the "external attributes", so start.command keeps its
// execute bit after unzip. No zip64: it needs < 65535 files and < 4 GB.
import { deflateRawSync, crc32 } from 'node:zlib';
import { openSync, writeSync, closeSync } from 'node:fs';

const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // a fixed date keeps the zip reproducible
const DOS_TIME = 0;

function localHeader(name, crc, csize, size, method) {
  const n = Buffer.from(name, 'utf8');
  const h = Buffer.alloc(30 + n.length);
  h.writeUInt32LE(0x04034b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(0x0800, 6); // utf-8 names
  h.writeUInt16LE(method, 8);
  h.writeUInt16LE(DOS_TIME, 10);
  h.writeUInt16LE(DOS_DATE, 12);
  h.writeUInt32LE(crc, 14);
  h.writeUInt32LE(csize, 18);
  h.writeUInt32LE(size, 22);
  h.writeUInt16LE(n.length, 26);
  n.copy(h, 30);
  return h;
}

function centralHeader(e) {
  const n = Buffer.from(e.name, 'utf8');
  const h = Buffer.alloc(46 + n.length);
  h.writeUInt32LE(0x02014b50, 0);
  h.writeUInt16LE((3 << 8) | 20, 4); // made by unix
  h.writeUInt16LE(20, 6);
  h.writeUInt16LE(0x0800, 8);
  h.writeUInt16LE(e.method, 10);
  h.writeUInt16LE(DOS_TIME, 12);
  h.writeUInt16LE(DOS_DATE, 14);
  h.writeUInt32LE(e.crc, 16);
  h.writeUInt32LE(e.csize, 20);
  h.writeUInt32LE(e.size, 24);
  h.writeUInt16LE(n.length, 28);
  h.writeUInt32LE(((0o100000 | e.mode) << 16) >>> 0, 38);
  h.writeUInt32LE(e.offset, 42);
  n.copy(h, 46);
  return h;
}

// Writes the zip to `path`; entries may be an iterable (files are read one by one).
export function writeZip(path, entries) {
  const fd = openSync(path, 'w');
  const central = [];
  let offset = 0;
  const put = (buf) => {
    writeSync(fd, buf);
    offset += buf.length;
  };
  try {
    for (const { name, data, mode = 0o644 } of entries) {
      const crc = crc32(data);
      let body = deflateRawSync(data, { level: 6 });
      let method = 8;
      if (body.length >= data.length) {
        body = data;
        method = 0;
      }
      const e = { name, crc, csize: body.length, size: data.length, method, mode, offset };
      put(localHeader(name, crc, body.length, data.length, method));
      put(body);
      central.push(e);
    }
    const start = offset;
    for (const e of central) put(centralHeader(e));
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(central.length, 8);
    end.writeUInt16LE(central.length, 10);
    end.writeUInt32LE(offset - start, 12);
    end.writeUInt32LE(start, 16);
    put(end);
  } finally {
    closeSync(fd);
  }
  return { count: central.length, bytes: offset };
}
