import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOTION, MotionError, reveal, moveList, motionOff } from '../kit/motion/index.mjs';
import { renderSkeleton, measureShape, showSkeleton, SkeletonError, EXAMPLE_SHAPE, LIMITS } from '../kit/skeleton/index.mjs';

const css = (p) => readFileSync(new URL(`../kit/${p}`, import.meta.url), 'utf8');

test('motion: the stylesheet and the module name the same times and curves', () => {
  const text = css('motion/kit-motion.css'); for (const k of ['fast', 'base', 'slow']) assert.ok(text.includes(`--km-${k}: ${MOTION[k]}ms`), k); for (const k of ['out', 'in']) assert.ok(text.includes(`--km-${k}: ${MOTION[k]}`), k);
  assert.match(text, /prefers-reduced-motion: reduce\) \{ :root \{ --km-fast: 0ms; --km-base: 0ms; --km-slow: 0ms/);
});

test('motion: wrong calls are refused, a place without animation changes at once', async () => {
  for (const v of [undefined, null, 5, {}, [{}], ['a'], 'section']) assert.throws(() => reveal(v), (e) => e instanceof MotionError && /^elements must be an element or a list/.test(e.message)); await assert.rejects(() => moveList(null, () => {}), MotionError);
  const doc = { activeElement: null, defaultView: null }; const list = { nodeType: 1, ownerDocument: doc, children: [], contains: () => false };
  await assert.rejects(() => moveList(list, 5), /change must be a function/); await assert.rejects(() => moveList(list, () => {}, { speed: 1 }), /options\.speed is not an option/); await assert.rejects(() => moveList(list, () => {}, { duration: -1 }), /from 0 to 2000/);
  let done = false; await moveList(list, async () => { done = true; }); assert.equal(done, true); assert.equal(motionOff(doc), false); assert.doesNotThrow(() => reveal([]).destroy());
});

test('skeleton: blocks follow the width in per cent, the label is there and escaped', () => {
  const html = renderSkeleton(EXAMPLE_SHAPE, { label: '<b>"wait"' }); assert.match(html, /^<div class="kl" role="status" style="height:132px"><span class="kl-label">&lt;b&gt;&quot;wait&quot;<\/span>/);
  assert.equal(html.match(/<i /g).length, EXAMPLE_SHAPE.blocks.length); assert.ok(html.includes('left:5%;top:18px;width:37.5%;height:11px;border-radius:3px')); assert.match(renderSkeleton(EXAMPLE_SHAPE), />Loading</);
});

test('skeleton: a wrong shape is refused before anything is written', () => {
  const bad = (shape, message) => assert.throws(() => renderSkeleton(shape), (e) => e instanceof SkeletonError && message.test(e.message)); const s = EXAMPLE_SHAPE;
  bad(null, /shape must be/); bad({ ...s, width: 0 }, /shape must be/); bad({ ...s, blocks: [[1, 2, 3, 4]] }, /blocks\[0\] must hold five numbers/); bad({ ...s, blocks: [[1, 2, 3, 4, '9px"><img>']] }, /blocks\[0\]/); bad({ ...s, blocks: Array(LIMITS.blocks + 1).fill([1, 1, 1, 1, 1]) }, /limit is 400/);
  assert.throws(() => renderSkeleton(s, { label: '' }), /options\.label/); assert.throws(() => measureShape(null), SkeletonError); assert.throws(() => showSkeleton(null), SkeletonError);
});

test('the stylesheets ask for nothing from outside', () => { for (const p of ['motion/kit-motion.css', 'skeleton/kit-skeleton.css']) assert.doesNotMatch(css(p), /https?:|@import|url\(/); });
