import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, readdirSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

if (process.argv.length !== 3) throw Error('Kullanım: node acceptance.mjs <remotion-local>');
const root = resolve(process.argv[2]);
const dir = mkdtempSync(join(tmpdir(), 'vsc-sahne-'));
const pilot = fileURLToPath(new URL('./pilot.mjs', import.meta.url));
const file = name => join(dir, name);
const hash = name => createHash('sha256').update(readFileSync(file(name))).digest('hex');
const snapshot = () => Object.fromEntries(readdirSync(dir).map(name =>
  [name, [hash(name), statSync(file(name), {bigint: true}).mtimeNs]]));
const options = {encoding: 'utf8', windowsHide: true};
console.log('Test klasörü · ' + dir);

function run(args, expected, status = 0) {
  const result = spawnSync(process.execPath, [pilot, root, dir, ...args], options);
  if (result.error) throw result.error;
  const log = result.stdout + result.stderr;
  assert.equal(result.status, status, log);
  const calls = [...log.matchAll(/Render · (\d+) · (\d+)-(\d+)/g)].map(m => m.slice(1).map(Number));
  assert.deepEqual(calls, expected.map(id => [id, (id - 1) * 48, id * 48 - 1]), log);
  return log;
}

function packets(name, stream) {
  const json = execFileSync('ffprobe.exe', ['-v', 'error', '-select_streams', stream,
    '-show_packets', '-show_data_hash', 'sha256', '-show_entries',
    'packet=pts_time,dts_time,duration_time,data_hash', '-of', 'json', file(name)], options);
  return JSON.parse(json).packets;
}

function frames(name, count) {
  const data = execFileSync('ffmpeg.exe', ['-v', 'error', '-nostdin', '-i', file(name),
    '-map', '0:v:0', '-fps_mode', 'passthrough', '-f', 'framehash', '-'], options);
  assert.match(data, /#tb 0: 1\/24\s/);
  const rows = data.split(/\r?\n/).filter(line => line.startsWith('0,'));
  assert.equal(rows.length, count, name);
  return rows.map((line, i) => {
    const [, , pts, duration, , digest] = line.split(',').map(value => value.trim());
    assert.equal(Number(pts), i, name);
    assert.equal(Number(duration), 1);
    assert.match(digest, /^[a-f0-9]{64}$/);
    return digest;
  });
}

function verify(version, ids) {
  const output = `v${version}.mp4`;
  const manifest = JSON.parse(readFileSync(file(`v${version}.json`), 'utf8'));
  assert.deepEqual(manifest.rendered, ids);
  assert.equal(hash(output), manifest.outputHash);
  const decoded = frames(output, 144);
  for (const [index, scene] of manifest.scenes.entries()) {
    const chunk = `s${scene.id}-v${scene.version}.mp4`;
    assert.deepEqual([scene.id, scene.first, scene.last], [index + 1, index * 48, index * 48 + 47]);
    assert.equal(hash(chunk), scene.sha256);
    assert.deepEqual(decoded.slice(scene.first, scene.last + 1), frames(chunk, 48));
  }
  for (const stream of ['a:0', 's:0']) {
    const original = packets('tracks.mp4', stream);
    assert.ok(original.length && original.every(p => p.data_hash && p.pts_time && p.duration_time));
    assert.deepEqual(packets(output, stream), original);
    if (stream === 's:0') {
      assert.deepEqual(original.map(p => [+p.pts_time, +p.duration_time]), [[0, 1.75], [1.75, 2.5], [4.25, 1.75]]);
    } else {
      assert.ok(original.some(p => +p.pts_time === 0) && +original.at(-1).pts_time > 5.97);
    }
  }
  return decoded;
}

run([], [1, 2, 3]);
let before = verify(1, [1, 2, 3]);
console.log('✓ Başlangıç · 3 × 48 kare, 24 fps, 6 sn, ses ve altyazı paketleri');
for (const [version, id] of [[2, 2], [3, 1], [4, 3]]) {
  const old = snapshot();
  const edit = ['--scene', String(id), '--zoom', '1.08'];
  run(edit, [id]);
  const after = verify(version, [id]);
  const current = snapshot();
  for (const name of Object.keys(old)) assert.deepEqual(current[name], old[name], name);
  assert.deepEqual(Object.keys(current).filter(n => !(n in old)).sort(),
    [`s${id}-v${version}.mp4`, `v${version}.ffconcat`, `v${version}.json`, `v${version}.mp4`]);
  for (let i = 0; i < 144; i++) {
    assert.equal(before[i] !== after[i], Math.floor(i / 48) + 1 === id, 'Kare ' + i);
  }
  console.log(`✓ v${version} · yalnız sahne ${id} değişti · 48 farklı, 96 aynı kare · eski dosyalar ve akışlar korundu`);
  before = after;
  if (id === 2) {
    for (const args of [[], edit]) assert.match(run(args, []), /Değişiklik yok/);
    assert.match(run([...edit, '--frames', '49'], [], 1), /Süre değişikliği reddedildi/);
    assert.deepEqual(snapshot(), current);
    console.log('✓ İsteksiz tekrar, aynı yakınlaşma ve 49 kare isteği · yeni dosya veya render yok');
  }
}
