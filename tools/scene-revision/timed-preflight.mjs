import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual, parseArgs} from 'node:util';
import {lstatSync, readdirSync, readFileSync} from 'node:fs';
import {delimiter, isAbsolute, join, parse, resolve, sep} from 'node:path';
import {Worker, isMainThread, parentPort} from 'node:worker_threads';
import {binaries, runtime} from '../runtime.mjs';
import {asset, hash, validate} from './content.mjs';
import {local} from './media.mjs';
import {loadPlan, planOptions} from './planner.mjs';
import {credits} from './rights.mjs';
import {bindClips, timedSource} from './timed-clips.mjs';

const usage = 'node timed-preflight.mjs <remotion> <iş> --srt dosya.srt --lang tr [--wav ses.wav] [--profile kanal.json [--approved-inputs onay.json]] [--clip klip.json | --clips liste.json | --scene t1870 --zoom 1.04]';
const report = {ok: false, plan: null, ffmpeg: 'unchecked', browser: 'unchecked',
  clip: 'unchecked', source: 'unchecked', cache: 'unchecked', warnings: [], errors: []};

class Problem extends Error {}
function requireValid(ok, message) {
  if (!ok) throw new Problem(message);
}

function check(field, fallback, action) {
  try {
    return action();
  } catch (error) {
    if (field) report[field] = 'invalid';
    report.errors.push(error instanceof Problem ? error.message : fallback);
  }
}

// Uzak adresleri dosya sistemine sormadan reddet. İş ve girdi bağlantılarını izleme.
function localPath(name, directory = false) {
  const message = 'Doğrudan yerel bir dosya veya klasör yolu verin. URL, ağ yolu ve bağlantı kullanmayın.';
  requireValid(name && !/^[\\/]{2}|^[a-z][a-z\d+.-]*:/i.test(name.replace(/^[a-z]:[\\/]/i, '')), message);
  const path = resolve(name);
  requireValid(!/^[\\/]{2}/.test(path), message);
  let part = parse(path).root;
  for (const item of path.slice(part.length).split(sep)) {
    part = join(part, item);
    const stat = lstatSync(part, {throwIfNoEntry: false});
    if (!stat) break;
    requireValid(stat.isDirectory() || (part === path && !directory && stat.isFile()), message);
  }
  return path;
}

function approvedInputs(options) {
  const files = options['approved-inputs'];
  const invalid = 'Bölüm beyanı geçersiz. Tek bir yerel --approved-inputs JSON dosyası ve dört alanı kontrol edin.';
  requireValid(files.length === 1, invalid);
  requireValid(options.profile, 'Bölüm denetimi için --profile ile kanal profilini açıkça seçin.');
  const path = localPath(files[0]);
  const stat = lstatSync(path, {throwIfNoEntry: false});
  requireValid(path.toLowerCase().endsWith('.json') && stat?.isFile() && stat.size <= 4096, invalid);
  const raw = new TextDecoder('utf-8', {fatal: true}).decode(readFileSync(path));
  const record = JSON.parse(raw);
  const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);
  // Dört basit metin alanı var. JSON.parse yinelenen anahtarları sessizce ezer.
  requireValid(record && Object.keys(record).length === 4 && raw.match(/"\s*:/g)?.length === 4 &&
    typeof record.episodeId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(record.episodeId) &&
    typeof record.lang === 'string' && digest(record.srtSha256) && digest(record.profileSha256), invalid);
  const locale = lang => Intl.getCanonicalLocales(lang)[0];
  requireValid(locale(options.lang) === locale(record.lang), 'Dil kodu bölüm beyanıyla eşleşmiyor.');
  requireValid(hash(options.srt) === record.srtSha256.toLowerCase(), 'SRT bölüm beyanıyla eşleşmiyor.');
  requireValid(hash(options.profile) === record.profileSha256.toLowerCase(), 'Kanal profili bölüm beyanıyla eşleşmiyor.');
  report.approvedInputs = 'matched';
  return true;
}

function tool(path, name) {
  const exe = name + (process.platform === 'win32' ? '.exe' : '');
  if (path === name) {
    path = process.env.PATH.split(delimiter).filter(p => isAbsolute(p) && !/^[\\/]{2}/.test(p))
      .map(p => join(p, exe)).find(p => lstatSync(p, {throwIfNoEntry: false})?.isFile());
  }
  requireValid(path && isAbsolute(path) && parse(path).base.toLowerCase() === exe,
    name + ' için PATH veya ZIVORA_' + name.toUpperCase() + ' ile yerel program dosyasını belirtin.');
  return localPath(path);
}

function inspect(program, flag) {
  return execFileSync(program, ['-hide_banner', flag],
    {encoding: 'utf8', windowsHide: true, stdio: 'pipe', timeout: 15000});
}

function prerequisites(root, audio) {
  const full = check('ffmpeg', 'Tam FFmpeg ve ffprobe yollarını ve izinlerini kontrol edin.', () => {
    const paths = binaries();
    const ffmpeg = tool(paths.ffmpeg, 'ffmpeg');
    const probe = tool(paths.ffprobe, 'ffprobe');
    const formats = inspect(ffmpeg, '-formats');
    const encoders = inspect(ffmpeg, '-encoders');
    requireValid(/^ D. +srt /m.test(formats) && /^ D. +concat /m.test(formats) && /^ .E +mp4 /m.test(formats)
      && /\bmov_text\s/.test(encoders) && (!audio || (/^ D. +wav /m.test(formats) && /\baac\s/.test(encoders))),
    'SRT, concat, MP4, mov_text ve sesli işte WAV/AAC destekleyen tam FFmpeg seçin.');
    requireValid(/^ffprobe version /.test(inspect(probe, '-version')), 'Tam ffprobe yolunu kontrol edin.');
    report.ffmpeg = 'ok';
    return ffmpeg;
  });
  const installed = check('browser', 'Remotion CLI 4.0.550 ile Chrome Headless Shell veya ZIVORA_CHROME yolunu kontrol edin.', () => {
    // Hatalı FFmpeg yollarını tarayıcı hatası olarak bildirme.
    const rt = runtime(root, full ? process.env : {ZIVORA_CHROME: process.env.ZIVORA_CHROME});
    const browser = rt.browserArgs[0].slice('--browser-executable='.length);
    requireValid([rt.cli, browser].every(path => lstatSync(localPath(path)).isFile()),
      'Remotion CLI ve tarayıcı için geçerli dosyalar gerekli.');
    report.browser = 'found';
    return rt;
  });
  // loadPlan tam FFmpeg kullanır. Klip denetimi ise render ile aynı paketli aracı seçebilir.
  if (full) process.env.ZIVORA_FFMPEG = full;
  return full && installed;
}

function clipTools(installed) {
  requireValid(installed, 'Klip denetimi için önce yerel Remotion ortamını düzeltin.');
  const encoder = tool(installed.ffmpeg, 'ffmpeg');
  requireValid(/\bpng\s/.test(inspect(encoder, '-encoders')), 'Klip için PNG destekleyen FFmpeg seçin.');
  return {encoder, probe: tool(installed.ffprobe, 'ffprobe')};
}

function bind(name, dir, plan, installed) {
  const raw = readFileSync(asset(dir, name, '.json'), 'utf8');
  const map = JSON.parse(raw);
  requireValid(map && typeof map === 'object' && !Array.isArray(map) && Object.keys(map).length === 1,
    'Klip JSON dosyasında tek sahne belirtin.');
  const [id] = Object.keys(map);
  const scene = plan.scenes.find(s => s.id === id);
  requireValid(scene, 'Klip için planner.mjs çıktısındaki bir sahne kimliğini seçin.');
  const frames = scene.last - scene.first + 1;
  requireValid(frames <= 12 * plan.fps, 'Klip için en fazla 12 saniyelik bir sahne seçin.');
  const entry = map[id];
  requireValid(entry?.type === 'clip', 'Klip için type=clip belirtin.');
  const {source, ...description} = entry;
  const {probe} = clipTools(installed);
  let validated;
  try {
    validated = validate(description, frames, plan.fps, dir, probe);
  } catch {
    throw new Problem('assets altındaki MP4 dosyasını, klip süresini, fit ve startFrame değerlerini kontrol edin.');
  }
  report.source = 'invalid';
  requireValid(source, 'Klip için doğrulanmış source kaydı gerekli.');
  validated.content.source = source;
  let record;
  try {
    record = credits([{...scene, ...validated}]);
  } catch {
    throw new Problem('source içindeki hak, atıf, verified, changes ve SHA-256 alanlarını kontrol edin.');
  }
  const fingerprint = createHash('sha256').update(JSON.stringify([name, id, raw, validated.assetHash,
    hash(local('content.mjs')), hash(local('rights.mjs'))])).digest('hex');
  report.clip = {scene: id, frames, fit: validated.content.fit, startFrame: validated.content.startFrame};
  report.source = 'valid-record';
  return {id, name, fingerprint, credits: record};
}

const stale = 'İş girdileri veya önbellek değişmiş. Özgün dosyaları geri yükleyin ya da yeni iş klasörü kullanın.';

// timed.mjs ve content.mjs baytları mevcut işlerin imzalarına dahildir.
function cached(dir, name) {
  const file = join(dir, name);
  requireValid(lstatSync(file, {throwIfNoEntry: false})?.isFile(), stale);
  return file;
}

function job(dir, options, plan, installed) {
  const names = lstatSync(dir, {throwIfNoEntry: false}) ? readdirSync(dir) : [];
  const last = names.reduce((n, file) => Math.max(n, Number(/^v([1-9]\d*)\.json$/.exec(file)?.[1] ?? 0)), 0);
  requireValid(Number.isSafeInteger(last + 1), stale);
  const previous = last ? JSON.parse(readFileSync(cached(dir, 'v' + last + '.json'), 'utf8')) : null;
  requireValid(!last || Array.isArray(previous?.scenes), stale);
  const editing = [options.scene, options.zoom, options.frames].some(v => v !== undefined);
  if (options.clip && (options.clip.length !== 1 || editing)) {
    report.clip = 'invalid';
    throw new Problem('Tek --clip verin. Yakınlaşmayı ayrı çağrıda yapın.');
  }
  const source = previous && timedSource(plan, options, previous);
  const name = options.clip?.[0] ?? previous?.clip?.name;
  let clip;
  if (options.clips || previous?.clips) {
    const multi = check('clip', 'Listeyi, 2–4 farklı sahneyi, MP4 ve kaynak kayıtlarını kontrol edin. --clips için ayrı iş klasörü kullanın.', () => {
      const {encoder, probe} = clipTools(installed);
      return bindClips(options, previous, names, dir, plan, encoder, probe);
    });
    if (!multi) {
      report.source = 'invalid';
      return;
    }
    report.clip = multi.credits.map(({sceneId: scene, frames, fit, startFrame}) => ({scene, frames, fit, startFrame}));
    report.source = 'valid-record';
  } else if (name !== undefined) {
    clip = check('clip', 'assets altındaki klip JSON dosyasını ve yerel klip araçlarını kontrol edin.',
      () => bind(name, dir, plan, installed));
    if (!clip) return;
  } else {
    report.clip = report.source = 'none';
  }
  if (!previous) {
    requireValid(!editing && names.every(n => (clip || options.clips) && n === 'assets'),
      'İlk üretim için boş bir klasör kullanın. Klip varsa yalnız assets bulunabilir. Düzenlemeyi sonraya bırakın.');
    report.cache = 'new';
    return;
  }
  if (previous.clip !== undefined && (!clip || !isDeepStrictEqual(previous.clip, clip))) {
    report.source = 'stale';
    throw new Problem('Klip veya kayıtlı atıf değişmiş. Kaydı geri yükleyin ya da yeni iş klasörü kullanın.');
  }
  requireValid(previous.source === source && previous.tracks === hash(cached(dir, 'tracks.mp4'))
    && previous.scenes.length === plan.scenes.length, stale);
  const {min, max} = plan.profile.zoom;
  let changed = !!clip && !previous.clip;
  for (const [index, scene] of plan.scenes.entries()) {
    const old = previous.scenes[index];
    requireValid(old?.id === scene.id && old.first === scene.first && old.last === scene.last &&
      Number.isFinite(old.zoom) && old.zoom >= min && old.zoom <= max &&
      Number.isSafeInteger(old.version) && old.version >= 1 && old.version <= last &&
      old.sha256 === hash(cached(dir, 's' + scene.id + '-v' + old.version + '.mp4')), stale);
    if (editing && scene.id === options.scene) {
      const zoom = Number(options.zoom);
      requireValid(!scene.content && scene.id !== clip?.id && zoom >= min && zoom <= max &&
        (options.frames === undefined || Number(options.frames) === scene.last - scene.first + 1),
      'Klipsiz bir sahnede sabit süreyi koruyun ve profil aralığında --zoom verin.');
      changed = zoom !== old.zoom;
    }
  }
  requireValid(!editing || plan.scenes.some(s => s.id === options.scene), 'Plandaki bir --scene kimliğini ve --zoom değerini verin.');
  if (!changed) requireValid(hash(cached(dir, 'v' + last + '.mp4')) === previous.outputHash, stale);
  report.cache = changed ? 'revision' : 'unchanged';
}

function planFor(options) {
  try {
    return loadPlan(options);
  } catch (error) {
    const block = /^SRT bloğu (\d+) /.exec(error.message);
    if (block) throw new Problem('SRT bloğu ' + block[1] + ' için sıra, metin ve çakışan zamanları kontrol edin.');
    if (error.status != null || error.message.startsWith('WAV ')) {
      throw new Problem('--wav için çözülebilen, boş olmayan bir WAV dosyası verin.');
    }
    if (error instanceof RangeError) throw new Problem('--lang için tr veya de gibi geçerli bir dil kodu verin.');
    throw new Problem('SRT ve profil için UTF-8 kullanın. --profile alanlarını channel.json ile karşılaştırın.');
  }
}

function run() {
  const {positionals, values: options} = parseArgs({allowPositionals: true, options: {
    'approved-inputs': {type: 'string', multiple: true},
    ...planOptions, clip: {type: 'string', multiple: true}, clips: {type: 'string', multiple: true}, scene: {type: 'string'}, zoom: {type: 'string'}, frames: {type: 'string'},
  }});
  requireValid(positionals.length === 2 && options.srt && options.lang, usage);
  const [root, dir] = positionals.map(p => localPath(p, true));
  for (const [key, ext] of Object.entries({srt: '.srt', wav: '.wav', profile: '.json'})) {
    if (options[key] === undefined) continue;
    const path = localPath(options[key]);
    requireValid(path.toLowerCase().endsWith(ext) && lstatSync(path, {throwIfNoEntry: false})?.isFile(),
      '--' + key + ' için mevcut bir yerel ' + ext + ' dosyası verin.');
  }
  if (options['approved-inputs'] && !check('approvedInputs', 'Bölüm beyanı veya girdileri okunamadı. JSON ve dil kodunu kontrol edin.',
    () => approvedInputs(options))) return;
  for (const key of ['ZIVORA_CHROME', 'ZIVORA_FFMPEG', 'ZIVORA_FFPROBE']) {
    if (process.env[key]) localPath(process.env[key]);
  }
  const installed = prerequisites(root, options.wav !== undefined);
  if (options.wav !== undefined && report.ffmpeg !== 'ok') return;
  const plan = planFor(options);
  report.plan = {aspectRatio: plan.profile.aspectRatio, durationSeconds: plan.frames / plan.fps,
    frames: plan.frames, fps: plan.fps, sceneCount: plan.scenes.length};
  report.warnings = plan.warnings;
  if (report.ffmpeg !== 'ok') return;
  check('cache', stale, () => job(dir, options, plan, installed));
}

// Ortak doğrulayıcıların FFmpeg hata çıktısı yol veya içerik taşıyabilir.
// Yalnız oluşturduğumuz raporu dışarı ver. FFREPORT ile günlük yazılmasını da önle.
if (isMainThread && import.meta.main) {
  const env = {...process.env};
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === 'FFREPORT') delete env[key];
  }
  // Windows iş parçacıklarında ortam değişkenleri büyük/küçük harfe duyarlıdır.
  for (const key of ['PATH', 'ZIVORA_CHROME', 'ZIVORA_FFMPEG', 'ZIVORA_FFPROBE']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  process.exitCode = 1;
  const worker = new Worker(new URL(import.meta.url), {argv: process.argv.slice(2), env, stderr: true});
  worker.stderr.resume();
  worker.once('message', result => {
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  });
  worker.once('error', () => {
    console.error('Ön kontrol tamamlanamadı. Node ve yerel araçları kontrol edin.');
    process.exitCode = 1;
  });
} else if (!isMainThread) {
  check(null, usage, run);
  report.ok = report.errors.length === 0;
  parentPort.postMessage(report);
}
