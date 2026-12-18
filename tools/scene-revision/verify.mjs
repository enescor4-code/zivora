import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

export function checks(root, dir) {
  const bin = join(root, 'node_modules', '@remotion', 'compositor-win32-x64-msvc');
  const probe = (name, stream, fields, ...args) => JSON.parse(execFileSync(join(bin, 'ffprobe.exe'),
    ['-v', 'error', '-select_streams', stream, ...args, '-show_entries', fields, '-of', 'json', join(dir, name)],
    {windowsHide: true}));
  function packets(name, stream) {
    return probe(name, stream, 'packet=pts_time,dts_time,duration_time,data_hash',
      '-show_packets', '-show_data_hash', 'sha256').packets;
  }
  function frames(name, count) {
    const {frames, streams: [video]} = probe(name, 'V:0',
      'stream=width,height,r_frame_rate,duration:frame=pts_time,duration_time', '-show_frames');
    assert.equal(video.r_frame_rate, '24/1');
    assert.equal(+video.duration, count / 24);
    assert.equal(frames.length, count);
    // Bu FFmpeg derlemesinde framehash yok. Çözülmüş YUV karelerini ayrı ayrı özetle.
    const size = video.width * video.height * 3 / 2;
    const raw = execFileSync(join(bin, 'ffmpeg.exe'), ['-v', 'error', '-xerror', '-nostdin', '-i', join(dir, name),
      '-map', '0:v:0', '-fps_mode', 'passthrough', '-c:v', 'rawvideo', '-pix_fmt', 'yuv420p', '-f', 'image2pipe', '-'],
      {windowsHide: true, maxBuffer: size * (count+1)});
    assert.equal(raw.length, size * count);
    return frames.map((frame, i) => {
      assert.equal(Number(frame.pts_time), Number((i/24).toFixed(6)), name);
      assert.equal(Number(frame.duration_time), 0.041667, name);
      return createHash('sha256').update(raw.subarray(i*size, (i+1)*size)).digest('hex');
    });
  }
  return {frames, packets, probe};
}
