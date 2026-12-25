/** The one law of what may lean on what. It reads every file under a source folder and says what the plan refuses.
 *  An arrow only points inward; a room gets the core and the host's words and nothing else; a room and the mind never see
 *  the record or the study engine's storage; only `parts` and the shell wire things together; what lies behind the host
 *  knows no room and no screen; a room looks at no clock. What a room has to do is the other half, in room-law.ts. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

/** 0 the core, 1 the host, 2 the rooms and what else stands outside, 3 the parts wired for one learner, 4 the shell. */
export const RINGS: Readonly<Record<string, number>> = {
  core: 0,
  record: 0,
  study: 0,
  standing: 0,
  words: 0,
  host: 1,
  player: 1,
  outside: 1,
  desk: 1,
  rooms: 2,
  mind: 2,
  server: 2,
  parts: 3,
  shell: 4,
};

/** they may take each other's values, not only their types */
const WIRES: readonly string[] = ['parts', 'shell'];
/** everything else runs without a page: on a server, in a plug, under a second shell */
const HAS_A_SCREEN: readonly string[] = ['host', 'rooms', 'shell'];
const SCREEN = new Set(
  (
    'document window navigator location history screen localStorage sessionStorage customElements ' +
    'Document Window Node Element HTMLElement Event KeyboardEvent MouseEvent PointerEvent TouchEvent'
  ).split(' '),
);
const CLOCK = new Set(['Date', 'performance', 'Temporal']);
/** a date somebody hands over is still a date */
const DATED = new Set(['savedAt', 'due']);
/** the host's words for a room: its calls and manifests, and the sockets of the talk */
const FOR_ROOMS = /^host[/\\](types|talk)$/;

/** where the record and the study engine keep things */
export const STORAGE_PARTS: readonly string[] = ['record', 'study'];
/** The packages the whole app is built on (package.json, dependencies), and who may reach them. Every other path out of
 *  src is refused: the domain for whoever is no room, and one file of the storage package, its fingerprint, for the core. */
function leansOn(from: string, target: string): boolean {
  const to = target.split(/[/\\]/).join('/');
  if (to.startsWith('../../domain/')) return !from.startsWith('rooms');
  return from === 'core' && to === '../../persistence/src/hash';
}
const STORAGE_PACKAGES = /^(node:)?(fs|sqlite)(\/|$)|^idb(\/|-|$)/;

export const RULES = [
  'no-ring',
  'outward',
  'room-to-room',
  'past-the-host',
  'names-a-room',
  'storage',
  'wiring',
  'leaves-src',
  'screen',
  'clock',
] as const;
export type Rule = (typeof RULES)[number];

export interface Offence {
  rule: Rule;
  file: string;
  line: number;
  from: string;
  to: string;
  spec: string;
}

interface Arrow {
  spec: string;
  line: number;
  typeOnly: boolean;
}

const SOURCE = /\.(ts|tsx|mts|mjs|js)$/;

export function filesUnder(root: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) out.push(...filesUnder(path));
    else if (SOURCE.test(entry.name)) out.push(path);
  }
  return out.sort();
}

/** `rooms/reader` for a room, the first folder for every other part, `shell` for a file that lies in the root. */
export function partOf(relativePath: string): string {
  const parts = relativePath.split(sep);
  if (parts.length === 1) return 'shell';
  const first = parts[0] ?? '';
  if (first === 'rooms' && parts.length > 2) return `rooms/${parts[1] ?? ''}`;
  return first;
}

const ringOf = (part: string): number | undefined => RINGS[part.split('/')[0] ?? ''];

const read = (path: string): ts.SourceFile =>
  ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2022, true);

/** Names from this set that the file takes from the platform, each with its first line. A field that happens to be called
 *  so is no such name; `globalThis.document` is one. */
function takes(
  source: ts.SourceFile,
  names: ReadonlySet<string>,
): { name: string; line: number }[] {
  const found = new Map<string, number>();
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && names.has(node.text) && !found.has(node.text)) {
      const { parent } = node;
      const isField =
        (ts.isPropertyAccessExpression(parent) &&
          parent.name === node &&
          parent.expression.getText(source) !== 'globalThis') ||
        ((ts.isPropertyAssignment(parent) ||
          ts.isPropertySignature(parent) ||
          ts.isPropertyDeclaration(parent) ||
          ts.isMethodDeclaration(parent) ||
          ts.isMethodSignature(parent)) &&
          parent.name === node);
      if (!isField)
        found.set(node.text, source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...found].map(([name, line]) => ({ name, line }));
}

/** fields of this name that the file reads from something */
function reads(
  source: ts.SourceFile,
  names: ReadonlySet<string>,
): { name: string; line: number }[] {
  const found: { name: string; line: number }[] = [];
  const visit = (node: ts.Node): void => {
    const name = ts.isPropertyAccessExpression(node)
      ? node.name
      : ts.isBindingElement(node)
        ? (node.propertyName ?? node.name)
        : undefined;
    if (name !== undefined && ts.isIdentifier(name) && names.has(name.text))
      found.push({
        name: name.text,
        line: source.getLineAndCharacterOfPosition(name.getStart(source)).line + 1,
      });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function arrowsOf(source: ts.SourceFile): Arrow[] {
  const arrows: Arrow[] = [];
  const add = (node: ts.Node, spec: ts.Node | undefined, typeOnly: boolean): void => {
    if (spec === undefined || !ts.isStringLiteralLike(spec)) return;
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    arrows.push({ spec: spec.text, line, typeOnly });
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const named = clause?.namedBindings;
      const everyNameIsAType =
        clause !== undefined &&
        clause.name === undefined &&
        named !== undefined &&
        ts.isNamedImports(named) &&
        named.elements.length > 0 &&
        named.elements.every((element) => element.isTypeOnly);
      add(node, node.moduleSpecifier, clause?.isTypeOnly === true || everyNameIsAType);
    } else if (ts.isExportDeclaration(node)) {
      add(node, node.moduleSpecifier, node.isTypeOnly);
    } else if (ts.isImportTypeNode(node)) {
      const argument = node.argument;
      add(node, ts.isLiteralTypeNode(argument) ? argument.literal : undefined, true);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    ) {
      add(node, node.arguments[0], false);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return arrows;
}

const isTypesFile = (relativePath: string): boolean =>
  /(^|[/\\])types(\.d)?(\.(ts|mts|js|mjs))?$/.test(relativePath);

/** Everything the law refuses under `root`, in the order of the files. An empty list means it holds. */
export function judge(root: string): Offence[] {
  const src = resolve(root);
  const offences: Offence[] = [];
  for (const path of filesUnder(src)) {
    const file = relative(src, path);
    const from = partOf(file);
    const fromRing = ringOf(from);
    if (fromRing === undefined) {
      offences.push({ rule: 'no-ring', file, line: 1, from, to: from, spec: '' });
      continue;
    }
    const inARoom = from.startsWith('rooms/');
    const seesNoStorage = inARoom || from === 'rooms' || from === 'mind';
    const source = read(path);
    const names = (rule: Rule, found: { name: string; line: number }[]): void => {
      for (const { name, line } of found)
        offences.push({ rule, file, line, from, to: name, spec: '' });
    };
    if (!HAS_A_SCREEN.includes(from.split('/')[0] ?? '')) names('screen', takes(source, SCREEN));
    if (inARoom) names('clock', [...takes(source, CLOCK), ...reads(source, DATED)]);
    for (const arrow of arrowsOf(source)) {
      const say = (rule: Rule, to: string): void => {
        offences.push({ rule, file, line: arrow.line, from, to, spec: arrow.spec });
      };
      if (!arrow.spec.startsWith('.')) {
        if (seesNoStorage && STORAGE_PACKAGES.test(arrow.spec)) say('storage', arrow.spec);
        else if (inARoom) say('past-the-host', arrow.spec);
        continue;
      }
      const target = relative(src, resolve(dirname(path), arrow.spec));
      if (target.startsWith('..')) {
        if (!leansOn(from, target)) say('leaves-src', target);
        continue;
      }
      const to = partOf(target.includes(sep) ? target : `${target}.ts`);
      if (to === from) continue;
      const toRing = ringOf(to);
      if (toRing === undefined) say('no-ring', to);
      else if (seesNoStorage && STORAGE_PARTS.includes(to)) say('storage', to);
      else if (inARoom && to.startsWith('rooms/')) say('room-to-room', to);
      else if (toRing > fromRing) say('outward', to);
      else if (inARoom && to !== 'core' && !(arrow.typeOnly && FOR_ROOMS.test(target)))
        say('past-the-host', to);
      else if (from === 'parts' && to.startsWith('rooms')) say('names-a-room', to);
      else if (!WIRES.includes(from) && to !== 'core' && !arrow.typeOnly && !isTypesFile(target)) {
        say('wiring', to);
      }
    }
  }
  return offences;
}

export const tell = (offence: Offence): string =>
  `${offence.file}:${offence.line} ${offence.rule}: ${offence.from} -> ${offence.to}` +
  (offence.spec === '' ? '' : ` ('${offence.spec}')`);
