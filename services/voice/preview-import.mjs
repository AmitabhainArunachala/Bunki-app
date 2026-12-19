/**
 * The repository's own voice in front of any Node preview server (VOICE.NOPAIR): it replaces the
 * Mac-only stand-in (pairing script and all) with the route the app's code now asks for.
 *
 *   FAL_KEY=… node --import <repo>/services/voice/preview-import.mjs serve.mjs --root <site> --port <n> …
 *
 * It wraps the request handler the server gives to http.createServer: `/v1/…` and
 * `/api/voice-route.json` are the voice's (services/voice/node.mjs), everything else goes on to the
 * server byte for byte. Nothing is put into the pages: the app needs no pairing. Only requests to
 * 127.0.0.1:<port> or localhost:<port> are answered. The key is read from this process's
 * environment, held here only, and never logged.
 */
/* global process, console */
import http from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { voiceFromEnvironment } from './node.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : '';
};
const port = arg('--port');
if (!/^\d+$/.test(port)) {
  console.error('preview-import.mjs: the server command line needs --port <n>');
  process.exit(2);
}
const voice = voiceFromEnvironment(process.env, {
  hosts: new Set([`127.0.0.1:${port}`, `localhost:${port}`]),
});

const wrapped = new WeakSet();
const createServer = http.createServer;
http.createServer = function createServerWithVoice(...args) {
  const at = args.findIndex((value) => typeof value === 'function');
  if (at >= 0 && !wrapped.has(args[at])) {
    const inner = args[at];
    const outer = function onRequest(req, res) {
      if (voice.handles(req)) {
        return voice.serve(req, res).catch(() => {
          try {
            res.writeHead(500);
            res.end();
          } catch {
            /* closed */
          }
        });
      }
      return inner.call(this, req, res);
    };
    wrapped.add(outer);
    args[at] = outer;
  }
  const server = createServer.apply(this, args);
  for (const listener of server.listeners('request')) wrapped.add(listener);
  return server;
};
syncBuiltinESMExports();
console.log(
  `${new Date().toISOString()} voice: /v1/audio/speak on port ${port}; key ${voice.keyLoaded ? 'loaded' : 'MISSING (kept clips only)'}; no pairing; no spending cap; loop guard 120 new clips a minute`,
);
