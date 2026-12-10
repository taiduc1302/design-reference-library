// Shared by scripts/usage_docs_exports.mjs and components/tests/usage-docs.test.mjs.
import vm from 'node:vm';

/** Follow a dotted path such as "PILL_STATES.good" or "BASE_PEAK_CARDS.0" into a module namespace. */
export function pick(namespace, dotted) {
  return dotted.split('.').reduce((value, key) => (value == null ? undefined : value[key]), namespace);
}

/** Index just after the bracket that closes the one at `start`; skips strings, template literals and comments. */
export function matchBracket(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      for (i += 1; i < text.length && text[i] !== ch; i += 1) if (text[i] === '\\') i += 1;
    } else if (ch === '/' && text[i + 1] === '/') {
      i = text.indexOf('\n', i);
      if (i < 0) break;
    } else if (ch === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i) + 1;
      if (i < 1) break;
    } else if (ch === '{' || ch === '[' || ch === '(') {
      depth += 1;
    } else if (ch === '}' || ch === ']' || ch === ')') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  throw new Error('unbalanced bracket');
}

/**
 * The value of the `const <name> = { ... }` (or `[ ... ]`) literal in a usage example, as plain JSON data.
 * The literal is evaluated on its own in an empty context, so it must not refer to other bindings.
 */
export function extractLiteral(source, name = 'input') {
  const decl = new RegExp(`\\bconst ${name} = (?=[\\[{])`).exec(source);
  if (!decl) throw new Error(`no "const ${name} = {…}" literal found`);
  const start = decl.index + decl[0].length;
  const literal = source.slice(start, matchBracket(source, start));
  return JSON.parse(JSON.stringify(vm.runInNewContext(`(${literal})`, Object.create(null), { timeout: 1000 })));
}

/** Apply an RFC 6901 pointer mutation ("remove" or {set: value}) to a deep copy of `value`. */
export function mutate(value, pointer, mutation) {
  if (pointer === '') return mutation === 'remove' ? undefined : structuredClone(mutation.set);
  const copy = structuredClone(value);
  const keys = pointer.slice(1).split('/').map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'));
  let parent = copy;
  for (const key of keys.slice(0, -1)) {
    parent = parent?.[key];
    if (parent == null || typeof parent !== 'object') throw new Error(`pointer ${pointer} does not exist in the example`);
  }
  const last = keys.at(-1);
  if (mutation === 'remove') {
    if (!Object.hasOwn(parent, last)) throw new Error(`pointer ${pointer} does not exist in the example`);
    if (Array.isArray(parent)) parent.splice(Number(last), 1); else delete parent[last];
  } else {
    parent[last] = structuredClone(mutation.set);
  }
  return copy;
}
