import {execFileSync} from 'node:child_process';
import {globSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const local = name => fileURLToPath(new URL(name, import.meta.url));

export function media(root) {
  const packages = join(root, 'node_modules', '@remotion');
  const cli = join(packages, 'cli');
  const bin = join(packages, 'compositor-win32-x64-msvc');
  const probe = join(bin, 'ffprobe.exe');
  const [browser] = globSync('node_modules/.remotion/chrome-headless-shell/*/win64/*/chrome-headless-shell.exe', {cwd: root});
  if (!browser || JSON.parse(readFileSync(join(cli, 'package.json'))).version !== '4.0.550') {
    throw Error('Yerel Remotion CLI 4.0.550 ve Chrome Headless Shell gerekli.');
  }
  function ffmpeg(cwd, ...args) {
    execFileSync(join(bin, 'ffmpeg.exe'), ['-v', 'error', '-xerror', '-nostdin', '-n', ...args],
      {cwd, windowsHide: true});
  }
  function render(entry, id, output, ...args) {
    execFileSync(process.execPath, [
      join(cli, 'remotion-cli.js'), 'render', local(entry), id, output,
      '--browser-executable=' + join(root, browser), '--codec=h264', '--muted', '--concurrency=1',
      '--overwrite=false', '--log=error', ...args,
    ], {cwd: root, windowsHide: true, stdio: 'inherit'});
  }
  return {ffmpeg, probe, render};
}
