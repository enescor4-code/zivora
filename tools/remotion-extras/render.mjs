import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runtime as remotionRuntime} from '../runtime.mjs';

if (process.argv.length !== 4) throw Error('Kullanım: node render.mjs <remotion-local> <remotion-extras>');
const [runtime, extras] = process.argv.slice(2).map(p => resolve(p));
const local = name => fileURLToPath(new URL(name, import.meta.url));
const modules = root => join(root, 'node_modules');
const manifest = (root, name) => JSON.parse(readFileSync(join(modules(root), name, 'package.json'), 'utf8'));
const version = '4.0.550';
assert.equal(manifest(runtime, '@remotion/cli').version, version);
for (const root of [runtime, extras]) {
  assert.equal(manifest(root, 'remotion').version, version);
  for (const pkg of ['react', 'react-dom']) assert.equal(manifest(root, pkg).version, '19.2.4');
}
const {cli, browserArgs, ffprobe} = remotionRuntime(runtime);
// Giriş dosyasını yalıt. CLI kendi React ve Remotion kopyalarını çözümler.
const source = readFileSync(local('demo.jsx'), 'utf8').replace(
  /from '(@remotion\/[a-z-]+|lucide-react)(\/wipe)?'/g, (_, pkg, sub) => {
    const info = manifest(extras, pkg);
    assert.equal(info.version, pkg === 'lucide-react' ? '1.94.0' : version, pkg);
    const entry = info.exports['.' + (sub || '')].import;
    return 'from ' + JSON.stringify(join(modules(extras), pkg, entry).replaceAll('\\', '/'));
  });
const base = local('../../.local');
mkdirSync(base, {recursive:true});
const dir = mkdtempSync(join(base, 'route-'));
const jsx = join(dir, 'demo.jsx');
const mp4 = join(dir, 'route.mp4');
writeFileSync(jsx, source, {flag:'wx'});
const run = (file, args) => execFileSync(process.execPath, [file, ...args],
  {cwd:runtime, windowsHide:true, stdio:'inherit'});
run(cli, [
  'render', jsx, 'StarRoute', mp4, '--codec=h264', '--concurrency=1', '--overwrite=false',
  ...browserArgs, '--log=error',
]);
run(local('../remotion-export/check.mjs'), [mp4, '--ffprobe', ffprobe,
  '--width','640','--height','360','--fps','24','--frames','72']);
const streams = JSON.parse(execFileSync(ffprobe,
  ['-v','error','-show_entries','stream=codec_type,r_frame_rate','-of','json',mp4])).streams;
assert.equal(streams.length, 1);
assert.equal(streams[0].codec_type, 'video');
assert.equal(streams[0].r_frame_rate, '24/1');
console.log(mp4);
