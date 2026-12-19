import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {binaries} from '../runtime.mjs';
import {hash} from './content.mjs';
import {local} from './media.mjs';
import {loadPlan} from './planner.mjs';
import profile from './channel.json' with {type: 'json'};

const env = {...process.env};
delete env.FFREPORT;
const {ffmpeg} = binaries(undefined, env);
const write = (path, value) => writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value));
const generate = (input, file) => execFileSync(ffmpeg,
  ['-v', 'error', '-nostdin', '-n', '-f', 'lavfi', '-i', input, file], {env, windowsHide: true});

function snapshot(dir) {
  return readdirSync(dir, {recursive: true}).sort().map(name => {
    const path = join(dir, name);
    const stat = statSync(path, {bigint: true});
    return [name, stat.mtimeNs, stat.isFile() && hash(path)];
  });
}

// Node'a yazma izni verme. Alt süreçlerde yalnız araç sorguları ve boş WAV çıkışı serbest.
const guard = 'data:text/javascript,' + encodeURIComponent(String.raw`
  import cp from 'node:child_process';
  import {syncBuiltinESMExports} from 'node:module';
  import {basename} from 'node:path';
  const exec = cp.execFileSync;
  cp.execFileSync = (program, args, options) => {
    const exe = basename(program).toLowerCase().replace(/\.exe$/, '');
    const query = args.length === 2 && args[0] === '-hide_banner' && ['-version','-formats','-encoders'].includes(args[1]);
    const read = args.includes('-protocol_whitelist') && args.includes('file') &&
      (exe === 'ffprobe' ? args.includes('-show_entries') : args.slice(-3).join(' ') === '-f null -');
    if (!['ffmpeg','ffprobe'].includes(exe) || !(query || read)) process.exit(77);
    return exec(program, args, options);
  };
  syncBuiltinESMExports();
`);
const flags = ['--permission', '--allow-fs-read=*', '--allow-child-process', '--allow-worker',
  '--disable-warning=SecurityWarning', '--import', guard];

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'zivora-preflight-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const root = join(dir, 'runtime');
  const cli = join(root, 'node_modules', '@remotion', 'cli');
  mkdirSync(cli, {recursive: true});
  write(join(cli, 'package.json'), {version: '4.0.550'});
  write(join(cli, 'remotion-cli.js'), 'process.exit(77)');
  const job = join(dir, 'job');
  const srt = join(dir, 'secret.srt');
  write(srt, '1\n00:00:00,000 --> 00:00:01,000\nSecret.\n\n2\n00:00:01,000 --> 00:00:02,000\nBitti.');
  const args = [root, job, '--srt', srt, '--lang', 'tr'];
  const tools = {...env, ZIVORA_CHROME: process.execPath, FFREPORT: 'file=secret.log:level=32'};
  function run(extra = [], ok = true, overrides = {}, command = 'timed-preflight.mjs') {
    const before = snapshot(dir);
    const result = spawnSync(process.execPath, [...flags, local(command), ...args, ...extra],
      {cwd: dir, env: {...tools, ...overrides}, encoding: 'utf8', windowsHide: true});
    assert.deepEqual(snapshot(dir), before);
    assert.equal(result.status, ok ? 0 : 1, result.stderr + result.stdout);
    assert.doesNotMatch(result.stderr + result.stdout, /secret|https?:|Render ·|zivora-preflight-|[a-f0-9]{64}/i);
    if (command === 'timed.mjs') return result.stdout;
    assert.equal(result.stderr, '');
    const data = JSON.parse(result.stdout);
    assert.equal(data.ok, ok);
    assert.equal(data.errors.length === 0, ok);
    return data;
  }
  return {dir, job, srt, run};
}

test('Bölüm beyanı · aynı zamanlı başka SRT, farklı kanal ve dil reddedilir', t => {
  const {dir, srt, job, run} = fixture(t);
  const channel = join(dir, 'secret-channel.json');
  const file = join(dir, 'secret-approved.json');
  write(channel, profile);
  write(file, {episodeId: 'secret_01', lang: 'TR', srtSha256: hash(srt).toUpperCase(), profileSha256: hash(channel)});
  const selected = ['--profile', channel];
  const flag = ['--approved-inputs', file];
  const args = [...selected, ...flag];
  const normal = run(selected);
  assert.equal(Object.hasOwn(normal, 'approvedInputs'), false);
  assert.deepEqual(run(args), {...normal, approvedInputs: 'matched'});
  assert.match(run(flag, false).errors[0], /--profile/);
  assert.match(run([...args, '--lang', 'de'], false).errors[0], /Dil kodu/);
  write(channel, {...profile, font: 'Secret Font'});
  assert.deepEqual(run(selected), normal);
  assert.match(run(args, false).errors[0], /Kanal profili/);
  write(channel, profile);
  const original = readFileSync(srt, 'utf8');
  write(srt, original.replaceAll('\n', '\r\n'));
  assert.match(run(args, false).errors[0], /SRT bölüm/);
  write(srt, original.replace('Secret.', 'SecretTwo.'));
  assert.deepEqual(run(selected), normal);
  const rejected = run(args, false);
  assert.equal(rejected.approvedInputs, 'invalid');
  assert.match(rejected.errors[0], /SRT bölüm/);
  assert.equal(rejected.ffmpeg, 'unchecked');
  assert.equal(existsSync(job), false);
});

test('Bölüm beyanı · bozuk, eksik, yinelenen ve uzak beyanlar güvenle reddedilir', t => {
  const {dir, srt, run} = fixture(t);
  const channel = join(dir, 'secret-channel.json');
  const file = join(dir, 'secret-approved.json');
  write(channel, profile);
  const valid = {episodeId: 'secret_02', lang: 'tr', srtSha256: hash(srt), profileSha256: hash(channel)};
  const args = ['--profile', channel, '--approved-inputs'];
  const reject = (...files) => assert.equal(run([...args, ...files], false).approvedInputs, 'invalid');
  reject(file);
  reject('https://secret.invalid/input.json');
  reject('//secret/share/input.json');
  for (const bad of ['{"secret":', null, [], {...valid, lang: 'bad code'}, {...valid, lang: ['tr']},
    {...valid, episodeId: '../secret'}, {...valid, title: 'Secret'}, {...valid, srtSha256: 'z'.repeat(64)},
    {...valid, profileSha256: undefined}, {...valid, profileSha256: 'a'.repeat(63)},
    ' '.repeat(4096) + JSON.stringify(valid), '{"lang":"de",' + JSON.stringify(valid).slice(1)]) {
    write(file, bad);
    reject(file);
  }
  write(file, valid);
  reject(file, '--approved-inputs', file);
  assert.equal(run().cache, 'new');
});

test('Yatay, dikey, WAV ve sessiz planlar tekrarlanabilir. İş dizini açılmaz', t => {
  const {dir, job, run} = fixture(t);
  const first = run();
  assert.deepEqual(first, run());
  assert.deepEqual(first.plan, {aspectRatio: '16:9', durationSeconds: 2, frames: 48, fps: 24, sceneCount: 2});
  assert.deepEqual([first.clip, first.source, first.ffmpeg, first.browser, first.cache], ['none','none','ok','found','new']);
  const wav = join(dir, 'secret.wav');
  const portrait = join(dir, 'profile.json');
  write(portrait, {...profile, aspectRatio: '9:16'});
  generate('sine=duration=2.08', wav);
  const vertical = run(['--wav', wav, '--profile', portrait]);
  assert.deepEqual(vertical.plan, {aspectRatio: '9:16', durationSeconds: 50 / 24, frames: 50, fps: 24, sceneCount: 2});
  const short = join(dir, 'short.wav');
  generate('sine=duration=0.5', short);
  const warned = run(['--wav', short]);
  assert.deepEqual(warned.plan, first.plan);
  assert.match(warned.warnings[0], /WAV/);
  assert.equal(existsSync(job), false);
});

test('Eksik, bozuk ve uzak girdiler, geçersiz araçlar ve dolu klasör', t => {
  const {dir, job, srt, run} = fixture(t);
  const wav = join(dir, 'secret.wav');
  assert.match(run(['--wav', wav], false).errors[0], /--wav/);
  write(wav, 'secret');
  assert.match(run(['--wav', wav], false).errors[0], /WAV/);
  for (const value of ['https://secret.invalid/demo.srt', '\\\\secret\\test.srt', join(dir, 'missing.srt')]) {
    run(['--srt', value], false);
  }
  const bad = join(dir, 'secret.json');
  write(bad, '{"secret":');
  run(['--profile', bad], false);
  run(['--lang', 'bad code'], false);
  run(['--content', 'secret.json'], false);
  assert.equal(run([], false, {ZIVORA_CHROME: dir}).browser, 'invalid');
  assert.equal(run([], false, {ZIVORA_FFMPEG: join(dir, 'ffmpeg.exe')}).ffmpeg, 'invalid');
  run([], false, {ZIVORA_FFPROBE: '//secret/tool'});
  mkdirSync(job);
  write(join(job, 'unrelated.txt'), 'secret');
  assert.equal(run([], false).cache, 'invalid');
  write(srt, 'secret');
  assert.match(run([], false).errors[0], /SRT bloğu 1/);
});

function syntheticClip(job) {
  const assets = join(job, 'assets');
  mkdirSync(assets, {recursive: true});
  const file = join(assets, 'secret.mp4');
  generate('color=blue:size=64x64:rate=24:duration=2', file);
  const source = {provider: 'commons', assetId: 'commons:1', creator: 'Secret', attribution: 'Secret',
    sourcePage: 'https://commons.wikimedia.org/wiki/File:Secret.mp4', license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', changes: 'Secret',
    status: 'candidate', verified: true, sha256: hash(file)};
  const clip = {type: 'clip', path: 'secret.mp4', fit: 'cover', startFrame: 24, source};
  const bind = map => write(join(assets, 'secret.json'), map);
  bind({t0: clip});
  return {clip, file, bind};
}

const flag = ['--clip', 'secret.json'];
test('Tek klip, tam sınır, kaynak kaydı, güvenli rapor ve hatalı yerleşim', t => {
  const {job, srt, run} = fixture(t);
  const {clip, file, bind} = syntheticClip(job);
  const good = run(flag);
  assert.deepEqual(good.clip, {scene: 't0', frames: 24, fit: 'cover', startFrame: 24});
  assert.equal(good.source, 'valid-record');
  assert.doesNotMatch(JSON.stringify(good), /commons|creator|sha256|attribution/i);
  run([...flag, ...flag], false);
  run([...flag, '--scene', 't0'], false);
  run(['--clip', '../secret.json'], false);
  for (const bad of [{t0: clip, t1000: clip}, {t5: clip}, {t0: {...clip, startFrame: 25}},
    {t0: {...clip, fit: 'stretch'}}, {t0: {...clip, path: '../secret.mp4'}}]) {
    bind(bad);
    assert.equal(run(flag, false).clip, 'invalid');
  }
  for (const source of [undefined, {...clip.source, verified: false}, {...clip.source, sha256: 'a'.repeat(64)},
    {...clip.source, attribution: ''}, {...clip.source, license: 'CC BY-NC'}]) {
    bind({t0: {...clip, source}});
    assert.equal(run(flag, false).source, 'invalid');
  }
  bind({t0: clip});
  write(srt, '1\n00:00:00,000 --> 00:00:12,001\nSecret.');
  assert.match(run(flag, false).errors[0], /12 saniye/);
  write(srt, '1\n00:00:00,000 --> 00:00:01,000\nSecret.');
  write(file, 'secret');
  run(flag, false);
});

test('2–4 klip · her atama denetlenir, hatalı listede ön kontrol ve üretim yazmaz', t => {
  const {job, run, srt} = fixture(t);
  const {clip, bind} = syntheticClip(job);
  const args = ['--clips', 'secret.json'];
  write(srt, [0, 1, 2, 3].map(i => (i + 1) + '\n00:00:0' + i + ',000 --> 00:00:0' + (i + 1) + ',000\nÖrnek.').join('\n\n'));
  const list = ['blue', 'red', 'green', 'yellow'].map((color, i) => {
    const path = color + '.mp4';
    const file = join(job, 'assets', path);
    generate('color=' + color + ':size=64x64:rate=24:duration=2', file);
    return {...clip, scene: 't' + i * 1000, path, source: {...clip.source, assetId: 'commons:' + (i + 1),
      sourcePage: 'https://commons.wikimedia.org/wiki/File:Secret_' + color + '.mp4', sha256: hash(file)}};
  });
  for (const count of [2, 3, 4]) {
    const rows = list.slice(0, count);
    bind(rows);
    const report = run(args);
    assert.deepEqual(report.clip, rows.map(({scene}) => ({scene, frames: 24, fit: 'cover', startFrame: 24})));
    assert.deepEqual([report.cache, report.source], ['new', 'valid-record']);
    assert.doesNotMatch(JSON.stringify(report), /commons|creator|sha256|attribution/i);
  }
  function reject(rows, extra = []) {
    bind(rows);
    run([...args, ...extra], false);
    run([...args, ...extra], false, {}, 'timed.mjs');
  }
  const [first, second] = list;
  for (const rows of [[first], [...list, first], [first, first], {t0: clip}]) reject(rows);
  for (const change of [{scene: 't42'}, {source: undefined}, {source: first.source},
    {source: {...second.source, verified: false}}, {fit: 'stretch'}, {startFrame: 25},
    {path: '../secret.mp4'}, {path: 'missing.mp4'}, {path: 'https://secret.invalid/test.mp4'}]) {
    reject([first, {...second, ...change}]);
  }
  for (const extra of [args, flag, ['--scene', 't0', '--zoom', '1.04'], ['--frames', '24']]) reject(list, extra);
});

test('Mevcut timed imzası, değişikliksiz çağrı, düzenleme ve eskimiş girdiler', t => {
  const {job, srt, run} = fixture(t);
  mkdirSync(job);
  function part(name) {
    const path = join(job, name);
    write(path, name);
    return hash(path);
  }
  const plan = loadPlan({srt, lang: 'tr'});
  const source = createHash('sha256').update(JSON.stringify(plan)).update(hash(local('planned.jsx')))
    .update(hash(local('timed.mjs'))).update(hash(srt)).digest('hex');
  const scenes = plan.scenes.map(s => ({...s, version: 1, sha256: part('s' + s.id + '-v1.mp4')}));
  const previous = {...plan, scenes, source, tracks: part('tracks.mp4'), outputHash: part('v1.mp4')};
  const manifest = join(job, 'v1.json');
  write(manifest, previous);
  const noChange = () => assert.match(run([], true, {FFREPORT: undefined}, 'timed.mjs'), /Değişiklik yok/);
  noChange();
  assert.equal(run().cache, 'unchanged');
  assert.equal(run(['--scene', 't0', '--zoom', '1.04']).cache, 'revision');
  run(['--scene', 't0', '--zoom', '1.04', '--frames', '25'], false);
  run(['--lang', 'de'], false);
  const original = readFileSync(srt, 'utf8');
  write(srt, original + '\n');
  assert.equal(run([], false).cache, 'invalid');
  write(srt, original);
  for (const name of ['tracks.mp4', 'st0-v1.mp4', 'v1.mp4']) {
    write(join(job, name), 'secret');
    assert.equal(run([], false).cache, 'invalid');
    part(name);
  }
  const {clip, bind} = syntheticClip(job);
  assert.equal(run(flag).cache, 'revision');
  const name = flag[1];
  const {status, verified, ...record} = clip.source;
  const fingerprint = createHash('sha256').update(JSON.stringify([name, 't0', JSON.stringify({t0: clip}),
    record.sha256, hash(local('content.mjs')), hash(local('rights.mjs'))])).digest('hex');
  previous.clip = {name, id: 't0', fingerprint, credits: [
    {sceneId: 't0', ...record, fit: 'cover', startFrame: 24, frames: 24}]};
  write(manifest, previous);
  noChange();
  assert.equal(run().source, 'valid-record');
  run(['--scene', 't0', '--zoom', '1.04'], false);
  bind({t0: {...clip, fit: 'contain'}});
  assert.equal(run([], false).cache, 'invalid');
  bind({t0: clip});
  previous.clip.credits = [];
  write(manifest, previous);
  assert.equal(run([], false).source, 'stale');
  write(manifest, 'secret');
  run([], false);
});
