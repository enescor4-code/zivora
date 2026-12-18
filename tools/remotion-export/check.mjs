import {spawnSync} from 'node:child_process';
import {statSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';

const usage = 'node check.mjs video.mp4 --width 320 --height 180 --frames 24 --fps 24 [--require-audio] [--ffprobe yol] '
  + '[--expect-narration [--narration-wav anlatim.wav] [--silence-db=-40] [--silence-min 1] [--ffmpeg yol]]';

function probe(binary, file, selector, fields) {
  const result = spawnSync(binary, [
    '-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov',
    '-select_streams', selector, '-count_frames',
    '-show_entries', fields, '-of', 'json', file,
  ], {encoding: 'utf8', windowsHide: true});

  if (result.error) throw result.error;
  // Bazı çözme hatalarında ffprobe sıfır koduyla döner.
  if (result.status !== 0 || result.stderr.trim()) {
    throw new Error('ffprobe dosyayı okuyamadı. ' + result.stderr.trim());
  }
  return JSON.parse(result.stdout);
}

function narrationOptions(values) {
  if (!values['expect-narration']) {
    if (['narration-wav', 'silence-db', 'silence-min', 'ffmpeg'].some(key => key in values)) {
      throw new Error('Sessizlik ayarları için --expect-narration gerekli.');
    }
    return;
  }
  const db = Number(values['silence-db'] ?? -40);
  const min = Number(values['silence-min'] ?? 1);
  if (values['silence-db']?.trim() === '' || !(db >= -120 && db <= 0)) {
    throw new Error('--silence-db=-40 biçiminde -120 ile 0 arasında bir değer verin.');
  }
  if (!Number.isFinite(min) || min < 0.001) throw new Error('--silence-min en az 0.001 saniye olmalı.');
  return {db, min, binary: values.ffmpeg ?? 'ffmpeg', wav: values['narration-wav']};
}

function localWav(path) {
  const file = resolve(path);
  if (/^[\\/]{2}/.test(path) || /^[\\/]{2}/.test(file) || !/\.wav$/i.test(file)
      || !statSync(file, {throwIfNoEntry: false})?.isFile()) {
    throw new Error('--narration-wav için yerel bir WAV dosyası belirtin.');
  }
  return file;
}

function reportSilence(mp4, {db, min, binary, wav}, mixDuration) {
  const dry = wav !== undefined;
  const file = dry ? localWav(wav) : mp4;
  const result = spawnSync(binary, [
    '-hide_banner', '-nostdin', '-nostats', '-loglevel', 'info', '-xerror',
    '-protocol_whitelist', 'file', '-f', dry ? 'wav' : 'mov', '-i', file, '-map', '0:a:0',
    '-af', `asetpts=N/SR/TB,silencedetect=noise=${db}dB:duration=${min}`,
    '-progress', 'pipe:1', '-f', 'null', '-',
  ], {encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('FFmpeg sessizlik taraması başarısız. ' + result.stderr.trim());

  // Son ilerleme kaydı, çözülen örneklerin süresini verir. WAV kendi zaman çizgisindedir.
  const progress = Object.fromEntries(result.stdout.trim().split(/\r?\n/).map(line => line.split('=')));
  const decodedUs = Number(progress.out_time_us);
  if (progress.progress !== 'end' || !Number.isSafeInteger(decodedUs) || decodedUs <= 0) {
    throw new Error('Çözülen sesin süresi okunamadı.');
  }
  const limitUs = dry ? decodedUs : Math.min(decodedUs, Math.round(mixDuration * 1e6));
  const minUs = Math.round(min * 1e6);
  const intervals = [];
  let startUs;
  function closeInterval(timeUs) {
    if (startUs === undefined || timeUs < startUs) throw new Error('FFmpeg sessizlik aralığı geçersiz.');
    // AAC dolgusu tek başına bir aralığı süre eşiğinin üstüne taşımamalı.
    const endUs = Math.min(timeUs, limitUs);
    if (endUs - startUs >= minUs) {
      const to = Math.min(Math.round(endUs / 1000), Math.floor(limitUs / 1000));
      const from = Math.min(Math.round(startUs / 1000), to - 1);
      intervals.push(`${from / 1000}–${to / 1000} sn`);
    }
    startUs = undefined;
  }
  for (const line of result.stderr.split(/\r?\n/)) {
    const event = line.match(/^\[(?:Parsed_)?silencedetect(?:_\d+)? @ [^\]]+\] silence_(start|end): (\S+)/);
    if (!event) continue;
    const timeUs = Math.round(Number(event[2]) * 1e6);
    if (!Number.isSafeInteger(timeUs) || timeUs < 0) throw new Error('FFmpeg zaman damgası okunamadı.');
    if (event[1] === 'start') {
      if (startUs !== undefined) throw new Error('FFmpeg sessizlik bitişini bildirmedi.');
      startUs = timeUs;
    } else {
      closeInterval(timeUs);
    }
  }
  if (startUs !== undefined) closeInterval(decodedUs);
  console.log(`Taranan kaynak · ${dry ? 'Müziksiz anlatım WAV' : 'MP4 miks, ilk ses akışı'} · ${file}`);
  if (!dry) console.log('Mikste yalnızca ses enerjisi ölçülür. Müzik boşlukları gizleyebilir. Anlatımın kesintisiz olduğu doğrulanamaz.');
  console.log(`Sessizlik taraması · ${db} dB · en az ${min} sn · ${intervals.length} aralık`);
  for (const interval of intervals) console.log('Uyarı · Sessizlik · ' + interval);
}

function main() {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {
      width: {type: 'string'}, height: {type: 'string'},
      frames: {type: 'string'}, fps: {type: 'string'},
      'expect-narration': {type: 'boolean'}, 'narration-wav': {type: 'string'}, ffmpeg: {type: 'string'},
      'silence-db': {type: 'string'}, 'silence-min': {type: 'string'},
      'require-audio': {type: 'boolean'}, ffprobe: {type: 'string', default: 'ffprobe'},
    },
  });
  const [width, height, frames, fps] = [values.width, values.height, values.frames, values.fps].map(Number);
  const seconds = frames / fps;
  if (positionals.length !== 1 || ![width, height, frames].every(n => Number.isSafeInteger(n) && n > 0)
      || !Number.isFinite(seconds) || seconds <= 0) {
    throw new Error(usage);
  }
  const narration = narrationOptions(values);
  const requireAudio = values['require-audio'] || Boolean(narration);
  const file = resolve(positionals[0]);
  if (/^[\\/]{2}/.test(file) || !statSync(file).isFile()) throw new Error('Yerel bir MP4 dosyası belirtin.');

  const {streams, format} = probe(values.ffprobe, file, 'V:0',
    'stream=codec_name,width,height,nb_read_frames,duration:format=duration');
  const video = streams[0];
  if (!video) throw new Error('Video akışı bulunamadı.');

  const errors = [];
  function check(label, actual, expected, matches = actual === expected) {
    if (!matches) errors.push(`${label} için beklenen ${expected}, ölçülen ${actual ?? 'bilinmiyor'}`);
  }
  check('Kodek', video.codec_name, 'h264');
  check('Genişlik', video.width, width);
  check('Yükseklik', video.height, height);
  check('Kare sayısı', Number(video.nb_read_frames), frames);
  // MP4 zaman damgalarının yuvarlanması için yarım kareye kadar izin ver.
  for (const [label, duration] of [['Video süresi', video.duration], ['Dosya süresi', format?.duration]]) {
    check(label + ' (sn)', duration, seconds, Math.abs(Number(duration) - seconds) <= 0.5 / fps);
  }
  let mixDuration = Math.min(Number(video.duration), Number(format?.duration));
  if (requireAudio) {
    const audio = probe(values.ffprobe, file, 'a:0', 'stream=nb_read_frames,duration');
    if (!(Number(audio.streams[0]?.nb_read_frames) > 0)) errors.push('Okunabilir ses akışı gerekli.');
    const trackDuration = Number(audio.streams[0]?.duration);
    if (trackDuration > 0) mixDuration = Math.min(mixDuration, trackDuration);
  }
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
    return;
  }
  if (narration) reportSilence(file, narration, mixDuration);
  const audioStatus = requireAudio ? 'ses doğrulandı' : 'ses kontrolü istenmedi';
  console.log(`Geçti · H.264 · ${width}×${height} · ${frames} kare · ${video.duration} sn · ${audioStatus}`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
