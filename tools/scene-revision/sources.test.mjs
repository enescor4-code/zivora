import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import https from 'node:https';
import {syncBuiltinESMExports} from 'node:module';
import {search} from './sources.mjs';
import {candidate, credits, verifySource} from './rights.mjs';
import {select} from './select.mjs';
import {hash} from './content.mjs';

const options = {provider: 'commons', query: 'flower blooming', approved: true};
const page = 'https://commons.wikimedia.org/wiki/File:Time-lapse_of_a_flower_blooming.webm';
const licenseUrl = 'https://creativecommons.org/licenses/by/3.0/';
const fields = {Artist: '<a href="//example.org">Ajith Samuel</a>', License: 'cc-by-3.0',
  LicenseShortName: 'CC BY 3.0', LicenseUrl: licenseUrl};
function flower(changes = {}) {
  const extmetadata = Object.fromEntries(Object.entries({...fields, ...changes}).map(([k,value]) => [k,{value}]));
  return {pageid: 48785776, imageinfo: [{descriptionurl: page, mime: 'video/webm', extmetadata}]};
}
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'vsc-sources-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  return dir;
}
const mockKey = 'test/+ secret';
const env = {PEXELS_API_KEY: mockKey, PIXABAY_API_KEY: mockKey};
const pixabay = {...options, provider: 'pixabay'};
const pexels = {...options, provider: 'pexels'};

test('Açık seçim, genel terim ve anahtar gerekir. Ret durumunda istek yok', async () => {
  let calls = 0;
  const send = () => calls++;
  for (const provider of ['pixabay','pexels']) {
    await assert.rejects(search({...options, provider}, {env: {}, send}), new RegExp(provider.toUpperCase() + '_API_KEY'));
  }
  for (const change of [{approved:false},{provider:undefined},{provider:'commons.example.org'},
    {provider:'constructor'},{page:0},{page:6},{page:1.5},{query:'Ada Soyad'},{query:'file.txt'},
    {query:'https://example.org'},{query:'flower\nrecording'},{query:'flower &key=abc'}]) {
    await assert.rejects(search({...options,...change}, {env, send}));
  }
  assert.equal(calls, 0);
});

test('Commons · yalnız genel arama ve tek sayfa, doğru alanlar ve devam', async () => {
  let calls = 0;
  const result = await search({...options, page:2}, {env, send(url, headers) {
    calls++;
    assert.equal(url.origin + url.pathname, 'https://commons.wikimedia.org/w/api.php');
    assert.equal(url.searchParams.get('gsroffset'), '5');
    assert.equal(url.searchParams.get('gsrsearch'), 'flower blooming filetype:video');
    assert.equal(url.searchParams.get('gsrnamespace'), '6');
    assert.match(headers['User-Agent'], /^VideoSkillCreator\//);
    assert.ok(!headers.Authorization && !url.searchParams.has('key'));
    return JSON.stringify({continue:{gsroffset:10}, query:{pages:[flower()]}});
  }});
  assert.equal(calls, 1);
  assert.equal(result.nextPage, 3);
  assert.deepEqual(result.items, [{provider:'commons', assetId:'commons:48785776', sourcePage:page,
    creator:'Ajith Samuel', license:'CC BY 3.0', licenseUrl, attribution:'Ajith Samuel', status:'candidate'}]);
});

test('Eksik, çelişkili, kısıtlı veya belirsiz haklarla seçim yapılamaz', () => {
  for (const row of [{}, {Artist:''}, {Artist:'Unknown author'}, {LicenseShortName:''}, {LicenseUrl:''},
    {LicenseUrl:licenseUrl.replace('3.0','4.0')}, {LicenseShortName:'CC BY-NC 3.0'},
    {LicenseShortName:'CC BY-SA 4.0',LicenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/'},
    {Restrictions:'personality rights'}, {UsageTerms:'All rights reserved'}, {AttributionRequired:'False'},
    {License:'cc-by-4.0'}, {UsageTerms:'Creative Commons Attribution 4.0'}, {License:'unknown'},
    {LicenseShortName:'Public domain'}, {LicenseUrl:'https://creativecommons.org.example.org/licenses/by/3.0/'}]) {
    const item = candidate('commons', Object.keys(row).length ? flower(row) : {});
    assert.equal(item.status, 'review-only');
    const sha256 = '0'.repeat(64);
    assert.throws(() => verifySource({...item, verified:true, changes:'Kesit', sha256}, sha256));
  }
  const item = flower();
  item.imageinfo[0].descriptionurl = page.replace('.org/', '.org.example.org/');
  assert.equal(candidate('commons',item).status, 'review-only');
  const stock = {id:123,user:{name:'Sample'},url:'https://www.pexels.com/video/forest-123/'};
  for (const patch of [{user:{}},{editorial_only:true},{license:'unknown'},{url:'https://www.pexels.com/video/forest-5123/'}]) {
    assert.equal(candidate('pexels',{...stock,...patch}).status,'review-only');
  }
});

test('Pexels · anahtar başlıkta, sağlayıcı bağlantısı, uzak devam adresine istek yok', async () => {
  let calls = 0;
  const result = await search(pexels, {env, send(url, headers) {
    calls++;
    assert.equal(url.origin + url.pathname, 'https://api.pexels.com/v1/videos/search');
    assert.equal(headers.Authorization, mockKey);
    assert.ok(!url.searchParams.has('key'));
    return JSON.stringify({total_results:10, next_page:'https://example.org/',
      videos:[{id:123,user:{name:'Sample'},url:'https://www.pexels.com/video/forest-123/?key=hidden'}]});
  }});
  assert.equal(calls,1);
  assert.equal(result.nextPage,2);
  assert.equal(result.link,'https://www.pexels.com/');
  assert.equal(result.items[0].sourcePage,'https://www.pexels.com/video/forest-123/');
  assert.equal(result.items[0].status,'candidate');
});

test('Pixabay · anahtarsız önbellek ve sayfa başına 24 saat', async t => {
  const cacheDir = temp(t);
  let calls = 0;
  const send = url => {
    calls++;
    assert.equal(url.origin + url.pathname, 'https://pixabay.com/api/videos/');
    assert.equal(url.searchParams.get('key'), mockKey);
    assert.equal(url.searchParams.get('page'), calls === 3 ? '2' : '1');
    return JSON.stringify({totalHits:8,hits:[{id:125,user:'Sample',
      pageURL:'https://pixabay.com/videos/id-125/?key=' + encodeURIComponent(mockKey),
      videos:{large:{url:'https://cdn.pixabay.com/video/?key=' + mockKey}}}]});
  };
  const config = {env, cacheDir, send};
  const first = await search(pixabay, config);
  assert.equal(first.items[0].status,'candidate');
  assert.equal(first.nextPage,2);
  const [file] = readdirSync(cacheDir);
  const path = join(cacheDir, file);
  const data = readFileSync(path,'utf8');
  assert.doesNotMatch(data, /secret|key=|cdn\.pixabay/);
  const cache = JSON.parse(data);
  cache.saved -= 86300000;
  writeFileSync(path, JSON.stringify(cache));
  assert.deepEqual(await search(pixabay, config), first);
  await assert.rejects(search(pixabay, {...config,env:{}}), /PIXABAY_API_KEY/);
  assert.equal(calls,1);
  cache.saved -= 100000;
  writeFileSync(path, JSON.stringify(cache));
  await search(pixabay, config);
  const second = await search({...pixabay,page:2}, config);
  assert.equal(calls,3);
  assert.equal(second.nextPage,null);
});

test('Yönlendirme, hata, yansıtılan anahtar ve bozuk yanıtta adres sızmaz', async t => {
  const cacheDir = temp(t);
  const safe = error => !/secret|key=|https?:/i.test(String(error.stack));
  for (const send of [url => {throw Error(url.href);}, () => 'not JSON',
    () => JSON.stringify({hits:[{id:125,user:mockKey,pageURL:'https://pixabay.com/videos/id-125/'}]})]) {
    await assert.rejects(search(pixabay,{env,cacheDir,send}),safe);
  }
  assert.deepEqual(readdirSync(cacheDir),[]);
  const original = https.get;
  let calls = 0;
  try {
    https.get = (url, opts, callback) => {
      calls++;
      const req = new EventEmitter();
      queueMicrotask(() => callback({statusCode:302, headers:{location:'https://example.org/?key=' + mockKey},
        destroy() { req.emit('close'); }}));
      return req;
    };
    syncBuiltinESMExports();
    await assert.rejects(search(pixabay,{env,cacheDir}),safe);
    assert.equal(calls,1);
  } finally {
    https.get = original;
    syncBuiltinESMExports();
  }
});

test('Tek doğrulanmış dosya · başka sahne revizyonu, taşıma ve kaldırma', t => {
  const dir = temp(t);
  const files = join(dir,'assets');
  mkdirSync(files);
  const item = candidate('commons', flower());
  writeFileSync(join(files,'clip.mp4'),'fixture');
  const results = join(files,'results.json');
  const args = [dir,'results.json',item.assetId,'2','clip.mp4','--changes','5–7 sn kesit'];
  writeFileSync(results,JSON.stringify({provider:'commons',items:[item]}));
  assert.throws(() => select(args));
  const plan = select([...args,'--verified']);
  const content = JSON.parse(readFileSync(join(files,plan),'utf8'))[2];
  const clip = {id:2,first:48,last:95,content,assetHash:content.source.sha256};
  const original = credits([clip]);
  assert.equal(original[0].sceneId,2);
  assert.equal(original[0].changes,'5–7 sn kesit');
  assert.equal(original[0].licenseUrl,licenseUrl);
  assert.deepEqual(credits([{id:1,zoom:1.1},clip]),original);
  assert.equal(credits([{...clip,id:3}])[0].sceneId,3);
  assert.deepEqual(credits([{id:2}]),[]);
  assert.throws(() => credits([{...clip,assetHash:'0'.repeat(64)}]));
  writeFileSync(results, JSON.stringify({provider:'commons',items:[{...item,status:'review-only'}]}));
  assert.throws(() => select([...args,'--verified']),/doğrulaması/);
});

// Dosyaları indirme veya üretme. Varsa yerel kabul işinin gerçek sürümlerini denetle.
if (process.env.VSC_FLOWER_JOB) test('Yerel çiçek kesiti · gerçek v1, v2 ve v3 kayıtları', () => {
  const dir = process.env.VSC_FLOWER_JOB;
  const [a,b,c] = [1,2,3].map(i => {
    const manifest = JSON.parse(readFileSync(join(dir,'v'+i+'.json'),'utf8'));
    assert.equal(hash(join(dir,'v'+i+'.mp4')),manifest.outputHash);
    assert.deepEqual(manifest.credits,credits(manifest.scenes));
    return manifest;
  });
  assert.deepEqual(a.rendered,[1,2,3]);
  assert.deepEqual(b.rendered,[1]);
  assert.deepEqual(c.rendered,[2]);
  assert.equal(a.credits.length,1);
  const [credit] = a.credits;
  assert.equal(credit.sceneId,2);
  assert.equal(credit.assetId,'commons:48785776');
  assert.equal(credit.creator,'Ajith Samuel');
  assert.equal(credit.license,'CC BY 3.0');
  assert.equal(credit.licenseUrl,licenseUrl);
  assert.equal(credit.sourcePage,page);
  assert.match(credit.changes,/kesit/i);
  assert.equal(credit.fit,'contain');
  assert.equal(credit.frames,48);
  assert.equal(a.scenes[1].sha256,b.scenes[1].sha256);
  assert.deepEqual(a.credits,b.credits);
  assert.deepEqual(c.credits,[]);
});
