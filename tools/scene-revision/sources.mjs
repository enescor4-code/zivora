import {createHash} from 'node:crypto';
import {get} from 'node:https';
import {mkdirSync, readFileSync, writeFileSync, unlinkSync, renameSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {candidate} from './rights.mjs';

const sites = {
  commons: ['https://commons.wikimedia.org/w/api.php', 'https://commons.wikimedia.org/'],
  pexels: ['https://api.pexels.com/v1/videos/search', 'https://www.pexels.com/', 'PEXELS_API_KEY'],
  pixabay: ['https://pixabay.com/api/videos/', 'https://pixabay.com/', 'PIXABAY_API_KEY'],
};
const words = new Set(('flower flowers blooming time lapse nature mountain mountains forest trees river lake ocean waves water ' +
  'clouds sky rain snow sunrise sunset night city traffic road train sea beach birds wind desert waterfall stars ' +
  'çiçek doğa dağ orman deniz dalga bulut yağmur kar şehir yol tren güneş gökyüzü nehir göl kuş').split(' '));
const count = 5;
const day = 86400000;
const maxBytes = 1024 * 1024;

function request(url, headers) {
  return new Promise((resolve, reject) => {
    // https.get yönlendirmeleri takip etmez. Hata gövdesini veya konumu döndürme.
    const req = get(url, {headers, agent: false}, res => {
      if (res.statusCode !== 200 || !/^application\/json\b/i.test(res.headers['content-type'] ?? '')) {
        reject(Error(String(res.statusCode)));
        res.destroy();
        return;
      }
      const chunks = [];
      let size = 0;
      res.on('error', reject);
      res.on('data', chunk => {
        size += chunk.length;
        if (size > maxBytes) res.destroy(Error());
        else chunks.push(chunk);
      });
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    });
    const timer = setTimeout(() => req.destroy(Error()), 15000);
    req.on('close', () => clearTimeout(timer));
    req.on('error', reject);
  });
}

// Anahtar ve ham yanıt diske yazılmaz. Aynı sorgunun eşzamanlı kopyasını gönderme.
async function cached(dir, name, load) {
  mkdirSync(dir, {recursive: true, mode: 0o700});
  const path = join(dir, name + '.json');
  const lock = path + '.lock';
  writeFileSync(lock, '', {flag: 'wx', mode: 0o600});
  let moved = false;
  try {
    try {
      const {saved, result} = JSON.parse(readFileSync(path, 'utf8'));
      if (!Number.isSafeInteger(saved) || !Array.isArray(result.items)) throw Error();
      if (Date.now() - saved < day) return result;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const result = await load();
    writeFileSync(lock, JSON.stringify({saved: Date.now(), result}), {mode: 0o600});
    renameSync(lock, path);
    moved = true;
    return result;
  } finally {
    if (!moved) unlinkSync(lock);
  }
}

function normalize(provider, data, page) {
  const commons = provider === 'commons';
  const rows = commons ? data.query?.pages ?? (data.batchcomplete ? [] : null)
    : provider === 'pexels' ? data.videos : data.hits;
  if (data.error || data.warnings || !Array.isArray(rows) || rows.length > count) throw Error();
  const total = provider === 'pexels' ? data.total_results : data.totalHits;
  const more = commons ? data.continue?.gsroffset === page * count : total > page * count;
  return {provider, link: sites[provider][1], page, nextPage: more && page < 5 ? page + 1 : null,
    items: rows.map(row => candidate(provider, row))};
}

export async function search({provider, query, page = 1, approved = false},
  {env = process.env, send = request, cacheDir = join(homedir(), '.video-skill-creator', 'pixabay')} = {}) {
  if (typeof provider !== 'string' || !Object.hasOwn(sites, provider) || approved !== true || typeof query !== 'string' ||
      query.length > 60 || query.split(' ').length > 5 || !query.split(' ').every(w => words.has(w)) ||
      !Number.isInteger(page) || page < 1 || page > 5) {
    throw Error('Tek sağlayıcı, onaylı genel sözcükler ve 1–5 arası sayfa gerekli.');
  }
  const [endpoint, , variable] = sites[provider];
  const key = variable ? env[variable]?.trim() : '';
  if (variable && !key) throw Error(variable + ' değerini yerel güvenli ortamda ayarlayın. Sohbete veya dosyaya yazmayın.');
  if (variable && (env.NODE_DEBUG || env.NODE_DEBUG_NATIVE)) throw Error('Ağ hata ayıklamasını kapatın.');
  const url = new URL(endpoint);
  const headers = {Accept: 'application/json', 'User-Agent': 'VideoSkillCreator/1.0 (interactive local video source review) Node.js/' + process.versions.node};
  if (provider === 'commons') {
    const contact = env.VSC_COMMONS_CONTACT;
    if (contact && /^https:\/\/[a-z0-9.-]+\/[a-z0-9_/-]*$/i.test(contact)) {
      headers['User-Agent'] = 'VideoSkillCreator/1.0 (' + contact + ') Node.js/' + process.versions.node;
    }
    url.search = new URLSearchParams({action: 'query', format: 'json', formatversion: '2', generator: 'search',
      gsrnamespace: '6', gsrsearch: query + ' filetype:video', gsrlimit: count, gsroffset: (page - 1) * count,
      prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiextmetadatalanguage: 'en',
      iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|Attribution|Restrictions|License|UsageTerms|Permission|Copyrighted|AttributionRequired'});
  } else if (provider === 'pexels') {
    url.search = new URLSearchParams({query, page, per_page: count});
    headers.Authorization = key;
  } else {
    url.search = new URLSearchParams({q: query, page, per_page: count, safesearch: 'true'});
  }
  try {
    const name = createHash('sha256').update(url.href).digest('hex');
    const checked = result => {
      const json = JSON.stringify(result);
      if (key && [key, encodeURIComponent(key), new URLSearchParams({key}).toString().slice(4)]
        .some(value => json.includes(value))) throw Error();
      return result;
    };
    const load = async () => {
      if (provider === 'pixabay') url.searchParams.set('key', key);
      const body = await send(url, headers);
      return checked(normalize(provider, JSON.parse(body), page));
    };
    return provider === 'pixabay' ? checked(await cached(cacheDir, name, load)) : await load();
  } catch (error) {
    throw Error(error.message === '429' ? 'İstek sınırına ulaşıldı. Bekleyin.'
      : 'Kaynak yanıtı veya önbellek kullanılamadı. Yönlendirme ve otomatik tekrar kapalı.');
  }
}

if (import.meta.main) {
  let options;
  try {
    const {values, positionals} = parseArgs({allowPositionals: true, options: {
      'public-query': {type: 'boolean'}, page: {type: 'string'}, save: {type: 'string'},
    }});
    if (positionals.length !== 2) throw Error();
    if (values.save !== undefined && !/^[a-zA-Z0-9_-]+\.json$/.test(values.save)) throw Error();
    options = {provider: positionals[0], query: positionals[1], approved: values['public-query'], page: Number(values.page ?? 1), save: values.save};
  } catch {
    console.error('node sources.mjs commons "flower blooming" --public-query [--page 2]');
    process.exitCode = 1;
  }
  if (options) {
    try {
      const output = JSON.stringify(await search(options), null, 2);
      console.log(output);
      if (options.save) writeFileSync(options.save, output + '\n', {flag: 'wx'});
    }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
