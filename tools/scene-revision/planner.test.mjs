import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {makePlan, parseSrt, validateProfile, localFile} from './planner.mjs';
import {sampleFrames} from './sheet.mjs';
import profile from './channel.json' with {type: 'json'};

const fixture = lang => readFileSync(new URL(lang + '.srt', import.meta.url), 'utf8');
const tr = parseSrt('\uFEFF' + fixture('tr').replace(/\r?\n/g, '\r\n'));
const de = parseSrt(fixture('de'));
const ranges = plan => plan.scenes.map(s => [s.id, s.first, s.last, s.begin, s.end]);

for (const mode of [Intl.Segmenter, null]) {
  test('TR · kısaltma, boşluk, bölünmeyen blok, WAV sonu · ' + (mode?.name ?? 'yedek'), () => {
    const plan = makePlan(tr, 'tr-TR', profile, 5080000, mode);
    assert.deepEqual(ranges(plan), [['t125', 0, 44, 0, 1], ['t1870', 45, 71, 2, 2], ['t3000', 72, 121, 3, 4]]);
    assert.equal(plan.cues[2].startMs, 1870);
    assert.equal(plan.cues[4].endMs, 4720);
    assert.deepEqual(plan.scenes.map(s => s.zoom), [1.12, 1.15, 1.15]);
    const revised = tr.map(c => ({...c, text: c.text.replace('İpek', 'İlkay')}));
    assert.deepEqual(ranges(makePlan(revised, 'tr', profile, 5080000, mode)), ranges(plan));
  });
  test('DE · z. B., son noktasız blok, WAV yok · ' + (mode?.name ?? 'yedek'), () => {
    const plan = makePlan(de, 'de-DE', undefined, 0, mode);
    assert.deepEqual(ranges(plan), [['t0', 0, 53, 0, 2], ['t2250', 54, 83, 3, 3], ['t3500', 84, 98, 4, 4]]);
  });
}

test('Kısa WAV son altyazıyı kesmez, tek blok içinde zaman uydurulmaz', () => {
  const plan = makePlan([tr[2]], 'tr', profile, 2000000);
  assert.equal(plan.warnings.length, 1);
  assert.deepEqual(ranges(plan), [['t1870', 0, 71, 0, 0]]);
});

test('Kareye sığmayan kesme birleşir', () => {
  const cues = [{startMs: 0, endMs: 10, text: 'Bir.'}, {startMs: 10, endMs: 25, text: 'İki.'}];
  const plan = makePlan(cues, 'tr');
  assert.deepEqual(ranges(plan), [['t0', 0, 0, 0, 1]]);
  assert.equal(plan.warnings.length, 1);
});

test('Geçersiz, eksik, çakışan veya ters zamanlı bloklar reddedilir', () => {
  const srt = fixture('tr');
  for (const text of ['', srt.replace('01,600', '00,750'), srt.replace('01,600', '61,600'),
    srt.replace('01,870', '01,500'), srt.replace('Dr.', ''), srt.replace('00,125', '00.125')]) {
    assert.throws(() => parseSrt(text), /SRT bloğu/);
  }
  assert.throws(() => localFile('\\\\uzak\\ses.wav', '.wav'));
});

test('Profilde tüm alanlar, aralıklar ve yerel font adı denetlenir', () => {
  for (const change of [{palette: {...profile.palette, text: 'red'}}, {zoom: {min: 1.2, max: 1.1}},
    {zoom: {min: 1, max: '2'}}, {safeMargins: {x: 0, y: 0.3}}, {font: 'url(test)'}, {font: ''},
    {aspectRatio: '3:2'}, {unknown: 1}, {palette: null}]) {
    assert.throws(() => validateProfile({...profile, ...change}));
  }
  const vertical = makePlan(de, 'de', {...profile, aspectRatio: '9:16'});
  assert.deepEqual([vertical.width, vertical.height], [360, 640]);
});

test('Kontrol görselinde 12 farklı kare, uçlar ve geçiş çiftleri', () => {
  for (const count of [1, 3, 5, 12]) {
    const frames = sampleFrames(Array.from({length: count}, (_, i) => ({first: i * 12, last: i * 12 + 11})));
    assert.equal(frames.length, 12);
    assert.deepEqual(frames, [...new Set(frames)].sort((a, b) => a - b));
    assert.equal(frames[0], 0);
    assert.equal(frames.at(-1), count * 12 - 1);
    if (count === 3) assert.ok([11, 12, 23, 24].every(n => frames.includes(n)));
  }
  assert.throws(() => sampleFrames([{first: 0, last: 10}]), /12/);
});
