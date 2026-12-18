import {existsSync, globSync, readFileSync} from 'node:fs';
import {isAbsolute, join} from 'node:path';

export function binaries(root, env = process.env, platform = process.platform) {
  // SRT ve kontrol görseli için kök verilmezse tam FFmpeg'i ortamdan veya PATH'ten seç.
  const bin = root && join(root, 'node_modules', '@remotion', 'compositor-win32-x64-msvc');
  function select(name) {
    const file = env['ZIVORA_' + name.toUpperCase()];
    if (file) {
      if (!isAbsolute(file) || !existsSync(file)) throw Error('ZIVORA_' + name.toUpperCase() + ': give a valid absolute tool path.');
      return file;
    }
    const bundled = bin && join(bin, name + '.exe');
    return platform === 'win32' && bundled && existsSync(bundled) ? bundled : name;
  }
  return {ffmpeg: select('ffmpeg'), ffprobe: select('ffprobe')};
}

export function runtime(root, env = process.env, platform = process.platform) {
  const cli = join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
  const manifest = join(root, 'node_modules', '@remotion', 'cli', 'package.json');
  if (!existsSync(manifest) || JSON.parse(readFileSync(manifest, 'utf8')).version !== '4.0.550') {
    throw Error('Install the pinned Remotion CLI 4.0.550 in the supplied runtime directory.');
  }
  const custom = env.ZIVORA_CHROME;
  if (custom) {
    if (!isAbsolute(custom) || !existsSync(custom)) throw Error('ZIVORA_CHROME: give the absolute path to the installed Google Chrome executable.');
    return {cli, browserArgs: ['--browser-executable=' + custom, '--chrome-mode=chrome-for-testing'], ...binaries(root, env, platform)};
  }
  const suffix = platform === 'win32' ? '.exe' : '';
  const [shell] = globSync('node_modules/.remotion/chrome-headless-shell/**/chrome-headless-shell' + suffix, {cwd: root});
  if (!shell) throw Error('No local Chrome Headless Shell. Run the pinned Remotion browser ensure, or set ZIVORA_CHROME to installed Google Chrome.');
  return {cli, browserArgs: ['--browser-executable=' + join(root, shell)], ...binaries(root, env, platform)};
}
