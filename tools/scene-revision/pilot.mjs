import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, globSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import plan from './scenes.json' with {type: 'json'};

const local = name => fileURLToPath(new URL(name, import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const chunk = ({id, version}) => `s${id}-v${version}.mp4`;

function makeTracks(ffmpeg, save) {
  // Orta altyazı iki kesmeyi de aşar. Konuşma yerine düşük seviyeli sentetik ton.
  save('cues.srt', [
    '1', '00:00:00,000 --> 00:00:01,750', 'İlk ışık', '',
    '2', '00:00:01,750 --> 00:00:04,250', 'Güneş dağların üstünde', '',
    '3', '00:00:04,250 --> 00:00:06,000', 'Gün batıyor', '',
  ].join('\n'));
  ffmpeg('-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=6,volume=0.25',
    '-i', 'cues.srt', '-map', '0:a', '-map', '1:s', '-c:a', 'aac', '-c:s', 'mov_text', 'tracks.mp4');
}

function run() {
  const {positionals, values: edit} = parseArgs({allowPositionals: true, options: {
    scene: {type: 'string'}, zoom: {type: 'string'}, frames: {type: 'string'},
  }});
  if (positionals.length !== 2 || positionals.some(p => /^[/\\]{2}/.test(p))) {
    throw Error('Yerel kullanım: node pilot.mjs <remotion-local> <çıktı> [--scene 2 --zoom 1.08 [--frames 48]]');
  }
  const [root, dir] = positionals.map(p => resolve(p));
  const file = name => join(dir, name);
  const save = (name, data) => writeFileSync(file(name), data, {flag: 'wx'});
  const ffmpeg = (...args) => execFileSync('ffmpeg.exe', ['-v', 'error', '-nostdin', '-n', ...args],
    {cwd: dir, windowsHide: true});
  const names = existsSync(dir) ? readdirSync(dir) : [];
  const version = 1 + Math.max(0, ...names.map(n => Number(/^v([1-9]\d*)\.json$/.exec(n)?.[1] ?? 0)));
  const previous = version > 1 ? read(file(`v${version - 1}.json`)) : null;
  const source = hash(local('daylight.jsx')) + hash(local('scenes.json'));
  const scenes = plan.scenes.map(s => ({...s, version}));
  let pending = scenes;

  if (previous) {
    if (previous.source !== source || previous.tracks !== hash(file('tracks.mp4'))) {
      throw Error('Pilot kaynağı veya ortak akışlar değişti. Yeni klasör kullanın.');
    }
    for (const scene of scenes) {
      const old = previous.scenes[scene.id - 1];
      if (old.id !== scene.id || old.first !== scene.first || old.last !== scene.last ||
          !Number.isSafeInteger(old.version) || old.version < 1 || old.version >= version ||
          hash(file(chunk(old))) !== old.sha256) {
        throw Error('Sabit zaman çizelgesi veya sahne önbelleği değişti.');
      }
      Object.assign(scene, {zoom: old.zoom, version: old.version, sha256: old.sha256});
    }
    pending = [];
    if (Object.keys(edit).length) {
      const target = scenes.find(s => String(s.id) === edit.scene);
      if (!target) throw Error('Sahne 1, 2 veya 3 olmalı.');
      if (edit.frames !== undefined && Number(edit.frames) !== target.last - target.first + 1) {
        throw Error('Süre değişikliği reddedildi. Sahne sınırları sabit.');
      }
      const zoom = Number(edit.zoom);
      if (!(zoom >= 1 && zoom <= 2)) throw Error('Yakınlaşma 1 ile 2 arasında olmalı.');
      if (target.zoom !== zoom) {
        Object.assign(target, {zoom, version});
        pending.push(target);
      }
    }
    if (!pending.length) {
      if (hash(file(`v${version - 1}.mp4`)) !== previous.outputHash) throw Error('Önceki çıktı değişti.');
      console.log(`Değişiklik yok. Render ve birleştirme yapılmadı. v${version - 1}.mp4`);
      return;
    }
  } else if (names.length || Object.keys(edit).length) {
    throw Error('Önce boş bir klasörde düzenleme seçeneği vermeden başlangıç çıktısını üretin.');
  }

  const cli = join(root, 'node_modules', '@remotion', 'cli');
  const [browser] = globSync('node_modules/.remotion/chrome-headless-shell/*/win64/*/chrome-headless-shell.exe', {cwd: root});
  if (!browser || read(join(cli, 'package.json')).version !== '4.0.550') {
    throw Error('Yerel Remotion CLI 4.0.550 ve Chrome Headless Shell gerekli.');
  }
  mkdirSync(dir, {recursive: true});
  if (!previous) makeTracks(ffmpeg, save);
  for (const scene of pending) {
    const {id, first, last, zoom} = scene;
    console.log(`Render · ${id} · ${first}-${last}`);
    execFileSync(process.execPath, [
      join(cli, 'remotion-cli.js'), 'render', local('daylight.jsx'), 'Daylight', file(chunk(scene)),
      '--browser-executable=' + join(root, browser), '--frames=' + first + '-' + last,
      '--props=' + JSON.stringify({zoom}), '--codec=h264', '--muted', '--concurrency=1',
      '--overwrite=false', '--log=error',
    ], {cwd: root, windowsHide: true, stdio: 'inherit'});
    scene.sha256 = hash(file(chunk(scene)));
  }

  const base = 'v' + version;
  save(base + '.ffconcat', scenes.map(s => 'file ' + chunk(s) + '\n').join(''));
  ffmpeg('-f', 'concat', '-safe', '1', '-i', base + '.ffconcat', '-i', 'tracks.mp4',
    '-map', '0:v', '-map', '1:a', '-map', '1:s', '-c', 'copy', base + '.mp4');
  const output = file(base + '.mp4');
  execFileSync(process.execPath, [local('../remotion-export/check.mjs'), output,
    '--width', String(plan.width), '--height', String(plan.height), '--fps', String(plan.fps),
    '--frames', String(scenes.at(-1).last + 1), '--require-audio'], {windowsHide: true, stdio: 'inherit'});
  save(base + '.json', JSON.stringify({source, tracks: hash(file('tracks.mp4')), scenes,
    rendered: pending.map(s => s.id), outputHash: hash(output)}, null, 2) + '\n');
  console.log('Akışlar kopyalandı · ' + output);
}

try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
