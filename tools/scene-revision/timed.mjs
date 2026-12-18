import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {binaries} from '../runtime.mjs';
import {hash} from './content.mjs';
import {local, media} from './media.mjs';
import {loadPlan, planOptions, localFile} from './planner.mjs';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const chunk = ({id, version}) => `s${id}-v${version}.mp4`;

function timedTracks(ffmpeg, options) {
  const audio = options.wav ? ['-protocol_whitelist', 'file', '-f', 'wav', '-i', resolve(options.wav)] : [];
  ffmpeg(...audio, '-protocol_whitelist', 'file', '-f', 'srt', '-i', resolve(options.srt),
    ...(options.wav ? ['-map', '0:a:0', '-c:a', 'aac', '-map', '1:s:0'] : ['-map', '0:s:0']),
    '-c:s', 'mov_text', 'tracks.mp4');
}

function run() {
  const {positionals, values: options} = parseArgs({allowPositionals: true, options: {
    ...planOptions, scene: {type: 'string'}, zoom: {type: 'string'}, frames: {type: 'string'},
  }});
  if (positionals.length !== 2 || positionals.some(p => /^[/\\]{2}/.test(p))) {
    throw Error('Yerel kullanım · node timed.mjs <remotion> <çıktı> --srt dosya.srt --lang tr [--wav ses.wav] [--profile kanal.json] [--scene t1870 --zoom 1.04]');
  }
  const {scene: sceneId, zoom: requestedZoom, frames: requestedFrames} = options;
  const editing = [sceneId, requestedZoom, requestedFrames].some(v => v !== undefined);
  const plan = loadPlan(options);
  for (const warning of plan.warnings) console.warn(warning);
  const [root, dir] = positionals.map(p => resolve(p));
  const file = name => join(dir, name);
  const save = (name, data) => writeFileSync(file(name), data, {flag: 'wx'});
  const {render} = media(root);
  const {ffmpeg: encoder, ffprobe} = binaries();
  const ffmpeg = (...args) => execFileSync(encoder, ['-v', 'error', '-xerror', '-nostdin', '-n', ...args],
    {cwd: dir, windowsHide: true});
  const names = existsSync(dir) ? readdirSync(dir) : [];
  const version = 1 + Math.max(0, ...names.map(n => Number(/^v([1-9]\d*)\.json$/.exec(n)?.[1] ?? 0)));
  const previous = version > 1 ? read(file(`v${version - 1}.json`)) : null;
  const source = createHash('sha256').update(JSON.stringify(plan))
    .update(hash(local('planned.jsx'))).update(hash(local('timed.mjs')))
    .update(hash(localFile(options.srt, '.srt'))).update(options.wav ? hash(localFile(options.wav, '.wav')) : '')
    .digest('hex');
  const scenes = plan.scenes.map(s => ({...s, version}));
  let pending = scenes;

  if (previous) {
    if (previous.source !== source || previous.tracks !== hash(file('tracks.mp4'))) {
      throw Error('Pilot kaynağı veya ortak akışlar değişti. Yeni klasör kullanın.');
    }
    if (previous.scenes.length !== scenes.length) throw Error('Sahne sayısı değişti.');
    for (const [index, scene] of scenes.entries()) {
      const old = previous.scenes[index];
      const {min, max} = plan.profile.zoom;
      if (!Number.isFinite(old.zoom) || old.zoom < min || old.zoom > max || old.id !== scene.id || old.first !== scene.first || old.last !== scene.last ||
          !Number.isSafeInteger(old.version) || old.version < 1 || old.version >= version ||
          hash(file(chunk(old))) !== old.sha256) {
        throw Error('Sabit zaman çizelgesi veya sahne önbelleği değişti.');
      }
      Object.assign(scene, {zoom: old.zoom, version: old.version, sha256: old.sha256});
    }
    pending = [];
    if (editing) {
      const target = scenes.find(s => String(s.id) === sceneId);
      if (!target) throw Error('Sahne kimliği planda yok.');
      if (requestedFrames !== undefined && Number(requestedFrames) !== target.last - target.first + 1) {
        throw Error('Süre değişikliği reddedildi. Sahne sınırları sabit.');
      }
      const zoom = Number(requestedZoom);
      const {min, max} = plan.profile.zoom;
      if (!(zoom >= min && zoom <= max)) throw Error('Yakınlaşma aralık dışında · ' + min + '–' + max);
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
  } else if (names.length || editing) {
    throw Error('Önce boş bir klasörde düzenleme seçeneği vermeden başlangıç çıktısını üretin.');
  }

  mkdirSync(dir, {recursive: true});
  if (!previous) timedTracks(ffmpeg, options);
  const {profile, frames, width, height, fps} = plan;
  for (const scene of pending) {
    const {id, first, last} = scene;
    const name = chunk(scene) + '.props.json';
    save(name, JSON.stringify({scene, profile, frames, width, height, fps,
      index: scenes.indexOf(scene), cues: plan.cues.slice(scene.begin, scene.end + 1)}));
    console.log(`Render · ${id} · ${first}-${last}`);
    render('planned.jsx', 'Orbit', file(chunk(scene)), '--frames=' + first + '-' + last,
      '--props=' + file(name));
    scene.sha256 = hash(file(chunk(scene)));
  }

  const base = 'v' + version;
  save(base + '.ffconcat', scenes.map(s => 'file ' + chunk(s) + '\n' +
    'duration ' + ((s.last + 1 - s.first) / plan.fps).toFixed(9) + '\n').join(''));
  ffmpeg('-f', 'concat', '-safe', '1', '-i', base + '.ffconcat', '-i', 'tracks.mp4',
    '-map', '0:v', '-map', '1:a?', '-map', '1:s', '-c', 'copy', base + '.mp4');
  const output = file(base + '.mp4');
  execFileSync(process.execPath, [local('../remotion-export/check.mjs'), output, '--ffprobe', ffprobe,
    '--width', String(plan.width), '--height', String(plan.height), '--fps', String(plan.fps),
    '--frames', String(scenes.at(-1).last + 1), ...(options.wav ? ['--require-audio'] : [])], {windowsHide: true, stdio: 'inherit'});
  save(base + '.json', JSON.stringify({...plan, source, tracks: hash(file('tracks.mp4')), scenes,
    rendered: pending.map(s => s.id), outputHash: hash(output)}, null, 2) + '\n');
  console.log('Akışlar kopyalandı · ' + output);
}

try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
