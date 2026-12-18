import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {globSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

if (process.argv.length !== 3) throw new Error('Kullanım: node acceptance.mjs <remotion-local klasörü>');
const root = resolve(process.argv[2]);
const local = name => fileURLToPath(new URL(name, import.meta.url));
const packages = join(root, 'node_modules', '@remotion');
const bin = join(packages, 'compositor-win32-x64-msvc');
const cli = join(packages, 'cli');
const version = JSON.parse(readFileSync(join(cli, 'package.json'), 'utf8')).version;
assert.equal(version, '4.0.550', 'Test için sabitlenmiş Remotion CLI gerekli.');
const [browser] = globSync('node_modules/.remotion/chrome-headless-shell/*/win64/*/chrome-headless-shell.exe', {cwd: root});
assert.ok(browser, 'Yerel Chrome Headless Shell bulunamadı. İndirme yapılmadı.');

const temp = mkdtempSync(join(tmpdir(), 'vsc-export-'));
const silent = join(temp, 'sessiz örnek.mp4');
const sound = join(temp, 'sesli.mp4');
const other = join(temp, 'mjpeg.mp4');
const broken = join(temp, 'bozuk.mp4');

function convert(args) {
  execFileSync(join(bin, 'ffmpeg.exe'), ['-v', 'error', '-nostdin', '-n', ...args], {windowsHide: true});
}

function test(label, file, options = {}, status = 0, message = /Geçti/) {
  const {width = 320, height = 180, frames = 24, fps = 24, audio = false} = options;
  const result = spawnSync(process.execPath, [
    local('check.mjs'), file, '--ffprobe', join(bin, 'ffprobe.exe'),
    '--width', String(width), '--height', String(height), '--frames', String(frames), '--fps', String(fps),
    ...(audio ? ['--require-audio'] : []), ...(options.args ?? []),
  ], {encoding: 'utf8', windowsHide: true});
  if (result.error) throw result.error;
  assert.equal(result.status, status, label + '\n' + result.stdout + result.stderr);
  assert.match(status === 0 ? result.stdout : result.stderr, message);
  if (options.intervals) {
    const found = [...result.stdout.matchAll(/Uyarı · Sessizlik · (\S+)–(\S+) sn/g)];
    assert.equal(found.length, options.intervals.length, result.stdout);
    options.intervals.forEach(([start, end], i) => {
      // AAC geçişlerinde 50 ms pay. WAV sınırları ve dosya sonu ayrıca kesin sınanır.
      if (options.args.includes('--narration-wav')) {
        assert.deepEqual(found[i].slice(1), [String(start), String(end)], result.stdout);
      } else {
        assert.ok(Math.abs(Number(found[i][1]) - start) < 0.05, result.stdout);
        if (end === frames / fps) assert.equal(Number(found[i][2]), end, result.stdout);
        else assert.ok(Math.abs(Number(found[i][2]) - end) < 0.05, result.stdout);
      }
    });
  } else if (status === 0) {
    assert.doesNotMatch(result.stdout + result.stderr, /Sessizlik|Uyarı|Taranan kaynak|enerjisi/);
  }
  console.log('✓ ' + label);
  return result.stdout;
}

try {
  // Windows'taki remotion.cmd ile aynı yerel CLI girişini kabuk açmadan çalıştır.
  execFileSync(process.execPath, [
    join(cli, 'remotion-cli.js'), 'render', local('fixture.jsx'), 'Pulse', silent,
    '--browser-executable=' + join(root, browser), '--codec=h264', '--concurrency=1', '--overwrite=false', '--log=error',
  ], {cwd: root, stdio: 'inherit', windowsHide: true});
  test('Sessiz Remotion çıktısı', silent);
  test('Zorunlu ses eksik', silent, {audio: true}, 1, /ses akışı gerekli/);
  test('Yanlış genişlik', silent, {width: 322}, 1, /Genişlik/);
  test('Yanlış yükseklik', silent, {height: 182}, 1, /Yükseklik/);
  test('Süre doğru, kare sayısı yanlış', silent, {frames: 25, fps: 25}, 1, /Kare sayısı/);
  test('Kare sayısı doğru, süre yanlış', silent, {fps: 30}, 1, /Video süresi/);
  test('Geçersiz hız', silent, {fps: 0}, 2, /--fps/);

  convert(['-i', silent, '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'copy', '-c:a', 'aac', sound]);
  test('Sentetik ses zorunlu', sound, {audio: true}, 0, /ses doğrulandı/);
  test('Ses isteğe bağlı', sound, {}, 0, /ses kontrolü istenmedi/);
  const long = join(temp, 'uzun.mp4');
  convert(['-i', silent, '-f', 'lavfi', '-i', 'sine=duration=2', '-c:v', 'copy', '-c:a', 'aac', long]);
  test('Video doğru, dosya süresi uzun', long, {audio: true}, 1, /Dosya süresi/);
  const onlyAudio = join(temp, 'yalniz-ses.mp4');
  convert(['-i', sound, '-vn', '-c:a', 'copy', onlyAudio]);
  test('Görüntü eksik', onlyAudio, {}, 2, /Video akışı/);
  convert(['-i', silent, '-c:v', 'mjpeg', other]);
  test('H.264 dışında kodek', other, {}, 1, /Kodek.*mjpeg/);
  writeFileSync(broken, 'MP4 olmayan içerik');
  test('Okunamayan dosya', broken, {}, 2, /ffprobe/);

  const narration = ['--expect-narration', '--ffmpeg', join(bin, 'ffmpeg.exe')];
  test('Anlatım istendi, ses akışı yok', silent, {args: narration}, 1, /ses akışı gerekli/);
  test('Kesintisiz ton', sound, {args: narration, intervals: []}, 0, /0 aralık/);
  const pauses = join(temp, 'iki duraklama.mp4');
  const muted = join(temp, 'bilinçli sessizlik.mp4');
  for (const [path, source] of [
    [pauses, "sine=frequency=440:duration=6,volume=0:enable='between(t,1,2.5)+gte(t,4)'"],
    [muted, 'anullsrc=r=48000:cl=mono:d=6'],
  ]) {
    convert(['-stream_loop', '5', '-i', silent, '-f', 'lavfi', '-i', source, '-c:v', 'copy', '-c:a', 'aac', path]);
  }
  const six = {frames: 144};
  test('İç ve son duraklama uyarıları', pauses,
    {...six, args: narration, intervals: [[1, 2.5], [4, 6]]}, 0, /-40 dB · en az 1 sn · 2 aralık/);
  test('Minimum süre kısa aralığı eler', pauses,
    {...six, args: [...narration, '--silence-min', '1.8'], intervals: [[4, 6]]}, 0, /1 aralık/);
  test('Eşik değişince ton da sessiz sayılır', pauses,
    {...six, args: [...narration, '--silence-db=-6'], intervals: [[0, 6]]}, 0, /-6 dB/);
  test('Bilinçli sessizlik, tarama kapalı', muted, six);
  test('Sessiz akış okunabilir', muted, {...six, audio: true}, 0, /ses doğrulandı/);
  test('Tam sessizlik yalnızca uyarı verir', muted,
    {...six, args: narration, intervals: [[0, 6]]}, 0, /Geçti/);
  test('Anlatım olmadan ayar verilmiş', sound, {args: ['--silence-min', '1']}, 2, /--expect-narration/);
  test('Geçersiz eşik', sound, {args: [...narration, '--silence-db=1']}, 2, /--silence-db/);
  test('Geçersiz süre', sound, {args: [...narration, '--silence-min', '0']}, 2, /--silence-min/);
  test('FFmpeg bulunamadı', sound, {args: ['--expect-narration', '--ffmpeg', join(temp, 'yok.exe')]}, 2, /ENOENT/);

  const wav = join(temp, 'müziksiz anlatım.wav');
  const mix = join(temp, 'miks.mp4');
  const plain = join(temp, 'yalnız anlatım.mp4');
  // 10 ms bloklarla 0,3 sn doğal duraklama, 3 sn kesinti ve sonda 3 sn sessizlik.
  convert(['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=10:samples_per_frame=480,'
    + "volume=0:enable='between(n,50,79)+between(n,200,499)+gte(n,700)'", '-c:a', 'pcm_s16le', wav]);
  const video = ['-stream_loop', '9', '-i', silent, '-i', wav];
  convert([...video, '-c:v', 'copy', '-c:a', 'aac', plain]);
  convert([...video, '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=48000:duration=10',
    '-filter_complex', '[1:a][2:a]amix=inputs=2[bed]', '-map', '0:v', '-map', '[bed]', '-c:v', 'copy', '-c:a', 'aac', mix]);
  const original = [mix, wav].map(path => readFileSync(path));
  const dry = [...narration, '--narration-wav', wav];
  const ten = {frames: 240};
  const gaps = [[2, 5], [7, 10]];
  const energy = test('Müzik kesintiyi örter, miks yalnızca enerji ölçer', mix,
    {...ten, args: narration, intervals: []}, 0, /yalnızca ses enerjisi.*kesintisiz olduğu doğrulanamaz/);
  assert.ok(energy.includes('MP4 miks, ilk ses akışı · ' + mix));
  const report = test('WAV iki boşluğu gösterir, doğal duraklamayı eler', mix,
    {...ten, args: dry, intervals: gaps}, 0, /2 aralık/);
  assert.ok(report.includes('Müziksiz anlatım WAV · ' + wav));
  test('Kısa eşik 0,3 sn duraklamayı da bulur', mix,
    {...ten, args: [...dry, '--silence-min', '0.2'], intervals: [[0.5, 0.8], ...gaps]});
  test('AAC dolgusu 10 sn sınırını aşmaz', plain, {...ten, args: narration, intervals: gaps});
  const short = join(temp, 'kısa.wav');
  convert(['-i', wav, '-t', '8.001', short]);
  test('Sondaki sessizlik WAV süresinde kapanır', mix,
    {...ten, args: [...narration, '--narration-wav', short], intervals: [[2, 5], [7, 8.001]]});
  test('WAV eksik MP4 sesini karşılamaz', silent, {args: dry}, 1, /ses akışı gerekli/);
  test('WAV ile video kontrolü sürer', mix, {...ten, width: 322, args: dry}, 1, /Genişlik/);
  test('WAV için açık anlatım isteği gerekir', sound, {args: ['--narration-wav', wav]}, 2, /--expect-narration/);
  test('Ağ yolu reddedilir', sound, {args: [...narration, '--narration-wav', '//sunucu/paylasim/a.wav']}, 2, /yerel/);
  const fake = join(temp, 'sahte.wav');
  writeFileSync(fake, readFileSync(sound));
  test('WAV adı verilen MP4 reddedilir', sound, {args: [...narration, '--narration-wav', fake]}, 2, /FFmpeg/);
  assert.deepEqual([mix, wav].map(path => readFileSync(path)), original, 'Girdi dosyaları değişti.');
} finally {
  rmSync(temp, {recursive: true, force: true, maxRetries: 3});
}
