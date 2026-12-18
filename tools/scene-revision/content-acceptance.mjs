import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {hash} from './content.mjs';
import {local, media} from './media.mjs';
import {checks} from './verify.mjs';

if (process.argv.length !== 3) throw Error('Kullanım: node content-acceptance.mjs <remotion-local>');
const root = resolve(process.argv[2]);
const options = {windowsHide: true, encoding: 'utf8'};
const log = execFileSync(process.execPath, [local('demo.mjs'), root], options);
console.log(log);
const dir = /İş klasörü · (.+)/.exec(log)[1].trim();
const file = name => join(dir, name);
const read = name => JSON.parse(readFileSync(file(name), 'utf8'));
const {frames, packets, probe} = checks(root, dir);
const scenes = read('assets/demo.json');
const snapshot = () => Object.fromEntries(readdirSync(dir).filter(n => statSync(file(n)).isFile()).map(n =>
  [n, [hash(file(n)), statSync(file(n), {bigint: true}).mtimeNs]]));
const tracks = ['a:0', 's:0'].map(s => packets('tracks.mp4', s));
assert.equal(tracks[0].length, 283);
assert.deepEqual(tracks[1].map(p => [+p.pts_time, +p.duration_time]), [[0,1.75], [1.75,2.5], [4.25,1.75]]);
assert.ok(tracks.flat().every(p => p.data_hash && p.pts_time && p.duration_time));
assert.ok(packets('assets/dağ yolu.mp4', 'a:0').length);

function run(patch, expected, error) {
  const old = snapshot();
  const args = [local('pilot.mjs'), root, dir];
  if (patch) {
    writeFileSync(file('assets/edit.json'), JSON.stringify(patch));
    args.push('--content', 'edit.json');
  }
  const result = spawnSync(process.execPath, args, options);
  const output = result.stdout + result.stderr;
  assert.equal(result.status, error ? 1 : 0, output);
  if (error) assert.match(output, error);
  const ids = [...output.matchAll(/Render · (\d+)/g)].map(m => +m[1]);
  assert.deepEqual(ids, expected, output);
  const current = snapshot();
  for (const name of Object.keys(old)) assert.deepEqual(current[name], old[name], name);
  if (!expected.length) assert.deepEqual(current, old);
}

function verify(version, ids, before) {
  const name = 'v' + version + '.mp4';
  const manifest = read('v' + version + '.json');
  assert.deepEqual(manifest.rendered, ids);
  assert.equal(hash(file(name)), manifest.outputHash);
  const decoded = frames(name, 144);
  for (const s of manifest.scenes) {
    const chunk = `s${s.id}-v${s.version}.mp4`;
    assert.equal(hash(file(chunk)), s.sha256);
    assert.deepEqual(decoded.slice(s.first, s.last + 1), frames(chunk, 48));
    assert.deepEqual(packets(chunk, 'a:0'), []);
    if (before) {
      const changed = decoded.slice(s.first, s.last + 1).filter((v,i) => v !== before[s.first+i]).length;
      assert.equal(changed > 0, ids.includes(s.id), 'Sahne ' + s.id);
    }
  }
  assert.deepEqual(probe(name, 'a', 'stream=codec_name').streams.map(s => s.codec_name), ['aac']);
  assert.deepEqual(['a:0', 's:0'].map(s => packets(name, s)), tracks);
  console.log(`✓ v${version} · üretilen sahneler ${ids.join(', ')} · 144 kare · 283 ses ve 3 altyazı paketi aynı`);
  return decoded;
}

// Sentetik klibin ilk ve son görünür karesini doğrudan kaynakla karşılaştır.
function pixels(name, index, filter) {
  const ffmpeg = join(root, 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffmpeg.exe');
  return execFileSync(ffmpeg, ['-v', 'error', '-nostdin', '-ss', String(index / 24), '-i', file(name),
    '-frames:v', '1', '-vf', filter, '-pix_fmt', 'rgb24', '-c:v', 'rawvideo', '-f', 'image2pipe', '-'],
    {windowsHide: true});
}
function compareFit(name, fit) {
  for (const i of [0,47]) {
    const cover = fit === 'cover';
    const src = pixels('assets/dağ yolu.mp4', 12+i, cover ? 'scale=640:480,crop=640:360' : 'scale=480:360');
    const actual = pixels(name, 48+i, cover ? 'scale=640:360' : 'crop=480:360');
    assert.equal(actual.length, src.length);
    const error = actual.reduce((sum, v, j) => sum + Math.abs(v-src[j]), 0) / src.length;
    assert.ok(error < 6, fit + ' · ortalama renk farkı ' + error);
    if (!cover) assert.ok(pixels(name, 48+i, 'crop=60:360:0:0').every(v => v < 10));
  }
}

const first = verify(1, [1,2,3]);
compareFit('v1.mp4', 'cover');
run(scenes, []);
const clip = scenes[2];
mkdirSync(file('outside'));
symlinkSync(file('outside'), file('assets/link'), 'junction');
writeFileSync(file('assets/broken.mp4'), 'bozuk');
const invalid = [
  ...['../v1.mp4', '..\\v1.mp4', 'C:\\x.mp4', '\\\\host\\x.mp4', 'https://host/x.mp4',
    'x.mp4:stream.mp4', 'CON.mp4', 'x.m3u8'].map(path => [{...clip, path}, /Geçersiz assets/]),
  [{...clip, path: 'link/x.mp4'}, /bağlantı/], [{...clip, path: 'missing.mp4'}, /Eksik dosya/],
  [{...clip, path: 'broken.mp4'}, /ffprobe/], [{...clip, fit: 'stretch'}, /yerleşimi/],
  [{...clip, startFrame: 25}, /çok kısa/], [{...clip, startFrame: -1}, /başlangıcı/],
  [{...clip, startFrame: 1.5}, /başlangıcı/], [{...clip, audio: true}, /içerik alanı/],
  [{...scenes[1], endFrame: 48}, /grafik zamanı/], [{...scenes[3], startFrame: 39}, /grafik zamanı/],
  [{...scenes[1], palette: ['red']}, /palet/], [{...scenes[3], labels: []}, /etiket/],
];
for (const [value, error] of invalid) run({2: value}, [], error);
run({4: clip}, [], /sahne numaraları/);
console.log(`✓ ${invalid.length+1} geçersiz istek ve değişikliksiz tekrar · çıktı değişmedi`);

run({2: {...clip, fit: 'contain'}}, [2]);
const second = verify(2, [2], first);
compareFit('v2.mp4', 'contain');
run({3: {...scenes[3], labels: ['Sabah', 'Öğle', 'Akşam']}}, [3]);
const third = verify(3, [3], second);
run({1: {...scenes[1], title: 'Şafak', palette: ['#401a39', '#ffffff', '#ff9752']}}, [1]);
const fourth = verify(4, [1], third);
run(scenes, [1,2,3]);
assert.deepEqual(verify(5, [1,2,3], fourth), first);
console.log('✓ Her iki yerleşim, 12–59 kaynak kareleri ve yeniden üretimde 144 aynı kare');
// Aynı dosya adına farklı içerik. Yalnız testin oluşturduğu sentetik varlık değişir.
media(root).ffmpeg(file('assets'), '-ss', '0.25', '-i', 'silent.mp4', '-an', '-c:v', 'libx264', 'other.mp4');
writeFileSync(file('assets/dağ yolu.mp4'), readFileSync(file('assets/other.mp4')));
run(null, [2]);
verify(6, [2], first);
run(null, []);
console.log('✓ Aynı yolda değişen klip algılandı. Sonraki tekrar önbelleği kullandı.');
