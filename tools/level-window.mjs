/** Who gets the learner's level? The level is a window: only what chooses what to show, and in which order, gets it. It
 * never reaches the memory, the dates of the cards or an entry (the owner's ten things, 28 December 2026).
 *
 * The app's own source is read with the TypeScript parser; every function at the top of a file is one unit, and names are
 * followed through imports, renamed ones included. What it answers:
 *   askers   the units that name learnerLevel or one of its three helpers (their level is the learner's when none is
 *            given); naming: the files in which the storage key itself stands
 *   reached  the units whose answer can depend on the level, directly or through another. A call whose answer is thrown
 *            away (the page painted again after a save) hands nothing back and doesn't count
 *   handed   the units that get the level itself, or an object or a function that carries it, as an argument: called by
 *            name, as a method, or in a .then
 *   open     the level given to a call this reading can't follow (a method of an unknown object, a callback): by name
 *   carried  the level laid into a property, from where anybody could take it: by name
 *   madeWith what is made with the level (a yes or no, a distance, a list put in order) and goes straight into a call
 *   through  the units by which the level comes into a unit, the last step of each road
 * All of these are for the test to hold against a written list, so that no road stays silent.
 *
 * What the level has chosen may be saved like anything else; the level itself may not. A test that only reads the source
 * can't see every road. Not seen: a level read back from the page; a key put together from pieces; something made with the
 * level that is laid into a property, or passes through a further function, before it comes behind the window; a method
 * reached by a computed name. Those are for the tests in the browser, at all five levels. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import ts from 'typescript';

export const CORRIDOR = fileURLToPath(new URL('../prototypes/corridor', import.meta.url));
export const LEVEL = 'modules/learner.mjs#learnerLevel';
export const HELPERS = ['levelDistance', 'nearLevelFirst', 'aboveLearnerLevel'].map(
  (name) => `modules/learner.mjs#${name}`,
);
const KEY = 'kairo-exam-level-v1';
const LEFT_OUT =
  /^(?:tools|tests?|data|audio|contracts|sky\/kyoto|decks\/context-dense\/cards)(?:\/|$)/u;

/** Every script of the app, the shared study engine's included; checks and data are left out. */
export function appScripts(root = CORRIDOR) {
  const files = [];
  const walk = (folder) => {
    for (const name of readdirSync(folder)) {
      const file = join(folder, name);
      const path = relative(root, file).split(sep).join('/');
      if (LEFT_OUT.test(path) || /\.test\.|^verify-/u.test(name)) continue;
      if (statSync(file).isDirectory()) walk(file);
      else if (/\.m?js$/u.test(name)) files.push(path);
    }
  };
  walk(root);
  return files.sort();
}

const parsed = new Map();
/** The files in which `key` stands, read as text: whoever names the storage key reads or writes the level himself. */
export const filesNaming = (texts) =>
  [...texts].filter(([, text]) => text.includes(KEY)).map(([path]) => path);

/** @param {Map<string, string>} changed the text of files to read in place of what lies on the disk (planted faults) */
export function readLevelRoads(changed = new Map(), root = CORRIDOR) {
  const paths = appScripts(root);
  const texts = new Map(
    paths.map((path) => [path, changed.get(path) ?? readFileSync(join(root, path), 'utf8')]),
  );
  const options = {
    allowJs: true,
    checkJs: false,
    noLib: true,
    types: [],
    skipLibCheck: true,
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  };
  const host = ts.createCompilerHost(options, true);
  const pathOf = (file) => relative(root, file).split(sep).join('/');
  const plain = host.getSourceFile.bind(host);
  host.getSourceFile = (file, language) => {
    const text = texts.get(pathOf(file));
    if (text === undefined) return plain(file, language);
    const known = parsed.get(file);
    if (known?.text === text) return known;
    const source = ts.createSourceFile(file, text, language, true, ts.ScriptKind.JS);
    parsed.set(file, source);
    return source;
  };
  const program = ts.createProgram(
    paths.map((path) => join(root, path)),
    options,
    host,
  );
  const checker = program.getTypeChecker();

  const units = new Map();
  const unitOf = new Map();
  const add = (name, node, path) => {
    const key = `${path}#${name.text}`;
    units.set(key, node);
    const symbol = checker.getSymbolAtLocation(name);
    if (symbol) unitOf.set(symbol, key);
  };
  const addNames = (name, node, path) => {
    if (ts.isIdentifier(name)) add(name, node, path);
    else
      for (const part of name.elements)
        if (ts.isBindingElement(part)) addNames(part.name, node, path);
  };
  for (const path of paths) {
    for (const statement of program.getSourceFile(join(root, path)).statements) {
      if (
        (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
        statement.name
      )
        add(statement.name, statement, path);
      else if (ts.isVariableStatement(statement))
        for (const one of statement.declarationList.declarations) addNames(one.name, one, path);
    }
  }
  const symbols = new Map();
  const symbolOf = (name) => {
    if (!symbols.has(name)) symbols.set(name, findSymbol(name));
    return symbols.get(name);
  };
  const findSymbol = (name) => {
    let symbol = checker.getSymbolAtLocation(name);
    if (ts.isShorthandPropertyAssignment(name.parent))
      symbol = checker.getShorthandAssignmentValueSymbol(name.parent) || symbol;
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    return symbol;
  };
  const byName = new Map();
  for (const key of units.keys()) {
    const name = key.split('#')[1];
    byName.set(name, [...(byName.get(name) || []), key]);
  }
  const SOURCES = [LEVEL, ...HELPERS];
  const sourceByName = new Map(SOURCES.map((key) => [key.split('#')[1], key]));
  // a name the checker can't follow (a module loaded late, a method of an unknown object) still counts when it is the
  // name of the level or of one of its helpers
  const named = (name) => {
    const symbol = symbolOf(name);
    const known = unitOf.get(symbol);
    if (known || !sourceByName.has(name.text)) return known;
    const loose = !symbol || symbol.declarations?.every((one) => ts.isBindingElement(one));
    return loose ? sourceByName.get(name.text) : undefined;
  };
  const calledName = (call) =>
    ts.isPropertyAccessExpression(call.expression)
      ? call.expression.name
      : ts.isIdentifier(call.expression)
        ? call.expression
        : null;
  const PASSES_ON = /^(?:then|catch|finally)$/u;

  // a call that stands alone as a statement, awaited or not, with or without .then(…): its answer goes nowhere
  const thrownAway = (call) => {
    let node = call;
    for (;;) {
      const up = node.parent;
      if (
        ts.isParenthesizedExpression(up) ||
        ts.isAwaitExpression(up) ||
        ts.isVoidExpression(up) ||
        (ts.isPropertyAccessExpression(up) && PASSES_ON.test(up.name.text)) ||
        (ts.isCallExpression(up) && up.expression === node)
      )
        node = up;
      else return ts.isExpressionStatement(up);
    }
  };
  // a function handed over by its name to run later (a listener, a timer) hands nothing back; one in a .then does, unless
  // the whole chain stands alone
  const runsLater = (name) => {
    const call = name.parent;
    if (!ts.isCallExpression(call) || !call.arguments.includes(name)) return false;
    const how = calledName(call)?.text || '';
    return PASSES_ON.test(how)
      ? thrownAway(call)
      : /^(?:addEventListener|setTimeout|requestAnimationFrame|requestIdleCallback|queueMicrotask)$/u.test(
          how,
        );
  };

  const uses = new Map();
  const answers = new Map();
  for (const [key, node] of units) {
    const all = new Set(),
      kept = new Set();
    const visit = (part) => {
      if (ts.isIdentifier(part)) {
        const other = named(part);
        if (other && other !== key) {
          all.add(other);
          const at =
            ts.isPropertyAccessExpression(part.parent) && part.parent.name === part
              ? part.parent
              : part;
          const call =
            ts.isCallExpression(at.parent) && at.parent.expression === at ? at.parent : null;
          if (!runsLater(at) && !(call && thrownAway(call))) kept.add(other);
        }
      }
      ts.forEachChild(part, visit);
    };
    visit(node);
    uses.set(key, all);
    answers.set(key, kept);
  }
  const askers = [...units.keys()].filter(
    (key) => key === LEVEL || SOURCES.some((one) => uses.get(key).has(one)),
  );

  // backwards from the level: whose answer can depend on it, and by which road
  const from = new Map([[LEVEL, null]]);
  for (const key of from.keys())
    for (const [other, kept] of answers)
      if (!from.has(other) && kept.has(key)) from.set(other, key);
  const road = (key) => {
    const steps = [];
    for (let at = key; at; at = from.get(at)) steps.push(at);
    return steps;
  };

  const functionOf = (symbol) => {
    const one = symbol?.valueDeclaration;
    const it = one && ts.isVariableDeclaration(one) ? one.initializer : one;
    return it && ts.isFunctionLike(it) ? it : null;
  };
  const answersKept = new Map();
  const answersOf = (fn) => {
    if (!answersKept.has(fn)) answersKept.set(fn, findAnswers(fn));
    return answersKept.get(fn);
  };
  const findAnswers = (fn) => {
    if (fn.body && !ts.isBlock(fn.body)) return [fn.body];
    const found = [];
    const visit = (part) => {
      if (ts.isReturnStatement(part) && part.expression) found.push(part.expression);
      if (part === fn.body || !ts.isFunctionLike(part)) ts.forEachChild(part, visit);
    };
    if (fn.body) visit(fn.body);
    return found;
  };
  const BUILT_IN = new Set([
    'Object',
    'Array',
    'JSON',
    'Math',
    'Number',
    'String',
    'Promise',
    'Reflect',
    'Date',
    'console',
  ]);
  /** The last step of every road into `key`: the units, reached themselves, whose answer it uses. */
  const through = (key) => [...(answers.get(key) || [])].filter((one) => from.has(one)).sort();

  // What is made with the level (a yes or no, a distance, a list put in order) and goes straight into a call: written there,
  // by way of a name in the same function, or as a function whose answer is made with it. For each called unit: by whom, and
  // from which unit it comes, with the property that brings it.
  const madeWith = new Map();
  for (const [key, node] of units) {
    const names = new Map();
    const collect = (part, into, property = '') => {
      if (ts.isIdentifier(part)) {
        const at =
          ts.isPropertyAccessExpression(part.parent) && part.parent.name === part
            ? part.parent
            : part;
        if (ts.isPropertyAssignment(part.parent) && part.parent.name === part) return into;
        for (const one of names.get(symbolOf(part)) || [])
          into.add(property && !one.includes(': ') ? `${property}: ${one}` : one);
        const other = named(part);
        if (from.has(other) && other !== key && !runsLater(at))
          into.add(property ? `${property}: ${other}` : other);
      } else if (ts.isPropertyAssignment(part))
        collect(part.initializer, into, property || part.name.text);
      else if (ts.isFunctionLike(part))
        for (const one of answersOf(part))
          collect(
            one,
            into,
            property || (part.name && !ts.isFunctionDeclaration(part) ? part.name.text : ''),
          );
      else ts.forEachChild(part, (one) => void collect(one, into, property));
      return into;
    };
    for (let grew = true; grew;) {
      grew = false;
      const visit = (part) => {
        if (
          ts.isVariableDeclaration(part) &&
          ts.isIdentifier(part.name) &&
          part !== node &&
          part.initializer
        ) {
          const found = collect(part.initializer, new Set());
          const symbol = symbolOf(part.name);
          if (found.size > (names.get(symbol)?.size || 0)) {
            names.set(symbol, found);
            grew = true;
          }
        }
        ts.forEachChild(part, visit);
      };
      visit(node);
    }
    const visit = (part) => {
      const name = ts.isCallExpression(part) && calledName(part);
      const builtIn =
        name &&
        ts.isPropertyAccessExpression(part.expression) &&
        BUILT_IN.has(part.expression.expression.getText());
      if (name && !builtIn) {
        const known = named(name);
        const others = known
          ? [known]
          : functionOf(symbolOf(name))
            ? []
            : byName.get(name.text) || [];
        const found = others.length
          ? part.arguments.reduce((all, one) => collect(one, all), new Set())
          : new Set();
        if (found.size)
          for (const other of others) {
            if (other === key) continue;
            if (!madeWith.has(other)) madeWith.set(other, new Map());
            const by = madeWith.get(other);
            by.set(key, new Set([...(by.get(key) || []), ...found]));
          }
      }
      ts.forEachChild(part, visit);
    };
    visit(node);
  }

  // The level itself, followed as a value: into names, properties, answers and arguments. A name is `own` when the level
  // came from inside its function and `given` when a caller handed it over: only the first makes the function a source.
  const own = new Set(),
    given = new Set(),
    sources = new Set(),
    passing = new Set(),
    carriedNames = new Set();
  const KEEPS = new Set([
    ts.SyntaxKind.BarBarToken,
    ts.SyntaxKind.QuestionQuestionToken,
    ts.SyntaxKind.PlusToken,
    ts.SyntaxKind.MinusToken,
  ]);
  // `inside` true: only what came from inside; a function: also what it was given, but not through its own parameters
  const within = (symbol, fn) =>
    symbol?.valueDeclaration &&
    symbol.valueDeclaration.pos >= fn.pos &&
    symbol.valueDeclaration.end <= fn.end &&
    symbol.valueDeclaration.getSourceFile() === fn.getSourceFile();
  const isLevel = (part, inside = false) => {
    const it = (one) => isLevel(one, inside);
    if (!part) return false;
    if (
      ts.isParenthesizedExpression(part) ||
      ts.isAwaitExpression(part) ||
      ts.isSpreadElement(part) ||
      ts.isSpreadAssignment(part)
    )
      return it(part.expression);
    if (ts.isIdentifier(part)) {
      const symbol = symbolOf(part);
      return (
        own.has(symbol) ||
        (given.has(symbol) && (!inside || (inside !== true && !within(symbol, inside)))) ||
        sources.has(symbol) ||
        named(part) === LEVEL
      );
    }
    if (ts.isBinaryExpression(part)) {
      if (part.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return it(part.right);
      return KEEPS.has(part.operatorToken.kind) && (it(part.left) || it(part.right));
    }
    if (ts.isConditionalExpression(part)) return it(part.whenTrue) || it(part.whenFalse);
    if (ts.isTemplateExpression(part))
      return part.templateSpans.some((span) => it(span.expression));
    if (ts.isObjectLiteralExpression(part))
      return part.properties.some((one) =>
        ts.isPropertyAssignment(one)
          ? it(one.initializer)
          : ts.isShorthandPropertyAssignment(one)
            ? it(one.name)
            : ts.isSpreadAssignment(one)
              ? it(one)
              : ts.isFunctionLike(one) && answersOf(one).some((answer) => isLevel(answer, one)),
      );
    if (ts.isArrayLiteralExpression(part)) return part.elements.some(it);
    if (ts.isArrowFunction(part) || ts.isFunctionExpression(part))
      return answersOf(part).some((answer) => isLevel(answer, part));
    if (ts.isPropertyAccessExpression(part))
      return (
        named(part.name) === LEVEL || (carriedNames.has(part.name.text) && it(part.expression))
      );
    if (ts.isCallExpression(part)) {
      const name = calledName(part);
      if (!name) return false;
      const symbol = symbolOf(name);
      if (named(name) === LEVEL || sources.has(symbol)) return true;
      if (passing.has(symbol) || /^(?:Number|String|Promise)$/u.test(name.text))
        return part.arguments.some(it);
      if (!ts.isPropertyAccessExpression(part.expression)) return false;
      // fetched back from an object that carries it: host.level()
      if (carriedNames.has(name.text) && it(part.expression.expression)) return true;
      if (BUILT_IN.has(part.expression.expression.getText()))
        return (
          /^(?:freeze|assign|fromEntries|entries|values|stringify|parse|from|of|resolve|all)$/u.test(
            name.text,
          ) && part.arguments.some(it)
        );
      if (PASSES_ON.test(name.text))
        return part.arguments.some(it) || (name.text !== 'then' && it(part.expression.expression));
      return (
        /^(?:slice|replace|trim|toLowerCase|call)$/u.test(name.text) &&
        (it(part.expression.expression) || part.arguments.some(it))
      );
    }
    return false;
  };
  const ONLY_LOOKS =
    /^(?:Number|String|Boolean|includes|indexOf|test|startsWith|querySelector|Error)$/u;
  const why = new Map();
  const handed = new Map();
  const open = new Set();
  const carried = new Set();
  for (let grew = true; grew;) {
    grew = false;
    const put = (set, one) => {
      if (one && !set.has(one)) {
        set.add(one);
        grew = true;
      }
    };
    const take = (name, value) => {
      if (ts.isIdentifier(name))
        put(isLevel(value, true) ? own : given, checker.getSymbolAtLocation(name));
      else if (ts.isObjectBindingPattern(name))
        for (const one of name.elements)
          if (carriedNames.has((one.propertyName || one.name).text)) take(one.name, value);
    };
    const give = (key, call, args) => {
      // f.call(this, level) hands it to f
      if (
        ts.isPropertyAccessExpression(call.expression) &&
        /^(?:call|bind)$/u.test(call.expression.name.text)
      ) {
        if (args.length > 1) give(key, call.expression, args.slice(1));
        return;
      }
      args.forEach((one, at) => {
        if (!isLevel(one)) return;
        const callee = call.expression;
        const name = calledName(call);
        const symbol = name && symbolOf(name);
        if (ts.isPropertyAccessExpression(callee) && BUILT_IN.has(callee.expression.getText()))
          return;
        const known = name && named(name);
        const others = known
          ? [known]
          : name && !functionOf(symbol)
            ? byName.get(name.text) || []
            : [];
        for (const other of others) {
          if (!handed.has(other)) handed.set(other, new Set());
          handed.get(other).add(key);
          if (!why.has(`${other} ${key}`))
            why.set(`${other} ${key}`, one.getText().replace(/\s+/gu, ' ').slice(0, 160));
          const node = units.get(other);
          const parameter = (node.parameters ?? node.initializer?.parameters)?.[at];
          if (parameter) take(parameter.name, undefined);
        }
        const near = !known && functionOf(symbol);
        if (near) {
          if (near.parameters[at]) take(near.parameters[at].name, undefined);
        } else if (!known && !(name && ONLY_LOOKS.test(name.text)))
          open.add(`${key} > ${name ? name.text : callee.getText().slice(0, 40)}`);
      });
    };
    for (const [key, node] of units) {
      const visit = (part) => {
        if (
          (ts.isVariableDeclaration(part) || ts.isParameter(part)) &&
          part.initializer &&
          isLevel(part.initializer)
        )
          take(part.name, part.initializer);
        else if (
          ts.isBinaryExpression(part) &&
          part.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          isLevel(part.right)
        ) {
          if (ts.isIdentifier(part.left))
            put(isLevel(part.right, true) ? own : given, symbolOf(part.left));
          else {
            const name = ts.isPropertyAccessExpression(part.left) ? part.left.name.text : '[]';
            put(carriedNames, name);
            carried.add(`${key} > ${name}`);
          }
        } else if (ts.isPropertyAssignment(part) && isLevel(part.initializer)) {
          put(carriedNames, part.name.text);
          carried.add(`${key} > ${part.name.text}`);
        } else if (ts.isShorthandPropertyAssignment(part) && isLevel(part.name)) {
          put(carriedNames, part.name.text);
          carried.add(`${key} > ${part.name.text}`);
        } else if (ts.isCallExpression(part) || ts.isNewExpression(part)) {
          give(key, part, [...(part.arguments || [])]);
          // the level that comes out of a promise goes into the function named in its .then
          if (
            ts.isPropertyAccessExpression(part.expression) &&
            part.expression.name.text === 'then' &&
            isLevel(part.expression.expression)
          ) {
            const next = part.arguments[0];
            if (next && (ts.isArrowFunction(next) || ts.isFunctionExpression(next))) {
              if (next.parameters[0]) take(next.parameters[0].name, part.expression.expression);
            } else if (next) give(key, { expression: next }, [part.expression.expression]);
          }
        }
        if (ts.isFunctionLike(part) && part.body) {
          const symbol = ts.isVariableDeclaration(part.parent)
            ? checker.getSymbolAtLocation(part.parent.name)
            : part.name && checker.getSymbolAtLocation(part.name);
          if (symbol && !sources.has(symbol)) {
            const out = answersOf(part);
            if (out.some((one) => isLevel(one, part))) put(sources, symbol);
            else if (out.some((one) => isLevel(one))) put(passing, symbol);
          }
        }
        ts.forEachChild(part, visit);
      };
      visit(node);
    }
  }
  return {
    paths,
    units: [...units.keys()],
    askers,
    reached: [...from.keys()],
    road,
    through,
    madeWith,
    handed,
    why,
    open: [...open].sort(),
    carried: [...carried].sort(),
    naming: filesNaming(texts),
    texts,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // node tools/level-window.mjs [folder of a built app]
  const found = readLevelRoads(new Map(), process.argv[2] ? resolve(process.argv[2]) : CORRIDOR);
  process.stdout.write(
    `${found.units.length} functions in ${found.paths.length} files; ${found.askers.length} ask for the level, the answers of ${found.reached.length} can depend on it\n`,
  );
  process.stdout.write(
    `\nthe key stands in: ${found.naming.join(', ')}\n\nask themselves:\n  ${found.askers.sort().join('\n  ')}\n`,
  );
  process.stdout.write(
    `\nget it through another:\n  ${found.reached
      .filter((key) => !found.askers.includes(key))
      .sort()
      .map((key) => found.road(key).join(' < '))
      .join('\n  ')}\n`,
  );
  process.stdout.write(
    `\nare handed the level itself:\n  ${[...found.handed]
      .sort()
      .map(([key, by]) => `${key} by ${[...by].join(', ')}`)
      .join('\n  ')}\n`,
  );
}
