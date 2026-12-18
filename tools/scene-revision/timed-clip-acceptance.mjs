import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {binaries} from '../runtime.mjs';
import {hash} from './content.mjs';
import {local} from './media.mjs';

const root = resolve(process.argv[2]);
const {ffmpeg, ffprobe} = binaries();
mkdirSync(local('out'), {recursive: true});
const dir = mkdtempSync(join(local('out'), 'timed-clip-'));
const video = join(dir, 'video');
const wav = join(dir, 'tone.wav');
const srt = join(dir, 'test.srt');
const assets = join(video, 'assets');
const file = join(assets, 'test.mp4');
const descriptor = join(assets, 'klip.json');
const flag = ['--clip', 'klip.json'];

function run(command, args, fails = false) {
  const result = spawnSync(command, args, {windowsHide: true, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024});
  if (result.error) throw result.error;
  const log = result.stdout + result.stderr;
  if (fails) {
    assert.ok(result.status > 0, log);
    assert.doesNotMatch(log, /Render ·/);
  } else assert.equal(result.status, 0, log.slice(-1600));
  return result.stdout;
}

function timed(args, fails) {
  return run(process.execPath, [local('timed.mjs'), root, video, '--srt', srt, '--lang', 'tr', '--wav', wav,
    '--profile', local('channel.json'), ...args], fails);
}

function snapshot() {
  return readdirSync(video, {withFileTypes: true}).filter(entry => entry.isFile()).map(entry => {
    const path = join(video, entry.name);
    return [entry.name, hash(path), statSync(path, {bigint: true}).mtimeNs];
  });
}

function packets(name, stream) {
  return JSON.parse(run(ffprobe, ['-v', 'error', '-select_streams', stream, '-show_packets', '-show_data_hash',
    'sha256', '-show_entries', 'packet=pts_time,dts_time,duration_time,data_hash,size', '-of', 'json',
    join(video, name)])).packets;
}

function frames(name) {
  const text = run(ffmpeg, ['-v', 'error', '-nostdin', '-i', join(video, name), '-map', '0:v:0',
    '-fps_mode', 'passthrough', '-f', 'framehash', '-']);
  assert.match(text, /#tb 0: 1\/24/);
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('0,'));
  assert.equal(rows.length, 288);
  return rows.map((row, index) => {
    const fields = row.split(',');
    assert.equal(Number(fields[2]), index);
    return fields.at(-1).trim();
  });
}

console.log(dir);
run(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=12', wav]);
const lines = ['İlk ölçüm', 'İkinci ölçüm', 'Bir örnek', 'Renkler', 'Hareket', 'Son bölüm', 'Karşılaştırma', 'Bitiş'];
const times = [0, 2, 4, 5, 6, 7, 9, 11, 12];
const stamp = seconds => `00:00:${String(seconds).padStart(2, '0')},000`;
writeFileSync(srt, lines.map((text, index) => `${index + 1}\n${stamp(times[index])} --> ${stamp(times[index + 1])}\n${text}${[2, 4, 7].includes(index) ? '.' : ''}\n`).join('\n'));
timed([]);
mkdirSync(assets, {recursive: true});
run(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x320:rate=24:duration=3',
  '-f', 'lavfi', '-i', 'sine=frequency=990:duration=3', '-c:v', 'libx264', '-c:a', 'aac', file]);
const source = {
  provider: 'commons', assetId: 'commons:1', sourcePage: 'https://commons.wikimedia.org/wiki/File:Zivora_synthetic_test_only.mp4',
  creator: 'Video Skill Creator', attribution: 'Sentetik test; gerçek bir Commons kaydı değildir.',
  license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', status: 'candidate',
  verified: true, changes: 'Ses kapatıldı ve ilk iki saniye kullanıldı.', sha256: hash(file),
};
const clip = {type: 'clip', path: 'test.mp4', source};
const bind = value => writeFileSync(descriptor, JSON.stringify(value));
const before = snapshot();
for (const invalid of [{unknown: clip}, {t5000: clip, t0: clip}, {t5000: {...clip, source: undefined}},
  {t5000: {...clip, path: '../test.mp4'}}, {t5000: {...clip, startFrame: 25}},
  {t5000: {...clip, source: {...source, verified: false}}}]) {
  bind(invalid);
  timed(flag, true);
}
bind({t5000: clip});
timed([...flag, ...flag], true);
timed(['--clip', '../klip.json'], true);
assert.deepEqual(snapshot(), before);
const log = timed(flag);
assert.deepEqual([...log.matchAll(/Render · (\w+) ·/g)].map(match => match[1]), ['t5000']);
const manifest = join(video, 'v2.json');
const binding = JSON.parse(readFileSync(manifest, 'utf8')).clip;
assert.equal(binding.credits.length, 1);
assert.equal(binding.credits[0].sceneId, 't5000');
assert.equal(binding.credits[0].fit, 'contain');
assert.equal(binding.credits[0].frames, 48);
assert.match(binding.fingerprint, /^[0-9a-f]{64}$/);
const original = frames('v1.mp4');
const revised = frames('v2.mp4');
const changes = revised.flatMap((digest, index) => digest === original[index] ? [] : [index]);
assert.deepEqual(changes, Array.from({length: 48}, (_, index) => 120 + index));
for (const stream of ['a:0', 's:0']) {
  const baseline = packets('tracks.mp4', stream);
  assert.ok(baseline.length && baseline.every(packet => packet.data_hash));
  for (const name of ['v1.mp4', 'v2.mp4']) assert.deepEqual(packets(name, stream), baseline);
  console.log(stream, baseline.length, 'paket eşit');
}
const info = JSON.parse(run(ffprobe, ['-v', 'error', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', join(video, 'v2.mp4')]));
assert.deepEqual(info.streams.map(stream => stream.codec_type).sort(), ['audio', 'subtitle', 'video']);
assert.equal(Number(info.format.duration), 12);
const after = snapshot();
for (const args of [[], flag]) assert.match(timed(args), /Değişiklik yok/);
copyFileSync(file, join(assets, 'copy.mp4'));
bind({t5000: {...clip, path: 'copy.mp4'}});
timed([], true);
bind({t5000: clip});
writeFileSync(file, 'changed');
timed([], true);
copyFileSync(join(assets, 'copy.mp4'), file);
assert.deepEqual(snapshot(), after);
run(process.execPath, [local('sheet.mjs'), manifest, join(dir, 'kontrol.png')]);
console.log('12 s / 288 kare; yalnız 120–167 değişti. Geçersiz girdiler ve tekrarlı çağrılar çıktılara dokunmadı.');
