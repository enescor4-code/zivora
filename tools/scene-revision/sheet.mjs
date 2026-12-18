import {binaries} from '../runtime.mjs';
import {hash} from './content.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {localFile} from './planner.mjs';
import original from './scenes.json' with {type: 'json'};

export function sampleFrames(scenes) {
  let count = 0;
  for (const {first, last} of scenes) {
    if (first !== count || !Number.isSafeInteger(last) || last < first) throw Error('Kesintisiz kare planı gerekli.');
    count = last + 1;
  }
  if (count < 12) throw Error('En az 12 farklı kare gerekli.');
  const selected = new Set([0, count - 1]);
  const cuts = scenes.slice(1).map(s => s.first);
  const slots = Math.min(cuts.length, 5);
  for (let i = 0; i < slots; i++) {
    const cut = cuts[Math.round(i * (cuts.length - 1) / Math.max(1, slots - 1))];
    selected.add(cut - 1);
    selected.add(cut);
  }
  const sorted = () => [...selected].sort((a, b) => a - b);
  while (selected.size < 12) {
    const frames = sorted();
    let widest = 1;
    for (let i = 2; i < frames.length; i++) {
      if (frames[i] - frames[i - 1] > frames[widest] - frames[widest - 1]) widest = i;
    }
    selected.add(Math.floor((frames[widest] + frames[widest - 1]) / 2));
  }
  return sorted();
}

function sheet(manifest, output) {
  const file = localFile(manifest, '.json');
  const video = file.slice(0, -5) + '.mp4';
  const {scenes, outputHash, fps = original.fps} = JSON.parse(readFileSync(file, 'utf8'));
  if (hash(video) !== outputHash || fps !== original.fps) {
    throw Error('Video veya kare hızı kayıtla uyuşmuyor.');
  }
  const {ffmpeg, ffprobe} = binaries();
  const frames = sampleFrames(scenes);
  const count = execFileSync(ffprobe, ['-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov',
    '-select_streams', 'v:0', '-show_entries', 'stream=nb_frames', '-of', 'csv=p=0', video],
  {encoding: 'utf8', windowsHide: true});
  if (Number(count) !== frames.at(-1) + 1) throw Error('Kare sayısı kayıtla uyuşmuyor.');
  const font = (process.env.SystemRoot ?? 'C:/Windows').replaceAll('\\', '/').replace(':', '\\:') + '/Fonts/arial.ttf';
  const filters = [
    "select='" + frames.map(n => 'eq(n,' + n + ')').join('+') + "'",
    'scale=320:180:force_original_aspect_ratio=decrease:force_divisible_by=2',
    'pad=320:210:(ow-iw)/2:(180-ih)/2:color=0x08101C',
    ...frames.map((frame, i) => "drawtext=fontfile='" + font + "':fontsize=15:fontcolor=white:" +
      "x=10:y=188:enable='eq(n," + i + ")':text='" + (frame / fps).toFixed(3) + " s     /     #" + frame + "'"),
    'tile=4x3:padding=4:margin=4:color=0x243247',
  ];
  const png = execFileSync(ffmpeg, ['-v', 'error', '-xerror', '-nostdin', '-protocol_whitelist', 'file',
    '-f', 'mov', '-i', video, '-map', '0:v:0', '-vf', filters.join(','), '-frames:v', '1',
    '-c:v', 'png', '-f', 'image2pipe', 'pipe:1'], {windowsHide: true, maxBuffer: 6 * 1024 * 1024});
  if (!png.length) throw Error('Kareler okunamadı.');
  writeFileSync(localFile(output, '.png'), png, {flag: 'wx'});
  console.log('Kareler · ' + frames.join(', '));
}

if (import.meta.main) {
  try {
    sheet(...process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
