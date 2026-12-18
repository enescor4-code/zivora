import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {parseArgs} from 'node:util';
import {asset, extract, hash, validate} from './content.mjs';
import {local, media} from './media.mjs';
import {captions} from './captions.mjs';
import {credits} from './rights.mjs';
import plan from './scenes.json' with {type: 'json'};

const read = file => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const chunk = ({id, version}) => `s${id}-v${version}.mp4`;

function run() {
  const {positionals, values: edit} = parseArgs({allowPositionals: true, options: {
    scene: {type: 'string'}, zoom: {type: 'string'}, frames: {type: 'string'}, content: {type: 'string'},
  }});
  if (positionals.length !== 2 || positionals.some(p => /^[/\\]{2}/.test(p))) {
    throw Error('Yerel kullanım: node pilot.mjs <remotion-local> <iş> [--content plan.json | --scene 2 --zoom 1.08]');
  }
  const [root, dir] = positionals.map(p => resolve(p));
  const {ffmpeg, probe, render} = media(root);
  const file = name => join(dir, name);
  const save = (name, data) => writeFileSync(file(name), data, {flag: 'wx'});
  const names = existsSync(dir) ? readdirSync(dir) : [];
  const version = 1 + Math.max(0, ...names.map(n => Number(/^v([1-9]\d*)\.json$/.exec(n)?.[1] ?? 0)));
  const previous = version > 1 ? read(file(`v${version - 1}.json`)) : null;
  const source = ['daylight.jsx', 'graphics.jsx', 'scenes.json', 'captions.mjs', 'content.mjs', 'media.mjs', 'pilot.mjs', 'rights.mjs']
    .map(name => hash(local(name))).join(':');
  if (previous) {
    if (previous.source !== source || previous.tracks !== hash(file('tracks.mp4'))) {
      throw Error('Pilot kaynağı veya ortak akışlar değişti. Yeni klasör kullanın.');
    }
  } else if (names.some(n => n !== 'assets')) {
    throw Error('Yeni iş klasöründe yalnız assets bulunabilir.');
  }

  let updates = {};
  if (edit.content !== undefined) {
    updates = read(asset(dir, edit.content, '.json'));
    if (Object.keys(edit).length !== 1 || !updates || typeof updates !== 'object' || Array.isArray(updates)
        || !Object.keys(updates).length || Object.keys(updates).some(k => !plan.scenes.some(s => String(s.id) === k))) {
      throw Error('İçerik dosyası yalnız sahne numaralarını içermeli. --content tek başına kullanılır.');
    }
  } else if (Object.keys(edit).length) {
    const target = plan.scenes.find(s => String(s.id) === edit.scene);
    if (!target) throw Error('Sahne 1, 2 veya 3 olmalı.');
    if (edit.frames !== undefined && Number(edit.frames) !== target.last - target.first + 1) {
      throw Error('Süre değişikliği reddedildi. Sahne sınırları sabit.');
    }
    const zoom = Number(edit.zoom);
    if (!(zoom >= 1 && zoom <= 2)) throw Error('Yakınlaşma 1 ile 2 arasında olmalı.');
    updates[target.id] = null; // Manzaraya geri dön.
  }

  const scenes = plan.scenes.map(s => {
    const old = previous?.scenes[s.id - 1];
    if (previous && (!old || old.id !== s.id || old.first !== s.first || old.last !== s.last ||
        !Number.isSafeInteger(old.version) || old.version < 1 || old.version >= version ||
        hash(file(chunk(old))) !== old.sha256)) throw Error('Sabit zaman çizelgesi veya sahne önbelleği değişti.');
    const content = Object.hasOwn(updates, s.id) ? updates[s.id] : old?.content;
    const zoom = String(s.id) === edit.scene ? Number(edit.zoom) : old?.zoom ?? s.zoom;
    const next = {...s, zoom, version};
    if (content != null) Object.assign(next, validate(content, s.last - s.first + 1, plan.fps, dir, probe));
    if (old && old.zoom === zoom && old.assetHash === next.assetHash &&
        JSON.stringify(old.content) === JSON.stringify(next.content)) return old;
    return next;
  });
  // Aynı klibi başka sahneye taşıyan veya yeniden kadrajlayan planda kaynağı koru.
  const known = [...(previous?.scenes ?? []), ...scenes].filter(s => s.content?.source);
  for (const scene of scenes) {
    if (scene.content?.type !== 'clip' || scene.content.source) continue;
    const match = known.find(s => s.assetHash === scene.assetHash);
    if (match) {
      scene.content = {...scene.content, source: match.content.source};
      scene.version = version;
    } else if (known.some(s => s.content.path.toLowerCase() === scene.content.path.toLowerCase())) {
      throw Error('Kaynak dosyası değişti. Klibi yeniden doğrulayın.');
    }
  }
  const finalCredits = credits(scenes);
  const pending = scenes.filter(s => s.version === version);
  if (!pending.length) {
    if (hash(file(`v${version - 1}.mp4`)) !== previous.outputHash) throw Error('Önceki çıktı değişti.');
    console.log(`Değişiklik yok. Render ve birleştirme yapılmadı. v${version - 1}.mp4`);
    return;
  }
  mkdirSync(dir, {recursive: true});
  if (!previous) {
    save('captions.mp4', captions());
    ffmpeg(dir, '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=6,volume=0.25',
      '-i', 'captions.mp4', '-map', '0:a', '-map', '1:s', '-c:a', 'aac', '-c:s', 'copy', 'tracks.mp4');
  }
  for (const scene of pending) {
    const {id, first, last, zoom, content} = scene;
    const temp = mkdtempSync(join(tmpdir(), 'vsc-frames-'));
    try {
      const clip = content?.type === 'clip';
      if (clip) extract(scene, plan, dir, temp, ffmpeg);
      console.log(`Render · ${id} · ${first}-${last}`);
      const props = {zoom, content: clip ? {type: 'clip', fit: content.fit} : content};
      render('daylight.jsx', 'Daylight', file(chunk(scene)), '--frames=' + first + '-' + last,
        '--public-dir=' + temp, '--props=' + JSON.stringify(props));
      scene.sha256 = hash(file(chunk(scene)));
    } finally {
      rmSync(temp, {recursive: true, force: true});
    }
  }
  const base = 'v' + version;
  save(base + '.ffconcat', scenes.map(s => 'file ' + chunk(s) + '\n').join(''));
  ffmpeg(dir, '-f', 'concat', '-safe', '1', '-i', base + '.ffconcat', '-i', 'tracks.mp4',
    '-map', '0:v', '-map', '1:a', '-map', '1:s', '-c', 'copy', base + '.mp4');
  const output = file(base + '.mp4');
  execFileSync(process.execPath, [local('../remotion-export/check.mjs'), output, '--ffprobe', probe,
    '--width', String(plan.width), '--height', String(plan.height), '--fps', String(plan.fps),
    '--frames', String(scenes.at(-1).last + 1), '--require-audio'], {windowsHide: true, stdio: 'inherit'});
  save(base + '.json', JSON.stringify({source, tracks: hash(file('tracks.mp4')), scenes, credits: finalCredits,
    rendered: pending.map(s => s.id), outputHash: hash(output)}, null, 2) + '\n');
  console.log('Akışlar kopyalandı · ' + output);
}

try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
