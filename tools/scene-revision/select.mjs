import {readFileSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {parseArgs} from 'node:util';
import {asset, hash} from './content.mjs';
import {verifySource} from './rights.mjs';

// Yalnızca yerel, elle kontrol edilmiş bir dosya için yeni plan yaz.
export function select(args) {
  const {positionals, values} = parseArgs({args, allowPositionals: true, options: {
    verified: {type: 'boolean'}, changes: {type: 'string'}, fit: {type: 'string', default: 'contain'},
  }});
  const [job, results, id, scene, path] = positionals;
  if (positionals.length !== 5 || !values.verified || !/^[123]$/.test(scene) ||
      /^[/\\]{2}/.test(job) || !['contain','cover'].includes(values.fit)) throw Error('Seçimi ve doğrulamayı kontrol edin.');
  const dir = resolve(job);
  const data = JSON.parse(readFileSync(asset(dir, results, '.json'), 'utf8').replace(/^\uFEFF/, ''));
  const matches = data.items.filter(item => item.assetId === id && item.provider === data.provider);
  if (matches.length !== 1) throw Error('Tek bir kaynak seçin.');
  const sha256 = hash(asset(dir, path, '.mp4'));
  const source = verifySource({...matches[0], changes: values.changes, verified: true, sha256}, sha256);
  const plan = {[scene]: {type: 'clip', path, fit: values.fit, source}};
  const name = 'selection-' + scene + '-' + sha256.slice(0, 12) + '.json';
  writeFileSync(join(dir, 'assets', name), JSON.stringify(plan, null, 2) + '\n', {flag: 'wx'});
  return name;
}

if (import.meta.main) {
  try { console.log(select(process.argv.slice(2))); }
  catch {
    console.error('Seçim reddedildi. Yerel yolları, benzersiz adayı, hak doğrulamasını, değişiklik notunu ve mevcut planı kontrol edin.');
    process.exitCode = 1;
  }
}
