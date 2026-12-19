import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {asset, hash, validate} from './content.mjs';
import {local} from './media.mjs';
import {credits} from './rights.mjs';

// dd617ea işlerinde timed.mjs dosyasının LF veya CRLF özeti imzaya dahildi.
// Yalnız eski biçimde, plan ve diğer tüm girdiler de eşleşiyorsa kabul et.
export function timedSource(plan, options, previous) {
  const prefix = createHash('sha256').update(JSON.stringify(plan)).update(hash(local('planned.jsx')));
  const srt = hash(resolve(options.srt));
  const wav = options.wav ? hash(resolve(options.wav)) : '';
  const sign = code => prefix.copy().update(code).update(srt).update(wav).digest('hex');
  const code = hash(local('timed.mjs'));
  if (options.clips || previous?.clips) return sign(code + ':clips');
  const current = sign(code);
  if (previous && previous.source !== current) {
    const legacy = ['c0022af09fe2ca29a3dc7183105b0cfb2055e3fed4a30d8ffba82dd4fd07496f',
      '448caf6e802aa0ac8bdfce88d695db76980150e0dd3ea69237f6a048026efd8d'];
    if (legacy.some(code => sign(code) === previous.source)) return previous.source;
  }
  return current;
}

// Süre etiketi sağlam görünse de kesik bir MP4 ikinci sahnede yarım iş bırakmasın.
function checkFrames(file, start, count, fps, ffmpeg) {
  const log = execFileSync(ffmpeg, ['-v', 'error', '-xerror', '-nostdin', '-protocol_whitelist', 'file',
    '-f', 'mov', '-enable_drefs', '0', '-use_absolute_path', '0', '-ss', String(start / fps), '-i', file,
    '-map', '0:V:0', '-an', '-sn', '-dn', '-frames:v', String(count), '-r', String(fps), '-fps_mode', 'cfr',
    '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease', '-c:v', 'png', '-progress', 'pipe:1', '-f', 'null', '-'], {encoding: 'utf8', windowsHide: true, stdio: 'pipe'});
  if (Number([...log.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1]) !== count) throw Error('Klip kareleri eksik.');
}

export function bindClips(options, previous, names, dir, plan, ffmpeg, probe) {
  if (options.clip || (options.clips && (options.clips.length !== 1 ||
      [options.scene, options.zoom, options.frames].some(v => v !== undefined)))) {
    throw Error('--clips tek başına kullanılmalı.');
  }
  if (previous ? !previous.clips || previous.clip : names.some(n => n !== 'assets')) {
    throw Error('--clips için yalnız assets içeren yeni bir iş klasörü kullanın.');
  }
  const name = options.clips?.[0] ?? previous?.clips?.name;
  const raw = readFileSync(asset(dir, name, '.json'), 'utf8');
  const list = JSON.parse(raw);
  if (!Array.isArray(list) || list.length < 2 || list.length > 4) throw Error('2–4 klip belirtin.');
  const selected = new Set();
  const targets = list.map(({scene: id, ...entry}) => {
    const target = plan.scenes.find(s => s.id === id);
    if (!target || selected.has(id)) throw Error('Plandan farklı sahne kimlikleri seçin.');
    selected.add(id);
    const frames = target.last - target.first + 1;
    if (frames > 12 * plan.fps) throw Error('Klip sahnesi en fazla 12 saniye olabilir.');
    if (entry.type !== 'clip' || !entry.source) throw Error('Her klip için doğrulanmış source gerekli.');
    const data = validate(entry, frames, plan.fps, dir, probe);
    checkFrames(asset(dir, data.content.path, '.mp4'), data.content.startFrame, frames, plan.fps, ffmpeg);
    return Object.assign(target, data);
  });
  const fingerprint = createHash('sha256').update(raw).update(hash(local('timed-clips.mjs')))
    .update(hash(local('content.mjs'))).update(hash(local('rights.mjs'))).digest('hex');
  const record = {name, fingerprint, credits: credits(targets)};
  if (previous && !isDeepStrictEqual(previous.clips, record)) throw Error('Klip listesi değişti. Yeni iş klasörü kullanın.');
  return record;
}
