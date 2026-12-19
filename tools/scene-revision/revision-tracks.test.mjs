import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {binaries} from '../runtime.mjs';

const cli = fileURLToPath(new URL('./revision-tracks.mjs', import.meta.url));
const {ffmpeg} = binaries();
const env = {...process.env};
delete env.FFREPORT;

test('Görsel revizyonun akışları ve süresi', t => {
  const dir = mkdtempSync(join(tmpdir(), 'zivora-secret-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  function make(name, {color = 'red', hz = 440, text = 'secret-A', start = '100', length = 1, rate = '5',
    audio = 1, subtitle = 1} = {}) {
    writeFileSync(join(dir, 'secret.srt'), '1\n00:00:00,' + start + ' --> 00:00:00,800\n' + text + '\n');
    execFileSync(ffmpeg, ['-v', 'error', '-nostdin', '-n', '-f', 'lavfi', '-i',
      'color=' + color + ':s=32x32:r=' + rate + ':d=' + length, '-f', 'lavfi', '-i', 'sine=' + hz + ':d=1',
      '-i', 'secret.srt', '-map', '0:v', ...Array(audio).fill(['-map', '1:a']).flat(),
      ...Array(subtitle).fill(['-map', '2:s']).flat(), '-c:v', 'mpeg4', '-c:a', 'aac', '-c:s', 'mov_text', name],
    {cwd: dir, windowsHide: true, env, timeout: 15_000});
    return name;
  }
  const first = make('secret 1.mp4');
  const other = make('secret 2.mp4', {color: 'blue'});
  const silent = make('silent.mp4', {audio: 0});
  const bare = make('bare.mp4', {subtitle: 0});
  writeFileSync(join(dir, 'broken.mp4'), 'secret-invalid');
  const snapshot = () => readdirSync(dir).sort().map(name => {
    const path = join(dir, name);
    return [name, statSync(path, {bigint: true}).mtimeNs, readFileSync(path)];
  });
  function check(left, right, code) {
    const before = snapshot();
    const result = spawnSync(process.execPath, ['--permission', '--allow-fs-read=*', '--allow-child-process',
      '--disable-warning=SecurityWarning', cli, left, right], {cwd: dir, windowsHide: true, encoding: 'utf8',
      env: {...env, FFREPORT: 'file=secret.log:level=32'}, timeout: 15_000});
    assert.deepEqual(snapshot(), before);
    assert.equal(result.stderr, '');
    assert.doesNotMatch(result.stdout, /secret|\.mp4|[a-f0-9]{64}|sha256|moov|ffprobe/i);
    assert.equal(result.status, code, result.stdout);
    return JSON.parse(result.stdout);
  }

  const same = check(first, other, 0);
  assert.equal(same.duration, 'matched');
  for (const track of [same.audio, same.subtitle]) {
    assert.equal(track.status, 'matched');
    assert.ok(track.counts[0] > 0 && track.counts[0] === track.counts[1]);
  }
  assert.equal(check(first, make('tone.mp4', {hz: 880}), 1).audio.status, 'payload');
  assert.equal(check(first, make('text.mp4', {text: 'secret-B'}), 1).subtitle.status, 'payload');
  assert.equal(check(first, make('shift.mp4', {start: '200'}), 1).subtitle.status, 'timing');
  assert.equal(check(first, make('long.mp4', {length: 1.4}), 1).duration, 'changed');
  assert.equal(check(first, make('count.mp4', {start: '000'}), 1).subtitle.status, 'count_changed');
  assert.equal(check(first, make('limit.mp4', {rate: '1/3601'}), 2).error, 'duration_limit');
  assert.equal(check(first, silent, 1).audio.status, 'removed');
  assert.equal(check(bare, first, 1).subtitle.status, 'added');
  assert.deepEqual(check(silent, silent, 0).audio, {counts: [0, 0], status: 'absent'});
  assert.deepEqual(check(bare, bare, 0).subtitle, {counts: [0, 0], status: 'absent'});
  const empty = make('empty.mp4', {audio: 0, subtitle: 0});
  assert.equal(check(empty, empty, 1).audio.status, 'absent');
  for (const kind of ['audio', 'subtitle']) {
    assert.equal(check(first, make(kind + '.mp4', {[kind]: 2}), 2).error, 'multiple_' + kind);
  }
  for (const bad of ['broken.mp4', 'missing.mp4', 'https://secret/test.mp4', '\\\\secret\\test.mp4']) {
    assert.deepEqual(check(first, bad, 2), {error: 'invalid_input'});
  }
});
