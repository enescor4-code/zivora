// Remotion FFmpeg 7.1, mov_text paketlerini kopyalar ama SRT kodlayamaz.
// Üç ardışık altyazıyı tek parçalı, metin akışlı bir MP4 olarak kur.
const u16 = n => {const b = Buffer.alloc(2); b.writeUInt16BE(n); return b;};
const u32 = n => {const b = Buffer.alloc(4); b.writeUInt32BE(n); return b;};
const bytes = (...parts) => Buffer.concat(parts.map(p => typeof p === 'string' ? Buffer.from(p) : p));
function box(type, ...parts) {
  const body = bytes(...parts);
  return bytes(u32(body.length + 8), type, body);
}

export function captions() {
  const cues = [[1750, 'İlk ışık'], [2500, 'Güneş dağların üstünde'], [1750, 'Gün batıyor']];
  const samples = cues.map(([, text]) => bytes(u16(Buffer.byteLength(text)), text));
  const zero = Buffer.alloc;
  const total = cues.reduce((sum, [ms]) => sum + ms, 0);
  const duration = u32(total);
  const clock = bytes(zero(12), u32(1000), duration);
  const matrix = bytes(u32(65536), zero(12), u32(65536), zero(12), u32(0x40000000));
  const ftyp = box('ftyp', 'isom', u32(512), 'isomiso2mp41');
  const mvhd = box('mvhd', clock, u32(65536), u16(256), zero(10), matrix, zero(24), u32(2));
  const tkhd = box('tkhd', u32(3), zero(8), u32(1), zero(4), duration, zero(16), matrix, zero(8));
  // Mikrosaniye tabanı, FFmpeg'in bitişik altyazılar arasına boş paket eklemesini önler.
  const mdhd = box('mdhd', zero(12), u32(1000000), u32(total * 1000), u16(0x52b2), u16(0)); // tur
  const hdlr = box('hdlr', zero(8), 'sbtl', zero(13));
  const dinf = box('dinf', box('dref', u32(0), u32(1), box('url ', u32(1))));
  const style = bytes(zero(4), u16(1), Buffer.from([0, 18]), u32(0xffffffff));
  const font = box('ftab', u16(1), u16(1), Buffer.from([5]), 'Arial');
  const entry = box('tx3g', zero(6), u16(1), u32(0), Buffer.from([1, 255]), zero(12), style, font);
  const count = u32(cues.length);
  const stbl = box('stbl',
    box('stsd', u32(0), u32(1), entry),
    box('stts', u32(0), count, ...cues.map(([ms]) => bytes(u32(1), u32(ms * 1000)))),
    box('stsc', u32(0), u32(1), u32(1), count, u32(1)),
    box('stsz', u32(0), u32(0), count, ...samples.map(s => u32(s.length))),
    box('stco', u32(0), u32(1), u32(ftyp.length + 8)));
  const minf = box('minf', box('nmhd', u32(0)), dinf, stbl);
  const trak = box('trak', tkhd, box('mdia', mdhd, hdlr, minf));
  return bytes(ftyp, box('mdat', ...samples), box('moov', mvhd, trak));
}
