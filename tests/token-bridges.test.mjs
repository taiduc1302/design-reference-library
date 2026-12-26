// The design-system tokens under the names of shadcn/ui and Tailwind v4: every reference resolves, every pair is readable.
// Values are read from the stylesheets themselves, not from the generator or its data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync, cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FOLDER = 'components/fidelity/design-systems';
const read = (path) => readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n');
const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0);
const skip = python ? false : 'NOT_RUN: python not found on PATH';
const run = (script, ...args) => spawnSync(python, [join(ROOT, script), ...args], { encoding: 'utf8', cwd: ROOT, timeout: 120000 });
const catalogue = JSON.parse(read('catalog/visual-fidelity/design-systems.json')).systems;

/** What a page can look like: the selectors that apply, in the order of the cascade. */
const LOOKS = {
  city: { prefix: '--city-', states: { light: [':root'], variant: [':root', '.city-contrast-aa'] } },
  peaches: { prefix: '--peach-', states: { light: [':root'], variant: [':root', '.peach-contrast-aa'] } },
  'pbi-theme': { prefix: '--pbi-', states: { light: [':root'], dark: [':root', '.pbi-theme[data-mode="dark"]'] } },
};
const ROLES = ['card', 'popover', 'primary', 'secondary', 'muted', 'accent', 'destructive', 'sidebar', 'sidebar-primary', 'sidebar-accent'];
const LINES = ['background', 'foreground', ...ROLES.flatMap((r) => [r, `${r}-foreground`]), 'border', 'input', 'ring', 'chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'sidebar-border', 'sidebar-ring'];

/** Custom properties of the rules whose selector list holds one of `selectors`; later selectors win. */
function properties(css, selectors) {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => [sel.split(',').map((s) => s.trim()), body]);
  const out = {};
  for (const selector of selectors) {
    for (const [list, body] of rules) if (list.includes(selector)) for (const [, name, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[name] = value.trim();
  }
  return out;
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** role -> { token, value } in one state of one look, resolved as a browser would. */
function resolve(name, state) {
  const selectors = LOOKS[name].states[state];
  const tokens = properties(read(`${FOLDER}/${name}.css`), selectors);
  const roles = properties(read(`${FOLDER}/shadcn-${name}.css`), selectors);
  return Object.fromEntries(Object.entries(roles).map(([role, value]) => {
    const token = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
    assert.ok(token, `${name}: ${role} is a reference, not a value of its own: ${value}`);
    let found = tokens[token]; // a token may point to another one, as the engine's roles do to its slots
    for (let n = 0; n < 5 && /^var\(/.test(found ?? ''); n += 1) found = tokens[/^var\((--[\w-]+)\)$/.exec(found)?.[1]];
    return [role.slice(2), { token, value: found }];
  }));
}

test('every role is there and points to a token the stylesheet of the look declares', () => {
  assert.deepEqual(Object.keys(catalogue).sort(), Object.keys(LOOKS).sort());
  for (const [name, look] of Object.entries(LOOKS)) for (const state of Object.keys(look.states)) {
    const roles = resolve(name, state);
    assert.deepEqual(Object.keys(roles).filter((r) => r !== 'radius').sort(), [...LINES].sort(), `${name} ${state}`);
    for (const [role, { token, value }] of Object.entries(roles)) {
      assert.ok(token.startsWith(look.prefix), `${name}: --${role} uses ${token}`);
      assert.ok(value, `${name} ${state}: --${role} names ${token}, which ${name}.css does not declare`);
      if (role !== 'radius') assert.match(value, /^#[0-9a-f]{6}$/i, `${name}: ${token} is a colour`);
    }
  }
});

test('every text pair reaches 4.5:1, rings and field borders 3:1, in every mode and in the contrast variant', () => {
  let measured = 0;
  for (const [name, look] of Object.entries(LOOKS)) for (const state of Object.keys(look.states)) {
    const roles = resolve(name, state);
    const pairs = [['foreground', 'background', 4.5], ...ROLES.map((r) => [`${r}-foreground`, r, 4.5]), ...['background', 'card', 'popover'].map((bg) => ['muted-foreground', bg, 4.5]),
      ...['ring', 'input'].flatMap((fg) => ['background', 'card'].map((bg) => [fg, bg, 3])), ['sidebar-ring', 'sidebar', 3]];
    for (const [fg, bg, least] of pairs) {
      const found = contrast(roles[fg].value, roles[bg].value);
      assert.ok(found >= least, `${name} ${state}: ${fg} (${roles[fg].token}) on ${bg} (${roles[bg].token}) is ${found.toFixed(2)}:1, needs ${least}`);
      measured += 1;
    }
  }
  assert.equal(measured, 6 * 19);
});

test('a pair the DESIGN file lists as failing is not used for text, and stated ratios are the ones found here', () => {
  for (const [name, look] of Object.entries(LOOKS)) {
    const states = Object.keys(look.states).filter((s) => s !== 'variant');
    const design = read(`${FOLDER}/DESIGN-${name}.md`);
    const failing = [...design.matchAll(/^\| (?:(light|dark): )?([\w-]+) \| ([\w-]+) \| `(#\w+)` on `(#\w+)` \| (text|large|graphic) \| ([\d.]+) \| ([\d.]+) \|$/gm)];
    assert.ok(failing.length > 5, `${name}: the contrast table of the DESIGN file was read`);
    let stated = 0;
    for (const state of states) {
      const roles = resolve(name, state);
      const same = (a, b) => a.toLowerCase() === b.toLowerCase();
      for (const role of ['', ...ROLES.map((r) => `${r}-`)]) {
        const [fg, bg] = [roles[`${role}foreground`], roles[role ? role.slice(0, -1) : 'background']];
        const bad = failing.find(([, mode, , , f, b, kind]) => (mode ?? 'light') === state && kind === 'text' && same(f, fg.value) && same(b, bg.value));
        assert.equal(bad, undefined, `${name} ${state}: ${role}foreground is a pair the DESIGN file calls too faint: ${bad?.[0]}`);
      }
      for (const row of catalogue[name].contrast.filter((c) => (c.mode ?? 'light') === state)) {
        for (const [role, { value }] of Object.entries(roles).filter(([r]) => r.endsWith('foreground'))) {
          const ground = roles[role === 'foreground' ? 'background' : role.slice(0, -'-foreground'.length)];
          if (!same(row.fg_value, value) || !same(row.bg_value, ground.value)) continue;
          assert.ok(Math.abs(row.ratio - contrast(value, ground.value)) < 0.011, `${name} ${state} ${role}: ${row.ratio}`);
          stated += 1;
        }
      }
    }
    assert.ok(stated >= 3, `${name}: ${stated} of its text pairs are stated in the catalogue of the look`);
  }
});

test('the document says where the white label of the shadcn/ui Button and Badge cannot be read on the red', () => {
  const doc = read('docs/TOKEN_NAME_MAPPING.md');
  for (const [name, look] of Object.entries(LOOKS)) {
    const section = doc.split(`\n## ${catalogue[name].title}\n`)[1].split('\n## ')[0];
    const found = Object.keys(look.states).map((state) => Math.floor(contrast('#FFFFFF', resolve(name, state).destructive.value) * 100) / 100);
    const cells = found.map((v) => `${v.toFixed(2)}${v < 4.5 ? ' (below)' : ''}`).join(' | ');
    assert.ok(section.includes(`| white (\`text-white\` of the shadcn/ui Button and Badge) | \`destructive\` | ${cells} |`), `${name}: ${cells}`);
    assert.equal(section.includes('write `text-destructive-foreground` there instead'), found.some((v) => v < 4.5), `${name}: the note stands where it is needed`);
  }
});

test('the Tailwind block names every role once and only things that exist', () => {
  for (const [name, look] of Object.entries(LOOKS)) {
    const css = read(`${FOLDER}/tailwind-${name}.css`).replace(/\/\*[\s\S]*?\*\//g, '').trim();
    const block = /^@theme inline \{\n([\s\S]*)\}$/.exec(css);
    assert.ok(block, `${name}: one @theme inline block and nothing else`);
    const theme = Object.fromEntries([...block[1].matchAll(/^  (--[\w-]+): var\((--[\w-]+)\);$/gm)].map((m) => [m[1], m[2]]));
    assert.equal(Object.keys(theme).length, block[1].trim().split('\n').length, `${name}: every line is a reference`);
    for (const role of LINES) assert.equal(theme[`--color-${role}`], `--${role}`, `${name}: ${role}`);
    const tokens = properties(read(`${FOLDER}/${name}.css`), [':root']);
    for (const [key, target] of Object.entries(theme).filter(([k]) => !k.startsWith('--color-'))) {
      assert.match(key, /^--(radius-(sm|md|lg|xl)|font-(sans|serif))$/, `${name}: ${key} is a Tailwind theme name`);
      assert.ok(target.startsWith(look.prefix) && tokens[target], `${name}: ${key} names ${target}`);
    }
    // rounded-lg and --radius are the same corner, so that components with and without Tailwind agree.
    if (theme['--radius-lg']) assert.equal(theme['--radius-lg'], resolve(name, 'light').radius.token, name);
  }
});

test('the files are what the generator writes; it stops at a missing token and at an unreadable pair', { skip }, () => {
  const current = run('scripts/build_token_bridges.py', '--check');
  assert.equal(current.status, 0, current.stderr);
  assert.match(current.stdout, /^OK: 7 files are current/);
  const folder = mkdtempSync(join(tmpdir(), 'drl-tokens-'));
  try {
    for (const path of [FOLDER, 'catalog/visual-fidelity/design-systems.json', 'catalog/visual-fidelity/token-bridges.meta.json', 'scripts/build_token_bridges.py', 'docs/TOKEN_NAME_MAPPING.md']) {
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      cpSync(join(ROOT, path), join(folder, path), { recursive: true });
    }
    const meta = join(folder, 'catalog/visual-fidelity/token-bridges.meta.json');
    const original = readFileSync(meta, 'utf8');
    const check = () => spawnSync(python, [join(folder, 'scripts/build_token_bridges.py'), '--check'], { encoding: 'utf8' });
    assert.equal(check().status, 0);
    writeFileSync(meta, original.replace('"muted-foreground": "text-secondary"', '"muted-foreground": "text-muted"'));
    assert.match(check().stderr, /city: light: muted-foreground \(text-muted\) on muted \(canvas\) is 2\.66:1, needs 4\.5/);
    writeFileSync(meta, original.replace('"primary": "accent"', '"primary": "brand"'));
    assert.match(check().stderr, /primary names the token brand: --city-brand is not declared/);
    writeFileSync(meta, original.replace('"card": "surface"', '"card": "surface-tint"'));
    assert.match(check().stderr, /STALE: .*shadcn-city\.css/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('the export of a design system carries the files, and the item list names them', { skip }, () => {
  const folder = mkdtempSync(join(tmpdir(), 'drl-tokens-'));
  try {
    const done = run('scripts/export_component.py', '--id', Object.keys(LOOKS).map((n) => `design-system-${n}`).join(','), '--out', folder);
    assert.equal(done.status, 0, done.stderr);
    const root = join(folder, 'design-reference-library');
    const manifest = JSON.parse(readFileSync(join(root, 'MANIFEST.json'), 'utf8'));
    for (const name of Object.keys(LOOKS)) {
      const files = manifest.items.find((i) => i.id === `design-system-${name}`).token_names;
      assert.deepEqual(files, [`${FOLDER}/shadcn-${name}.css`, `${FOLDER}/tailwind-${name}.css`]);
      for (const file of files) assert.ok(existsSync(join(root, file)), file);
    }
    const item = spawnSync(python, [join(root, 'skill/design-reference-library/scripts/library_items.py'), 'design-system-city'], { encoding: 'utf8', cwd: folder });
    assert.match(item.stdout, /^  names: +\S+shadcn-city\.css, \S+tailwind-city\.css  the tokens under the names of shadcn\/ui and Tailwind v4/m, item.stdout);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
