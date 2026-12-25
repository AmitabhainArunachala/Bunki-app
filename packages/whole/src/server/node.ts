import { STATUS, type Answered, type Asked, type Send, type Shelf } from './types';

/* The few shapes of Node this file needs, declared here so that the rest of the package stays free of Node's types. */
interface Incoming {
  url?: string;
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  socket: { remoteAddress?: string };
  on(event: 'data', listener: (chunk: Uint8Array) => void): void;
  on(event: 'end', listener: () => void): void;
}
interface Outgoing {
  writeHead(status: number, headers: Record<string, string>): void;
  end(text: string): void;
}
interface NodeServer {
  listen(port: number, host: string, done: () => void): void;
  address(): { port: number } | string | null;
  close(done: () => void): void;
}
interface NodeHttp {
  createServer(handler: (request: Incoming, response: Outgoing) => void): NodeServer;
}
interface NodeFs {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
  appendFileSync(path: string, text: string): void;
  rmSync(path: string, options: { force: boolean }): void;
  mkdirSync(path: string, options: { recursive: boolean }): void;
}

const load = async <T>(name: string): Promise<T> => (await import(/* @vite-ignore */ name)) as T;

export const LOCAL = '127.0.0.1';
const MAX_BODY = 1024 * 1024;
const local = (address: string | undefined): boolean =>
  address === LOCAL || address === `::ffff:${LOCAL}`;
const header = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** Puts the door on 127.0.0.1 and nowhere else. There is no host to choose. */
export async function listenLocal(
  door: Send,
  port = 0,
): Promise<{ url: string; close: () => Promise<void> }> {
  const http = await load<NodeHttp>('node:http');
  const server = http.createServer((request, response) => {
    const answer = (answered: Answered): void => {
      response.writeHead(answered.status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(answered.body));
    };
    if (!local(request.socket.remoteAddress)) {
      return answer({ status: STATUS['not-local'], body: { why: 'not-local' } });
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
    });
    request.on('end', () => {
      if (size > MAX_BODY)
        return answer({ status: STATUS['too-large'], body: { why: 'too-large' } });
      const bytes = new Uint8Array(size);
      let at = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, at);
        at += chunk.length;
      }
      let body: unknown;
      try {
        body = JSON.parse(new TextDecoder().decode(bytes) || 'null');
      } catch {
        return answer({ status: STATUS.changed, body: { why: 'changed' } });
      }
      const asked: Asked = { path: request.url ?? '/', body };
      const key = header(request.headers['x-key']);
      const engine = header(request.headers['x-engine']);
      if (key !== undefined) asked.key = key;
      if (engine !== undefined) asked.engine = engine;
      door(asked).then(answer, () => answer({ status: 500, body: { why: 'broke' } }));
    });
  });
  await new Promise<void>((done) => server.listen(port, LOCAL, done));
  const address = server.address();
  const bound = typeof address === 'object' && address !== null ? address.port : port;
  return {
    url: `http://${LOCAL}:${bound}`,
    close: () => new Promise<void>((done) => server.close(done)),
  };
}

/** The client's way to a server on this machine. Any other address is refused before a byte leaves. */
export function httpSend(url: string): Send {
  if (new URL(url).hostname !== LOCAL) throw new Error(`only ${LOCAL} is served`);
  return async (asked: Asked): Promise<Answered> => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (asked.key !== undefined) headers['x-key'] = asked.key;
    if (asked.engine !== undefined) headers['x-engine'] = asked.engine;
    const response = await fetch(url + asked.path, {
      method: 'POST',
      headers,
      body: JSON.stringify(asked.body ?? null),
    });
    return { status: response.status, body: (await response.json()) as unknown };
  };
}

/** One file per learner, one line per thing kept. Lines are added, never changed. */
export async function fileShelves(folder: string): Promise<(learner: string) => Shelf> {
  const fs = await load<NodeFs>('node:fs');
  fs.mkdirSync(folder, { recursive: true });
  return (learner: string): Shelf => {
    const path = `${folder}/${learner}.jsonl`;
    return {
      lines: () =>
        fs.existsSync(path) ? fs.readFileSync(path, 'utf8').split('\n').filter(Boolean) : [],
      add: (line) => fs.appendFileSync(path, `${line}\n`),
      clear: () => fs.rmSync(path, { force: true }),
    };
  };
}
