import {spawnSync} from 'node:child_process';
import {lstatSync} from 'node:fs';
import {isAbsolute, join, parse, resolve, sep} from 'node:path';
import {binaries} from '../runtime.mjs';

class Problem extends Error {}
const packetLimit = 200_000;

function local(name) {
  if (!name || /^[\\/]{2}/.test(name) || name.replace(/^[a-z]:[\\/]/i, '').includes(':')) {
    throw new Problem('invalid_input');
  }
  const path = resolve(name);
  if (/^[\\/]{2}/.test(path)) throw new Problem('invalid_input');
  let part = parse(path).root;
  for (const item of path.slice(part.length).split(sep)) {
    part = join(part, item);
    const stat = lstatSync(part, {throwIfNoEntry: false});
    if (!(part === path ? stat?.isFile() : stat?.isDirectory())) throw new Problem('invalid_input');
  }
  return path;
}

function probe(file, fields, ...options) {
  const {ffprobe} = binaries(undefined, {ZIVORA_FFPROBE: process.env.ZIVORA_FFPROBE});
  const result = spawnSync(ffprobe, ['-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov',
    '-enable_drefs', '0', ...options, '-show_entries', fields, '-of', 'json=compact=1', file],
    {windowsHide: true, encoding: 'utf8', timeout: 30_000, maxBuffer: 40 * 1024 ** 2});
  if (result.error?.code === 'ENOBUFS') throw new Problem('output_limit');
  if (result.error?.code === 'ETIMEDOUT') throw new Problem('timeout');
  if (result.error) throw new Problem('probe_unavailable');
  // ffprobe bazı okuma hatalarında da sıfır döndürür.
  if (result.status !== 0 || result.stderr) throw new Problem('invalid_input');
  return JSON.parse(result.stdout);
}

function inspect(file) {
  const {streams, format} = probe(file, 'stream=codec_type,time_base:stream_disposition=attached_pic:format=duration');
  if (!streams.some(s => s.codec_type === 'video' && !s.disposition.attached_pic) ||
      !/^\d+\.\d{6}$/.test(format.duration) || !(Number(format.duration) > 0)) throw new Problem('invalid_input');
  if (Number(format.duration) > 3600) throw new Problem('duration_limit');
  const info = {file, duration: format.duration};
  for (const kind of ['audio', 'subtitle']) {
    const tracks = streams.filter(s => s.codec_type === kind);
    if (tracks.length > 1) throw new Problem('multiple_' + kind);
    info[kind] = tracks[0];
  }
  return info;
}

function packets(info, kind) {
  if (!info[kind]) return [];
  const {packets: rows} = probe(info.file, 'packet=pts,dts,duration,data_hash:packet_side_data=',
    '-select_streams', kind[0], '-read_intervals', '%+#' + (packetLimit + 1), '-show_data_hash', 'sha256');
  if (rows.length > packetLimit) throw new Problem('packet_limit');
  if (!rows.length || !/^[1-9]\d*\/[1-9]\d*$/.test(info[kind].time_base) ||
      rows.some(p => !/^SHA256:[\da-f]{64}$/i.test(p.data_hash) ||
        ![p.pts, p.dts, p.duration].every(Number.isSafeInteger))) throw new Problem('invalid_packets');
  return rows;
}

function compare(before, after, kind) {
  const a = packets(before, kind);
  const b = packets(after, kind);
  const counts = [a.length, b.length];
  if (!a.length || !b.length) {
    return {counts, status: a.length ? 'removed' : b.length ? 'added' : 'absent'};
  }
  if (a.length !== b.length) return {counts, status: 'count_changed'};
  // Farklı zaman tabanlarında aynı anı yuvarlamadan karşılaştır.
  const [an, ad] = before[kind].time_base.split('/').map(BigInt);
  const [bn, bd] = after[kind].time_base.split('/').map(BigInt);
  const payload = a.every((p, i) => p.data_hash === b[i].data_hash);
  const timing = a.every((p, i) => ['pts', 'dts', 'duration'].every(
    key => BigInt(p[key]) * an * bd === BigInt(b[i][key]) * bn * ad));
  const status = payload ? (timing ? 'matched' : 'timing') : (timing ? 'payload' : 'payload_and_timing');
  return {counts, status};
}

try {
  delete process.env.FFREPORT;
  const args = process.argv.slice(2);
  if (args.length !== 2 || args.some(name => !/\.mp4$/i.test(name))) throw new Problem('invalid_input');
  const files = args.map(local);
  const tool = process.env.ZIVORA_FFPROBE;
  if (tool) {
    try {
      if (!isAbsolute(tool) || !/^ffprobe(?:\.exe)?$/i.test(parse(tool).base)) throw new Problem('probe_unavailable');
      local(tool);
    } catch {
      throw new Problem('probe_unavailable');
    }
  }
  const [before, after] = files.map(inspect);
  const audio = compare(before, after, 'audio');
  const subtitle = compare(before, after, 'subtitle');
  const duration = before.duration === after.duration ? 'matched' : 'changed';
  const states = [audio.status, subtitle.status];
  const ok = duration === 'matched' && states.includes('matched') &&
    states.every(s => s === 'matched' || s === 'absent');
  console.log(JSON.stringify({audio, subtitle, duration}));
  process.exitCode = ok ? 0 : 1;
} catch (error) {
  console.log(JSON.stringify({error: error instanceof Problem ? error.message : 'invalid_input'}));
  process.exitCode = 2;
}
