import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {binaries} from '../runtime.mjs';
import {hash} from './content.mjs';
import {local} from './media.mjs';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

if (process.argv.length !== 3) throw Error('Kullanım · node timed-acceptance.mjs <remotion-local>');
const root = resolve(process.argv[2]);
const {ffmpeg, ffprobe} = binaries();
mkdirSync(local('out'), {recursive: true});
const dir = mkdtempSync(join(local('out'), 'kontrol-'));
const file = name => join(dir, name);
const video = join(dir, 'video');
const wav = file('ton.wav');
const options = {windowsHide: true, encoding: 'utf8'};
const execute = (exe, ...args) => execFileSync(exe, args, options);
const snapshot = () => Object.fromEntries(readdirSync(video).map(name => {
  const path = join(video, name);
  return [name, [hash(path), statSync(path, {bigint: true}).mtimeNs]];
}));
console.log('Test klasörü · ' + dir);
execute(ffmpeg, '-v', 'error', '-nostdin', '-n', '-f', 'lavfi', '-i',
  'sine=frequency=420:sample_rate=48000:duration=5.08,volume=0.15', wav);
const inputs = [wav, local('tr.srt'), local('channel.json')];
const original = inputs.map(hash);

function run(args, expected, status = 0) {
  const result = spawnSync(process.execPath, [local('timed.mjs'), root, video, '--srt', inputs[1],
    '--lang', 'tr', '--wav', wav, '--profile', inputs[2], ...args], options);
  const log = result.stdout + result.stderr;
  assert.equal(result.status, status, log);
  assert.deepEqual([...log.matchAll(/Render · (\w+) ·/g)].map(m => m[1]), expected, log);
  return log;
}

function packets(name, stream, folder = video) {
  return JSON.parse(execute(ffprobe, '-v', 'error', '-select_streams', stream,
    '-show_packets', '-show_data_hash', 'sha256', '-show_entries',
    'packet=pts_time,duration_time,data_hash,size', '-of', 'json', join(folder, name))).packets;
}

function verify(base, rendered) {
  const manifest = JSON.parse(readFileSync(join(video, base + '.json'), 'utf8'));
  assert.equal(manifest.outputHash, hash(join(video, base + '.mp4')));
  assert.equal(manifest.wavUs, 5080000);
  assert.equal(manifest.frames, 122);
  assert.deepEqual(manifest.rendered, rendered);
  assert.deepEqual(manifest.scenes.map(s => [s.first, s.last]), [[0, 44], [45, 71], [72, 121]]);
  const mp4 = base + '.mp4';
  const audio = packets(mp4, 'a:0');
  assert.deepEqual(audio, packets('tracks.mp4', 'a:0'));
  assert.ok(audio.some(p => +p.pts_time === 0));
  // AAC son pakette dolgu taşır. Oynatma süresini akışın örnek sayısından doğrula.
  const [track] = JSON.parse(execute(ffprobe, '-v', 'error', '-select_streams', 'a:0',
    '-show_entries', 'stream=start_time,duration_ts,time_base', '-of', 'json', join(video, mp4))).streams;
  assert.deepEqual([+track.start_time, track.duration_ts, track.time_base], [0, 243840, '1/48000']);
  const subs = packets(mp4, 's:0');
  assert.deepEqual(subs, packets('tracks.mp4', 's:0'));
  assert.deepEqual(subs.filter(p => +p.size > 2).map(p => [+p.pts_time, +p.duration_time]),
    [[0.125, 0.625], [0.75, 0.85], [1.87, 1.13], [3, 0.65], [3.65, 1.07]]);
  const lines = execute(ffmpeg, '-v', 'error', '-nostdin', '-i', join(video, mp4),
    '-map', '0:v:0', '-fps_mode', 'passthrough', '-f', 'framehash', '-');
  assert.match(lines, /#tb 0: 1\/24\s/);
  const rows = lines.split(/\r?\n/).filter(row => row.startsWith('0,'));
  assert.equal(rows.length, 122);
  return rows.map((line, i) => {
    const fields = line.split(',');
    assert.equal(Number(fields[2]), i);
    return fields.at(-1);
  });
}

const all = ['t125', 't1870', 't3000'];
run([], all);
const before = verify('v1', all);
const v1 = snapshot();
assert.match(run([], []), /Değişiklik yok/);
assert.match(run(['--scene', 't1870', '--zoom', '1.25'], [], 1), /aralık dışında/);
assert.match(run(['--lang', 'de'], [], 1), /kaynağı/);
assert.match(run(['--content', 'demo.json'], [], 1), /content/);
const legacy = spawnSync(process.execPath, [local('pilot.mjs'), root, video], options);
assert.equal(legacy.status, 1);
assert.match(legacy.stderr, /kaynağı/);
assert.deepEqual(snapshot(), v1);
const edit = ['--scene', 't1870', '--zoom', '1.04'];
run(edit, ['t1870']);
const after = verify('v2', ['t1870']);
const v2 = snapshot();
for (const [name, stamp] of Object.entries(v1)) assert.deepEqual(v2[name], stamp);
assert.match(run(edit, []), /Değişiklik yok/);
assert.deepEqual(snapshot(), v2);
for (let i = 0; i < 122; i++) assert.equal(before[i] !== after[i], i >= 45 && i <= 71, 'Kare ' + i);
assert.deepEqual(inputs.map(hash), original);
console.log('✓ 122 kare · yalnız 45–71 değişti · kaynaklar, ses ve altyazı korundu · tekrarda yazma yok');
const sheet = file('kontrol.png');
const log = execute(process.execPath, local('sheet.mjs'), join(video, 'v1.json'), sheet);
assert.match(log, /0, 11, 22, 44, 45, 58, 71, 72, 84, 96, 108, 121/);
const png = readFileSync(sheet);
assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1300, 646]);
console.log('✓ 12 kare · ' + sheet);

const portrait = file('portrait.json');
writeFileSync(portrait, JSON.stringify({...JSON.parse(readFileSync(inputs[2], 'utf8')), aspectRatio: '9:16'}), {flag: 'wx'});
const de = file('de');
const args = [local('timed.mjs'), root, de, '--srt', local('de.srt'), '--lang', 'de', '--profile', portrait];
execute(process.execPath, ...args);
const german = JSON.parse(readFileSync(join(de, 'v1.json'), 'utf8'));
assert.deepEqual([german.language, german.frames, german.width, german.height, german.wavUs], ['de', 99, 360, 640, 0]);
assert.deepEqual(german.scenes.map(s => [s.id, s.first, s.last]), [['t0', 0, 53], ['t2250', 54, 83], ['t3500', 84, 98]]);
assert.equal(german.outputHash, hash(join(de, 'v1.mp4')));
assert.deepEqual(packets('v1.mp4', 'a:0', de), []);
const subtitles = packets('v1.mp4', 's:0', de);
assert.deepEqual(subtitles, packets('tracks.mp4', 's:0', de));
assert.deepEqual(subtitles.filter(p => +p.size > 2).map(p => [+p.pts_time, +p.duration_time]),
  [[0, 0.5], [0.5, 0.9], [1.4, 0.7], [2.25, 1.25], [3.5, 0.6]]);
assert.match(execute(process.execPath, ...args), /Değişiklik yok/);
execute(process.execPath, local('sheet.mjs'), join(de, 'v1.json'), file('kontrol-de.png'));
console.log('✓ DE · 99 kare · 360×640 · ses yok · beş altyazı ve son zaman korundu · 12 karelik kontrol görseli');
