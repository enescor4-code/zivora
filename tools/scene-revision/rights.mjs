const stock = {
  pexels: ['Pexels License', 'https://www.pexels.com/license/'],
  pixabay: ['Pixabay Content License', 'https://pixabay.com/service/license-summary/'],
};

function plain(value) {
  if (typeof value !== 'string') return '';
  const s = value.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
  return s.length <= 300 && !/[\p{C}<>@]|https?:|(?:key|token)=/iu.test(s) ? s : '';
}

function pageFor(provider, url, id) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return '';
    const path = u.pathname;
    const valid = provider === 'commons'
      ? u.hostname === 'commons.wikimedia.org' && /^\/wiki\/File:[^/]+$/i.test(path)
      : provider === 'pexels'
        ? u.hostname === 'www.pexels.com' && /^\/video\/[\w-]+\/?$/.test(path)
        : provider === 'pixabay' && u.hostname === 'pixabay.com' && /^\/videos\/[\w-]+\/?$/.test(path);
    if (!valid || (provider !== 'commons' && path.match(/(?:-|\/)(\d+)\/?$/)?.[1] !== id)) return '';
    return u.origin + path;
  } catch {
    return '';
  }
}

function rightsMatch({provider, assetId, sourcePage, creator, license, licenseUrl, attribution}) {
  const id = typeof assetId === 'string' && assetId.split(':')[1];
  if (!/^[1-9]\d*$/.test(id) || assetId !== provider + ':' + id ||
      !sourcePage || pageFor(provider, sourcePage, id) !== sourcePage ||
      !creator || plain(creator) !== creator || /^(unknown( author)?|anonymous|n\/a|bilinmiyor|[-?]+)$/i.test(creator) ||
      !attribution || plain(attribution) !== attribution) return false;
  if (provider !== 'commons') return stock[provider]?.[0] === license && stock[provider]?.[1] === licenseUrl;
  const version = /^CC BY (1\.0|2\.0|2\.5|3\.0|4\.0)$/.exec(license)?.[1];
  return version ? licenseUrl === 'https://creativecommons.org/licenses/by/' + version + '/'
    : license === 'CC0 1.0' && licenseUrl === 'https://creativecommons.org/publicdomain/zero/1.0/';
}

// API verisi bir seçim veya kullanım izni değildir.
export function candidate(provider, item) {
  const info = item.imageinfo?.[0];
  const meta = info?.extmetadata;
  const field = name => plain(meta?.[name]?.value);
  const commons = provider === 'commons';
  const rawId = commons ? item.pageid : item.id;
  const id = Number.isSafeInteger(rawId) && rawId > 0 ? String(rawId) : '';
  const creator = commons ? field('Artist') : plain(provider === 'pexels' ? item.user?.name : item.user);
  const sourcePage = pageFor(provider, commons ? info?.descriptionurl : provider === 'pixabay' ? item.pageURL : item.url, id);
  const license = commons ? field('LicenseShortName') : stock[provider][0];
  const raw = meta?.LicenseUrl?.value;
  const licenseUrl = commons ? (typeof raw === 'string' && /^https?:\/\/creativecommons\.org\/[a-z/-]+[\d.]+\/?$/.test(raw)
    ? raw.replace(/^http:/, 'https:').replace(/\/?$/, '/') : '') : stock[provider][1];
  const attribution = field('Attribution') || creator;
  const result = {provider, assetId: provider + ':' + id, sourcePage, creator, license, licenseUrl, attribution};
  const code = field('License').toLowerCase();
  const expected = license === 'CC0 1.0' ? 'cc0' : license.toLowerCase().replaceAll(' ', '-');
  const terms = field('UsageTerms');
  const version = /\b\d\.\d\b/.exec(terms)?.[0];
  const uncertain = commons && (!info?.mime?.startsWith('video/') || meta?.Restrictions?.value ||
    (meta?.License?.value && code !== expected) || (version && !license.endsWith(version)) ||
    (meta?.Attribution?.value && !field('Attribution')) ||
    /non.?commercial|no.?deriv|share.?alike|fair use|all rights reserved|editorial only|\b(?:nc|nd|sa)\b/i.test(
      [meta?.License?.value, meta?.UsageTerms?.value, meta?.Permission?.value].join(' ')) ||
    (license.startsWith('CC BY') && [meta?.Copyrighted?.value, meta?.AttributionRequired?.value].some(v => /^false$/i.test(v))) ||
    (license === 'CC0 1.0' && [meta?.Copyrighted?.value, meta?.AttributionRequired?.value].some(v => /^true$/i.test(v))));
  const restricted = item.restrictions || item.editorial_only ||
    (Object.hasOwn(item, 'license') && item.license !== license);
  return {...result, status: !uncertain && !restricted && rightsMatch(result) ? 'candidate' : 'review-only'};
}

export function verifySource(source, sha256) {
  const keys = ['provider','assetId','sourcePage','creator','license','licenseUrl','attribution','status','sha256','changes','verified'];
  if (!source || Object.keys(source).some(k => !keys.includes(k)) ||
      source.status !== 'candidate' || source.verified !== true || !rightsMatch(source) ||
      !source.changes || source.changes !== plain(source.changes) ||
      source.sha256 !== sha256 || !/^[a-f0-9]{64}$/.test(sha256)) {
    throw Error('Klip kaynağı, hak doğrulaması, değişiklik notu veya dosya özeti geçersiz.');
  }
  return source;
}

export function credits(scenes) {
  return scenes.filter(s => s.content?.type === 'clip' && s.content.source).map(s => {
    const {source, fit, startFrame} = s.content;
    const {status, verified, ...record} = verifySource(source, s.assetHash);
    return {sceneId: s.id, ...record, fit, startFrame, frames: s.last - s.first + 1};
  });
}
