import {binaries} from '../runtime.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import pilot from './scenes.json' with {type: 'json'};

const defaults = {
  palette: {background: '#092d47', accent: '#7bdcd4', text: '#fff6cb'},
  font: 'Arial', safeMargins: {x: 0.06, y: 0.08}, zoom: {min: 1, max: 2}, aspectRatio: '16:9',
};

function keys(value, expected, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== Object.keys(expected).length ||
      !Object.keys(expected).every(key => Object.hasOwn(value, key))) {
    throw Error(name + ' alanları geçersiz. Beklenenler · ' + Object.keys(expected).join(', '));
  }
}

export function validateProfile(profile) {
  keys(profile, defaults, 'Profil');
  for (const name of ['palette', 'safeMargins', 'zoom']) keys(profile[name], defaults[name], name);
  const {palette, font, safeMargins, zoom, aspectRatio} = profile;
  if (!Object.values(palette).every(v => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v))) {
    throw Error('Palet renklerini #RRGGBB biçiminde yazın.');
  }
  if (typeof font !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,79}$/u.test(font)) {
    throw Error('font için tek bir yerel yazı tipi adı gerekli.');
  }
  if (!Object.values(safeMargins).every(n => Number.isFinite(n) && n >= 0 && n <= 0.25)) {
    throw Error('safeMargins oranları 0 ile 0,25 arasında olmalı.');
  }
  if (![zoom.min, zoom.max].every(Number.isFinite) || !(1 <= zoom.min && zoom.min <= zoom.max && zoom.max <= 2)) {
    throw Error('zoom için 1 ≤ min ≤ max ≤ 2 olmalı.');
  }
  if (!['16:9', '9:16'].includes(aspectRatio)) throw Error('aspectRatio 16:9 veya 9:16 olmalı.');
  return profile;
}

export function localFile(path, extension) {
  if (!path || /^[\\/]{2}/.test(path) || /^[\\/]{2}/.test(resolve(path)) ||
      !path.toLowerCase().endsWith(extension)) throw Error('Yerel bir ' + extension + ' dosyası gerekli.');
  return resolve(path);
}

const utf8 = path => new TextDecoder('utf-8', {fatal: true}).decode(readFileSync(path));

function timestamp(value) {
  const match = /^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(value);
  if (!match) return NaN;
  const [, h, m, s, ms] = match.map(Number);
  return ((h * 60 + m) * 60 + s) * 1000 + ms;
}

export function parseSrt(text) {
  const cues = [];
  for (const block of text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim().split(/\n[ \t]*\n+/)) {
    const [number, range, ...lines] = block.split('\n');
    const times = range?.trim().split(/\s+-->\s+/) ?? [];
    const [startMs, endMs] = times.map(timestamp);
    const label = 'SRT bloğu ' + (cues.length + 1);
    if (!/^\d+$/.test(number.trim()) || times.length !== 2 || !Number.isSafeInteger(startMs) ||
        !Number.isSafeInteger(endMs * 1000 * pilot.fps) || endMs <= startMs || !lines.join('').trim() ||
        lines.some(line => line.includes('-->'))) throw Error(label + ' geçersiz. Sıra, zaman ve metni kontrol edin.');
    if (startMs < cues.at(-1)?.endMs) throw Error(label + ' önceki blokla çakışıyor veya sırası yanlış.');
    cues.push({startMs, endMs, text: lines.join('\n')});
  }
  return cues;
}

// Yalnız iki altyazı arasındaki sınır adaydır. Kısaltmalarda ICU da yanılabilir.
function endsSentence(left, right, language, segmenter) {
  const a = left.trim().replace(/\s+/g, ' ');
  const b = right.trim().replace(/\s+/g, ' ');
  const abbreviation = language === 'de'
    ? /(?:^|\s)(?:dr|prof|hr|fr|bzw|usw|ca|z\.\s?b|u\.\s?a)\.$/iu
    : /(?:^|\s)(?:dr|prof|doç|sn|av|vb|vs|örn|bkz)\.$/iu;
  if (abbreviation.test(a) || /(?:^|\s)\p{Lu}\.$/u.test(a) || (/\d\.$/.test(a) && /^\d/.test(b))) return false;
  if (!/[.!?…]["'”»’)\]]*$/u.test(a)) return false;
  if (!segmenter) return /[?!]["'”»’)\]]*$/u.test(a) || !/^\p{Ll}/u.test(b);
  return Array.from(segmenter.segment(a + ' ' + b)).some(s => s.index === a.length + 1);
}

export function makePlan(cues, language, profile = defaults, wavUs = 0, Segmenter = Intl.Segmenter) {
  validateProfile(profile);
  const locale = Intl.getCanonicalLocales(language)[0];
  if (!locale) throw Error('Dil kodu gerekli.');
  const segmenter = Segmenter && Segmenter.supportedLocalesOf(locale).length && new Segmenter(locale, {granularity: 'sentence'});
  const {fps} = pilot;
  const lang = locale.split('-')[0];
  const vertical = profile.aspectRatio === '9:16';
  const endUs = cues.at(-1).endMs * 1000;
  const frames = Math.ceil(Math.max(wavUs, endUs) * fps / 1e6);
  const warnings = [];
  if (!segmenter) warnings.push('Bu dil için yedek cümle kuralları kullanıldı.');
  if (wavUs && wavUs < endUs) warnings.push('Son altyazı WAV sonunu aşıyor. Ses uzatılmadı, altyazı korundu.');
  const scenes = [];
  let first = 0;
  let begin = 0;
  for (let i = 0; i < cues.length; i++) {
    const next = cues[i + 1];
    if (next && !endsSentence(cues[i].text, next.text, lang, segmenter)) continue;
    const stop = next ? Math.ceil(next.startMs * fps / 1000) : frames;
    if (next && (stop <= first || stop >= frames || stop * 1000 >= next.endMs * fps)) {
      warnings.push('Kareye sığmayan geçiş birleştirildi · blok ' + (i + 2));
      continue;
    }
    const zoom = Math.min(profile.zoom.max, Math.max(profile.zoom.min, pilot.scenes[scenes.length % pilot.scenes.length].zoom));
    scenes.push({id: 't' + cues[begin].startMs, first, last: stop - 1, zoom, begin, end: i});
    first = stop;
    begin = i + 1;
  }
  return {fps, width: vertical ? pilot.height : pilot.width, height: vertical ? pilot.width : pilot.height,
    language: locale, profile, wavUs, frames, warnings, cues, scenes};
}

function measureWav(wav) {
  const result = execFileSync(binaries().ffmpeg, ['-v', 'error', '-xerror', '-nostdin', '-protocol_whitelist', 'file',
    '-f', 'wav', '-i', wav, '-map', '0:a:0', '-af', 'asetpts=N/SR/TB', '-progress', 'pipe:1', '-f', 'null', '-'],
  {encoding: 'utf8', windowsHide: true});
  const us = Number([...result.matchAll(/^out_time_us=(\d+)/gm)].at(-1)?.[1]);
  if (!Number.isSafeInteger(us) || us <= 0) throw Error('WAV süresi çözülemedi.');
  return us;
}

export const planOptions = Object.fromEntries(['srt', 'wav', 'lang', 'profile'].map(key => [key, {type: 'string'}]));

export function loadPlan({srt, wav, lang, profile}) {
  if (!srt || !lang) throw Error('--srt ve --lang birlikte gerekli.');
  const cues = parseSrt(utf8(localFile(srt, '.srt')));
  const style = profile === undefined ? defaults : JSON.parse(utf8(localFile(profile, '.json')));
  return makePlan(cues, lang, style, wav === undefined ? 0 : measureWav(localFile(wav, '.wav')));
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(loadPlan(parseArgs({options: planOptions}).values), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
