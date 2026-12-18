import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync, lstatSync, openSync, readSync, realpathSync} from 'node:fs';
import {join, relative, isAbsolute, sep} from 'node:path';
import {verifySource} from './rights.mjs';

export function hash(path) {
  const fd = openSync(path, 'r');
  try {
    const digest = createHash('sha256');
    const buffer = Buffer.alloc(1024 * 1024);
    let size;
    while ((size = readSync(fd, buffer))) digest.update(buffer.subarray(0, size));
    return digest.digest('hex');
  } finally {
    closeSync(fd);
  }
}

export function asset(dir, name, extension) {
  const parts = typeof name === 'string' ? name.split(/[\\/]/) : [];
  if (!parts.length || !name.toLowerCase().endsWith(extension) || parts.some(p =>
    !/^[\p{L}\p{M}\p{N}_ -][\p{L}\p{M}\p{N}_. -]*$/u.test(p) || /[. ]$/.test(p) ||
    /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i.test(p))) {
    throw Error('Geçersiz assets yolu.');
  }
  let path = dir;
  for (const part of ['assets', ...parts]) {
    path = join(path, part);
    const stat = lstatSync(path, {throwIfNoEntry: false});
    if (!stat || stat.isSymbolicLink()) throw Error('Eksik dosya veya bağlantı içeren assets yolu.');
  }
  const rel = relative(realpathSync.native(join(dir, 'assets')), realpathSync.native(path));
  const stat = lstatSync(path);
  if (isAbsolute(rel) || rel.startsWith('..' + sep) || !stat.isFile() || stat.nlink !== 1) {
    throw Error('assets içinde bağımsız bir dosya gerekli.');
  }
  return path;
}

function check(ok, message) {
  if (!ok) throw Error(message);
}
function fields(value, allowed) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(k => allowed.includes(k)), 'Geçersiz içerik alanı.');
}
function text(value, max) {
  check(typeof value === 'string' && value.trim() && value.length <= max && !/[\p{C}]/u.test(value),
    'Geçersiz grafik metni.');
  return value.trim();
}

const input = ['-protocol_whitelist', 'file', '-f', 'mov', '-enable_drefs', '0', '-use_absolute_path', '0'];
export function validate(value, frames, fps, dir, probe) {
  const {type} = value ?? {};
  if (type === 'clip') {
    fields(value, ['type', 'path', 'fit', 'startFrame', 'source']);
    const {path, fit = 'contain', startFrame = 0} = value;
    check(['cover', 'contain'].includes(fit), 'Geçersiz klip yerleşimi.');
    check(Number.isSafeInteger(startFrame) && startFrame >= 0, 'Geçersiz klip başlangıcı.');
    const file = asset(dir, path, '.mp4');
    const {streams} = JSON.parse(execFileSync(probe, ['-v', 'error', ...input, '-select_streams', 'V:0',
      '-show_entries', 'stream=duration,start_time,sample_aspect_ratio', '-of', 'json', file], {windowsHide: true}));
    const video = streams[0];
    check(video && Number(video.start_time) === 0 && ['1:1', undefined].includes(video.sample_aspect_ratio),
      'Klip sıfırdan başlayan kare pikselli bir video içermeli.');
    check(Number(video.duration) * fps + 0.00002 >= startFrame + frames, 'Klip çok kısa.');
    const assetHash = hash(file);
    const content = {type, path, fit, startFrame};
    if (Object.hasOwn(value, 'source')) content.source = verifySource(value.source, assetHash);
    return {content, assetHash};
  }
  check(type === 'chapter' || type === 'diagram', 'Geçersiz içerik türü.');
  fields(value, ['type', 'title', 'palette', 'startFrame', 'endFrame', type === 'chapter' ? 'kicker' : 'labels']);
  const {palette = ['#102636', '#fff2ce', '#ff8651'], startFrame = 0, endFrame = frames - 1} = value;
  check(Array.isArray(palette) && palette.length === 3 &&
    palette.every(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)), 'Geçersiz palet.');
  check(Number.isInteger(startFrame) && Number.isInteger(endFrame) &&
    0 <= startFrame && startFrame < endFrame && endFrame < frames, 'Geçersiz grafik zamanı.');
  const content = {type, title: text(value.title, 24), palette, startFrame, endFrame};
  if (type === 'chapter') content.kicker = text(value.kicker, 30);
  else {
    check(Array.isArray(value.labels) && value.labels.length === 3, 'Üç etiket gerekli.');
    content.labels = value.labels.map(label => text(label, 12));
  }
  return {content};
}

// Remotion'a yalnız seçilen sessiz kareler sunulur. Yol veya ham MP4 aktarılmaz.
export function extract(scene, plan, dir, temp, ffmpeg) {
  const {path, startFrame} = scene.content;
  const file = asset(dir, path, '.mp4');
  const count = scene.last - scene.first + 1;
  ffmpeg(temp, ...input, '-ss', String(startFrame / plan.fps), '-i', file,
    '-map', '0:V:0', '-an', '-sn', '-dn', '-frames:v', String(count), '-r', String(plan.fps),
    '-fps_mode', 'cfr', '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease',
    '-c:v', 'png', '-start_number', '0', '%d.png');
  check(lstatSync(join(temp, (count - 1) + '.png'), {throwIfNoEntry: false}) && hash(file) === scene.assetHash,
    'Klip kareleri eksik veya dosya değişti.');
}
