import {execFileSync} from 'node:child_process';
import {runtime} from '../runtime.mjs';
import {fileURLToPath} from 'node:url';

export const local = name => fileURLToPath(new URL(name, import.meta.url));

export function media(root) {
  const {cli, browserArgs, ffmpeg: encoder, ffprobe: probe} = runtime(root);
  function ffmpeg(cwd, ...args) {
    execFileSync(encoder, ['-v', 'error', '-xerror', '-nostdin', '-n', ...args],
      {cwd, windowsHide: true});
  }
  function render(entry, id, output, ...args) {
    execFileSync(process.execPath, [
      cli, 'render', local(entry), id, output,
      ...browserArgs, '--codec=h264', '--muted', '--concurrency=1',
      '--overwrite=false', '--log=error', ...args,
    ], {cwd: root, windowsHide: true, stdio: 'inherit'});
  }
  return {ffmpeg, probe, render};
}
