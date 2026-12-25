// check.mjs: checks your app's code the way a reviewer would.
//
// Run it in your Expo project folder (the one with App.js and package.json):
//
//     node check.mjs
//
// Each line says PASS or FAIL, and a FAIL line says what came back instead. It reads your files fresh
// every time, so just run it again after a change. The checks call the functions in src/logic with values of
// their own, and read your screens as text, so they run without a phone. Trying the app on a phone is still
// your part: the test plan in the guide says what to try. You do not need to change this file.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspect, isDeepStrictEqual } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const SECONDS = 5;                                // the most time one check may take
const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- what the checks use
const CHECKS = [];

function check(name, fn) {
  CHECKS.push({ name, fn });
}

class Failed extends Error {}

function fail(message) {
  throw new Failed(message);
}

function show(value) {
  const text = inspect(value, { depth: 5, breakLength: Infinity, maxArrayLength: 40, maxStringLength: 200 });
  return text.length > 400 ? `${text.slice(0, 400)} (and more)` : text;
}

// expect(actual, wanted): the same value, compared all the way down (arrays and objects too).
function expect(actual, wanted, what = '') {
  if (!isDeepStrictEqual(actual, wanted)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${show(wanted)}`);
  }
}

// ok(test, message): fail with the message when the test is false.
function ok(test, message) {
  if (!test) fail(message);
}

// throws(fn, what): the call must throw an Error; gives back its message.
function throws(fn, what) {
  try {
    fn();
  } catch (err) {
    if (err instanceof Failed || isTodo(err)) throw err;
    return String(err && err.message);
  }
  return fail(`${what}: expected an error, but it gave an answer instead`);
}

// fakeAsyncStorage(): a stand-in for AsyncStorage. Like the real one, every call returns a Promise and every
// value is kept as text. storage.calls lists what your code asked it to do.
function fakeAsyncStorage(start = {}) {
  const data = new Map(Object.entries(start).map(([k, v]) => [k, String(v)]));
  const calls = [];
  const later = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 1));
  return {
    data,
    calls,
    getItem: (k) => { calls.push(['getItem', k]); return later(data.has(k) ? data.get(k) : null); },
    setItem: (k, v) => { calls.push(['setItem', k]); data.set(k, String(v)); return later(undefined); },
    removeItem: (k) => { calls.push(['removeItem', k]); data.delete(k); return later(undefined); },
    clear: () => { calls.push(['clear']); data.clear(); return later(undefined); },
    getAllKeys: () => { calls.push(['getAllKeys']); return later([...data.keys()]); },
    multiRemove: (keys) => { calls.push(['multiRemove', keys]); for (const k of keys) data.delete(k); return later(undefined); },
  };
}

// load('./src/logic/split.js'): your module, loaded fresh, or a message that says why it would not load.
async function load(file) {
  try {
    return await import(`${pathToFileURL(path.join(HERE, file)).href}?fresh=${Date.now()}`);
  } catch (err) {
    parentPort.postMessage({ type: 'fatal', text: `${file} could not be loaded, so no check ran.\n${describe(err)}` });
    setInterval(() => {}, 60000);              // wait here until the supervisor stops this thread
    return new Promise(() => {});
  }
}

function isTodo(err) {
  return err instanceof Error && /^TODO \d+/.test(err.message);
}

// Where an error happened in your files: "split.js line 42".
function whereIn(err) {
  for (const line of String(err && err.stack).split('\n')) {
    const m = line.match(/file:\/\/\/?(.+?):(\d+):\d+\)?$/);
    if (!m) continue;
    const name = path.basename(decodeURIComponent(m[1]).replace(/\?fresh=\d+$/, ''));
    if (name !== 'check.mjs') return `${name} line ${m[2]}`;
  }
  return '';
}

function describe(err) {
  if (err instanceof Failed) return err.message;
  if (isTodo(err)) return `not written yet: ${err.message}`;
  if (!(err instanceof Error)) return `your code threw ${show(err)}, not an Error`;
  const where = whereIn(err);
  let text = `${err.name}: ${err.message}${where ? ` (${where})` : ''}`;
  if (/react-native|expo|@react-navigation|async-storage/.test(err.message) || /react-native/.test(String(err.stack))) {
    text += '\nThe checks run without a phone, so the files in src/logic must not import react-native or an '
      + 'Expo package: keep those imports in the screens, and pass values to your functions instead';
  } else if (err.name === 'SyntaxError' && !where) {
    const at = String(err.stack).split('\n')[0];
    if (at.includes('file:')) text += `\nat ${at.replace(/^file:\/\/\/?/, '')}`;
  }
  return text;
}

// ---------------------------------------------------------------- reading your files as text
// The checks read your screens the way a reviewer reads the source: what each one draws and which props it
// passes. They never run the screens, so how the app looks and feels is for you to test on a phone.

// fileText('App.js'): the text of a file in this folder, or a FAIL that says it is missing.
function fileText(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing: it should be in this folder, next to check.mjs`);
  return readFileSync(full, 'utf8');
}

function fileExists(file) {
  return existsSync(path.join(HERE, file));
}

function fileSize(file) {
  return statSync(path.join(HERE, file)).size;
}

// insideString(line, i): true when position i on this line is inside a string.
function insideString(line, i) {
  let open = null;
  for (let j = 0; j < i; j += 1) {
    const c = line[j];
    if (c === '\\') {
      j += 1;
    } else if (open) {
      if (c === open) open = null;
    } else if (c === '"' || c === "'" || c === '`') {
      if (line.indexOf(c, j + 1) !== -1) open = c;
    }
  }
  return open !== null;
}

// code('App.js'): the file's text with its comments blanked out (line numbers stay the same), so a comment
// that mentions a name does not count as using it.
function code(file) {
  const text = fileText(file).replace(/\r\n/g, '\n');
  const blanked = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  return blanked.split('\n').map((line) => {
    for (let i = line.indexOf('//'); i !== -1; i = line.indexOf('//', i + 2)) {
      const before = i === 0 ? ' ' : line[i - 1];
      if (/[\s;,{}()]/.test(before) && !insideString(line, i)) return line.slice(0, i);
    }
    return line;
  }).join('\n');
}

// The end of the {...} that starts at text[i]: strings are skipped, but only within one line, so an
// apostrophe in words on the screen does not throw the count off.
function braceEnd(text, i) {
  let depth = 0;
  for (let j = i; j < text.length; j += 1) {
    const c = text[j];
    if (c === '"' || c === "'" || c === '`') {
      const lineEnd = c === '`' ? text.length : (text.indexOf('\n', j) === -1 ? text.length : text.indexOf('\n', j));
      let k = j + 1;
      while (k < lineEnd && text[k] !== c) k += text[k] === '\\' ? 2 : 1;
      if (k < lineEnd) j = k;
    } else if (c === '{') {
      depth += 1;
    } else if (c === '}') {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return text.length - 1;
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

// tags(text, 'TextInput'): every <TextInput ...> in the text, as { name, props, line, body }. props maps each
// prop to its value as written: "decimal-pad" for keyboardType="decimal-pad" or keyboardType={'decimal-pad'},
// the code inside the braces for anything else, and 'true' for a prop with no value. body is what sits
// between <TextInput> and </TextInput> (empty for <TextInput />).
function tags(text, name) {
  const found = [];
  const re = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s/>])`, 'g');
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const props = {};
    let i = m.index + m[0].length;
    let closed = false;
    while (i < text.length) {
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '/' && text[i + 1] === '>') {
        closed = true;
        i += 2;
        break;
      }
      if (text[i] === '>') {
        i += 1;
        break;
      }
      if (text[i] === '{') {
        const end = braceEnd(text, i);
        props['...'] = text.slice(i + 1, end).trim();
        i = end + 1;
        continue;
      }
      const key = /^[A-Za-z_$][\w$.:-]*/.exec(text.slice(i, i + 80));
      if (!key) {
        i += 1;
        continue;
      }
      i += key[0].length;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] !== '=') {
        props[key[0]] = 'true';
        continue;
      }
      i += 1;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '"' || text[i] === "'") {
        const end = text.indexOf(text[i], i + 1);
        props[key[0]] = text.slice(i + 1, end);
        i = end + 1;
      } else if (text[i] === '{') {
        const end = braceEnd(text, i);
        const inner = text.slice(i + 1, end).trim();
        const lone = /^(['"])([^'"]*)\1$/.exec(inner);
        props[key[0]] = lone ? lone[2] : inner;
        i = end + 1;
      }
    }
    let body = '';
    if (!closed) {
      const open = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s>])`, 'g');
      const shut = new RegExp(`</${name.replace(/\./g, '\\.')}\\s*>`, 'g');
      let depth = 1;
      let at = i;
      for (;;) {
        open.lastIndex = at;
        shut.lastIndex = at;
        const o = open.exec(text);
        const s = shut.exec(text);
        if (!s) {
          at = text.length;
          break;
        }
        if (o && o.index < s.index) {
          const selfClose = text.slice(o.index, text.indexOf('>', o.index) + 1).endsWith('/>');
          if (!selfClose) depth += 1;
          at = o.index + 1;
        } else {
          depth -= 1;
          at = s.index;
          if (depth === 0) break;
          at = s.index + 1;
        }
      }
      body = text.slice(i, at);
    }
    found.push({ name, props, line: lineAt(text, m.index), body });
  }
  return found;
}

// uses(text, 'useState'): true when the name is called, as in
// useState( or useState<...>(.
function uses(text, name) {
  return new RegExp(`\\b${name.replace(/\./g, '\\.')}\\s*\\(`).test(text);
}

// importsFrom(text, 'react-native'): the names a file imports from a package, as a list.
function importsFrom(text, from) {
  const names = [];
  const re = new RegExp(`import\\s+((?:(?!\\bimport\\b)[\\s\\S])*?)\\s+from\\s+['"]${from.replace(/[/.]/g, '\\$&')}['"]`, 'g');
  for (const m of text.matchAll(re)) {
    const part = m[1];
    const braces = /\{([\s\S]*?)\}/.exec(part);
    if (braces) names.push(...braces[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean));
    const lead = part.replace(/\{[\s\S]*?\}/, '').replace(/,/g, ' ').trim();
    if (lead) names.push(lead.replace(/^\*\s+as\s+/, ''));
  }
  return names;
}

// appConfig(): the "expo" part of app.json. packageJson(): package.json, read as JSON.
function readJson(file) {
  const text = fileText(file);
  try {
    return JSON.parse(text);
  } catch (err) {
    return fail(`${file} is not valid JSON: ${err.message}. Look for a missing comma or quote near there`);
  }
}

function appConfig() {
  const json = readJson('app.json');
  ok(json && typeof json.expo === 'object', 'app.json has no "expo": { ... } part');
  return json.expo;
}

function packageJson() {
  return readJson('package.json');
}

// pngSize('assets/icon.png'): { width, height } from the picture's header, or a FAIL if it is not a PNG.
function pngSize(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing`);
  const head = readFileSync(full).subarray(0, 24);
  ok(head.length === 24 && head.readUInt32BE(0) === 0x89504e47 && head.toString('latin1', 12, 16) === 'IHDR',
    `${file} is not a PNG picture (an app icon must be a .png file)`);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

// ---------------------------------------------------------------- the supervisor (the first thread)
// The checks run in a second thread, so a loop that never ends can be stopped after SECONDS and the
// checks after it still run.
function runFrom(from) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { from }, stdout: true, stderr: true });
    let total = 0;
    let passed = 0;
    let current = null;
    let logs = [];
    let timer = null;
    let settled = false;
    const finish = (stoppedAt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({ total, passed, stoppedAt });
    };
    const report = (good, name, detail) => {
      console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}`);
      if (detail) for (const line of detail.split('\n')) console.log(`        ${line}`);
      for (const line of logs.slice(0, 5)) console.log(`        console.log in your code: ${line}`);
      if (logs.length > 5) console.log(`        (and ${logs.length - 5} more console.log lines)`);
      logs = [];
    };
    worker.stdout.on('data', (d) => process.stdout.write(d));
    worker.stderr.on('data', (d) => process.stdout.write(d));
    worker.on('message', (m) => {
      if (m.type === 'total') total = m.n;
      if (m.type === 'log') logs.push(m.text);
      if (m.type === 'done') finish(null);
      if (m.type === 'fatal') {
        console.log(m.text);
        finish(null);
      }
      if (m.type === 'start') {
        current = m;
        clearTimeout(timer);
        timer = setTimeout(() => {
          report(false, m.name, `still running after ${SECONDS} seconds: look for a loop that never ends`);
          finish(m.i);
        }, SECONDS * 1000);
      }
      if (m.type === 'result') {
        clearTimeout(timer);
        current = null;
        if (m.ok) passed += 1;
        report(m.ok, m.name, m.detail);
      }
    });
    worker.on('error', (err) => {
      if (settled) return;
      if (current) {
        report(false, current.name, describe(err));
        finish(current.i);
      } else {
        console.log(describe(err));
        finish(null);
      }
    });
    worker.on('exit', () => {
      if (current && !settled) {
        report(false, current.name, 'it waited for something that never happened (a Promise that never settles?)');
        finish(current.i);
      } else {
        finish(null);
      }
    });
  });
}

if (isMainThread) {
  console.log('Checking your app\n');
  let from = 0;
  let total = 0;
  let passed = 0;
  for (;;) {
    const r = await runFrom(from);
    total = Math.max(total, r.total);
    passed += r.passed;
    if (r.stoppedAt === null) break;
    from = r.stoppedAt + 1;
  }
  if (total > 0) console.log(`\n${passed} of ${total} checks passed.`);
  process.exit(total > 0 && passed === total ? 0 : 1);
}

// ---------------------------------------------------------------- the checks (the second thread)
// Your app's .js files use import and export, as Expo reads them, and leave out ".js" in their imports:
// these two small rules let Node.js load them the same way.
const HOOKS = `
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (!/^[.][.]?[/]/.test(specifier)) throw err;
    const [bare, query] = specifier.split('?');
    for (const ending of ['.js', '/index.js']) {
      try {
        return await nextResolve(bare + ending + (query ? '?' + query : ''), context);
      } catch {}
    }
    throw err;
  }
}
export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && /[.]js([?]|$)/.test(url) && !url.includes('/node_modules/')) {
    return nextLoad(url, { ...context, format: 'module' });
  }
  return nextLoad(url, context);
}`;
register(`data:text/javascript,${encodeURIComponent(HOOKS)}`);

for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  console[level] = (...args) => parentPort.postMessage({
    type: 'log', text: args.map((a) => (typeof a === 'string' ? a : show(a))).join(' ').slice(0, 300),
  });
}

// ---------------------------------------------------------------- your project
check('This is an Expo project: package.json lists expo, react and react-native', () => {
  const deps = { ...packageJson().dependencies };
  for (const name of ['expo', 'react', 'react-native']) {
    ok(deps[name], `package.json does not list ${name}: run node check.mjs in the folder that `
      + 'create-expo-app made, after copying the kit into it');
  }
});

check('react-native-safe-area-context is installed (npx expo install)', () => {
  ok({ ...packageJson().dependencies }['react-native-safe-area-context'],
    'run: npx expo install react-native-safe-area-context');
});

check('App.js is the kit\'s, and avatar.png and the icon pictures are in assets/', () => {
  ok(/from\s+['"]\.\/src\/logic\/greetings['"]/.test(code('App.js')),
    'App.js does not import ./src/logic/greetings: copy App.js from the kit over the one create-expo-app made');
  for (const file of ['assets/avatar.png', 'assets/app-icon.png', 'assets/app-icon-foreground.png']) {
    ok(fileExists(file), `${file} is missing: copy the assets folder from the kit`);
  }
});

// ---------------------------------------------------------------- src/logic/greetings.js
check('GREETINGS has nine greetings, each with a word and a language (done for you)', async () => {
  const { GREETINGS } = await load('./src/logic/greetings.js');
  ok(Array.isArray(GREETINGS) && GREETINGS.length >= 9, 'GREETINGS should be a list of at least nine greetings');
  for (const g of GREETINGS) {
    ok(typeof g.word === 'string' && g.word && typeof g.language === 'string' && g.language,
      `every greeting needs a word and a language: ${show(g)}`);
  }
});

check('languageLine says which language the greeting is in (done for you)', async () => {
  const { languageLine } = await load('./src/logic/greetings.js');
  expect(languageLine({ word: 'Vanakkam', language: 'Tamil' }), 'That is hello in Tamil.');
});

check('nextIndex gives the place of the next greeting (TODO 1)', async () => {
  const { nextIndex } = await load('./src/logic/greetings.js');
  expect(nextIndex(0, 9), 1, 'nextIndex(0, 9)');
  expect(nextIndex(4, 9), 5, 'nextIndex(4, 9)');
});

check('nextIndex goes back to 0 after the last greeting (TODO 1)', async () => {
  const { nextIndex } = await load('./src/logic/greetings.js');
  expect(nextIndex(8, 9), 0, 'nextIndex(8, 9)');
  expect(nextIndex(2, 3), 0, 'nextIndex(2, 3)');
});

check('messageFor puts the greeting and the first name together (TODO 2)', async () => {
  const { messageFor } = await load('./src/logic/greetings.js');
  expect(messageFor('Meera Pillai', { word: 'Vanakkam', language: 'Tamil' }), 'Vanakkam! I am Meera.');
  expect(messageFor('Arjun', { word: 'Sat Sri Akal', language: 'Punjabi' }), 'Sat Sri Akal! I am Arjun.');
});

check('messageFor copes with extra spaces, and with no name at all (TODO 2)', async () => {
  const { messageFor } = await load('./src/logic/greetings.js');
  expect(messageFor('   Kabir   Das ', { word: 'Namaste', language: 'Hindi' }), 'Namaste! I am Kabir.',
    'with spaces around the name');
  expect(messageFor('   ', { word: 'Namaste', language: 'Hindi' }), 'Namaste!', 'with no name');
});

check('countText says how many times the button was pressed: 1 time, 4 times (TODO 3)', async () => {
  const { countText } = await load('./src/logic/greetings.js');
  expect(countText(0), 'Tap the button to say hello another way.', 'countText(0)');
  expect(countText(1), 'Said hello 1 time.', 'countText(1)');
  expect(countText(4), 'Said hello 4 times.', 'countText(4)');
});

// ---------------------------------------------------------------- App.js
check('ME has your own name and a line about you, not the words in capitals (TODO 4)', () => {
  const app = code('App.js');
  const name = /name:\s*(['"`])([^'"`]*)\1/.exec(app);
  const about = /about:\s*(['"`])([^'"`]*)\1/.exec(app);
  ok(name && about, 'App.js should still have ME = { name: ..., about: ..., photo: ... }');
  ok(name[2].trim() && name[2] !== 'YOUR NAME', 'put your own name in ME.name');
  ok(about[2].trim().length >= 10 && !/^WRITE ONE LINE/.test(about[2]), 'write one line about you in ME.about');
});

check('App keeps the greeting\'s place and the count in state with useState (TODO 5)', () => {
  const app = code('App.js');
  ok(/\[\s*index\s*,\s*setIndex\s*\]\s*=\s*useState\(\s*0\s*\)/.test(app),
    'expected const [index, setIndex] = useState(0);');
  ok(/\[\s*count\s*,\s*setCount\s*\]\s*=\s*useState\(\s*0\s*\)/.test(app),
    'expected const [count, setCount] = useState(0);');
  ok(!/const\s+(index|count)\s*=\s*0\s*;/.test(app), 'remove the two stand-in lines (const index = 0; ...)');
});

check('The button moves to the next greeting with nextIndex and adds one to the count (TODO 5)', () => {
  const app = code('App.js');
  const at = app.search(/function\s+sayHello\s*\(|const\s+sayHello\s*=/);
  ok(at !== -1, 'App.js should still have function sayHello() { ... } inside App');
  const open = app.indexOf('{', app.indexOf(')', at));
  const body = app.slice(open + 1, braceEnd(app, open));
  ok(/setIndex\(/.test(body) && /nextIndex\(/.test(body), 'sayHello should call setIndex with nextIndex(...)');
  ok(/GREETINGS\.length/.test(body), 'pass GREETINGS.length to nextIndex as the count');
  ok(/setCount\(/.test(body) && /\+\s*1/.test(body), 'sayHello should add one to the count with setCount');
  const button = tags(app, 'Pressable')[0];
  ok(button && /^sayHello$|sayHello\(\)/.test(button.props.onPress || ''), 'the Pressable should have onPress={sayHello}');
});

check('The photo has an accessibilityLabel that says what it shows (TODO 6)', () => {
  const image = tags(code('App.js'), 'Image')[0];
  ok(image, 'App.js should draw the photo with an Image');
  const label = image.props.accessibilityLabel || image.props.alt;
  ok(label && label.replace(/[`'"${}]/g, '').trim().length >= 5,
    'add accessibilityLabel="..." to the Image: a few words that say what the photo shows');
});

check('The message uses messageFor, and screen readers hear it change (TODO 6)', () => {
  const app = code('App.js');
  const live = tags(app, 'Text').find((t) => /messageFor/.test(t.body));
  ok(live, 'show messageFor(ME.name, greeting) inside a Text on the card');
  expect(live.props.accessibilityLiveRegion, 'polite', 'that Text\'s accessibilityLiveRegion');
});

check('Your name is a heading for screen readers: accessibilityRole="header" (done for you)', () => {
  const heading = tags(code('App.js'), 'Text').find((t) => t.props.accessibilityRole === 'header');
  ok(heading && /ME\.name/.test(heading.body), 'the Text with ME.name should have accessibilityRole="header"');
});

check('The button is a Pressable with words on it and the role "button" (done for you)', () => {
  const button = tags(code('App.js'), 'Pressable')[0];
  ok(button, 'App.js should have a Pressable button');
  expect(button.props.accessibilityRole, 'button', 'the Pressable\'s accessibilityRole');
  ok(/<Text[\s\S]*?>\s*[A-Za-z]/.test(button.body), 'put the button\'s words in a Text inside the Pressable');
});

// ---------------------------------------------------------------- app.json
check('app.json gives the app a name of its own, not the folder name (TODO 7)', () => {
  const expo = appConfig();
  ok(typeof expo.name === 'string' && expo.name.trim(), 'app.json needs "name"');
  ok(expo.name !== expo.slug, `"name" is still "${expo.name}", the folder name: write the name people see, `
    + 'such as "Say Hello" (leave "slug" as it is)');
  ok(expo.name.length <= 30, `"${expo.name}" is longer than 30 characters: phones cut long names short`);
});

check('app.json uses your icon: a square PNG of at least 512 x 512, not the template\'s (TODO 7)', () => {
  const expo = appConfig();
  const icon = String(expo.icon || '').replace(/^\.\//, '');
  ok(icon, 'app.json needs "icon": "./assets/app-icon.png" (or your own picture)');
  ok(icon !== 'assets/icon.png', 'app.json still uses the template\'s icon.png: point "icon" at your own picture');
  const { width, height } = pngSize(icon);
  ok(width === height, `${icon} is ${width} x ${height}: an icon must be square`);
  ok(width >= 512, `${icon} is ${width} pixels wide: use at least 512 (1024 is best)`);
});

check('Android\'s adaptive icon uses your icon\'s foreground picture too (TODO 7)', () => {
  const android = appConfig().android || {};
  const fg = String((android.adaptiveIcon || {}).foregroundImage || '').replace(/^\.\//, '');
  ok(fg, 'app.json needs android.adaptiveIcon.foregroundImage');
  ok(fg !== 'assets/adaptive-icon.png', 'android.adaptiveIcon still uses the template\'s picture: use '
    + 'app-icon-foreground.png (most Android phones show this one, not "icon")');
  ok(fileExists(fg), `${fg} is missing`);
});

parentPort.postMessage({ type: 'total', n: CHECKS.length });
for (let i = workerData.from; i < CHECKS.length; i += 1) {
  const { name, fn } = CHECKS[i];
  parentPort.postMessage({ type: 'start', i, name });
  let detail = null;
  try {
    await fn();
  } catch (err) {
    detail = describe(err);
  }
  parentPort.postMessage({ type: 'result', i, name, ok: detail === null, detail });
}
parentPort.postMessage({ type: 'done' });
