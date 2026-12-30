// node --import as-webkit.mjs …: every browser a check starts is Safari's engine instead of Chromium.
// REPO names the checkout whose playwright-core the check loads. The engine's own launch is kept as it is now, before
// tools/one-clock.mjs wraps it: wrapped twice, the page's clock is shifted twice and nothing is due.
import { createRequire } from 'node:module';
const pw = createRequire(`${process.env.REPO}/package.json`)('playwright-core');
const launch = pw.webkit.launch.bind(pw.webkit);
pw.chromium.launch = (options = {}) => {
  const { args: _args, channel: _channel, executablePath: _path, ...rest } = options;
  process.stderr.write('engine: webkit\n');
  return launch(rest);
};
