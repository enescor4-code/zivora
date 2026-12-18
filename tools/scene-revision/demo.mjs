import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join, resolve} from 'node:path';
import {media, local} from './media.mjs';

if (process.argv.length !== 3) throw Error('Kullanım: node demo.mjs <remotion-local>');
const root = resolve(process.argv[2]);
const {render, ffmpeg} = media(root);
const out = local('./out');
mkdirSync(out, {recursive: true});
const dir = mkdtempSync(join(out, 'demo-'));
const assets = join(dir, 'assets');
mkdirSync(assets);
console.log('İş klasörü · ' + dir);
render('summit.jsx', 'Summit', join(assets, 'silent.mp4'));
ffmpeg(assets, '-i', 'silent.mp4', '-f', 'lavfi', '-i', 'sine=frequency=880:sample_rate=48000:duration=3',
  '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', 'dağ yolu.mp4');
const scenes = {
  1: {type: 'chapter', kicker: 'GÜNEŞİN İZİ   /   01', title: 'İlk ışık', startFrame: 0, endFrame: 38},
  2: {type: 'clip', path: 'dağ yolu.mp4', startFrame: 12, fit: 'cover'},
  3: {type: 'diagram', title: 'Güneşin yolu', labels: ['Şafak', 'Öğle', 'Gün batımı'],
    palette: ['#102636', '#fff2ce', '#ff8651'], startFrame: 1, endFrame: 39},
};
writeFileSync(join(assets, 'demo.json'), JSON.stringify(scenes, null, 2) + '\n', {flag: 'wx'});
execFileSync(process.execPath, [local('pilot.mjs'), root, dir, '--content', 'demo.json'],
  {windowsHide: true, stdio: 'inherit'});
