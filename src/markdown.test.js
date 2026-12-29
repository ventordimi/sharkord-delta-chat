import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isEmojiOnly, toHtml, toPlain } from './markdown.js';

const inline = (text) =>
  toHtml(text)
    .trim()
    .replace(/^<p>|<\/p>$/g, '');

test('knows the marks of Discord', () => {
  assert.equal(
    inline('**a** *b* ~~c~~ `d` _e_'),
    '<strong>a</strong> <em>b</em> <s>c</s> <code>d</code> <em>e</em>'
  );
  assert.equal(inline('__a__'), '<u>a</u>');
  assert.equal(inline('***a***'), '<strong><em>a</em></strong>');
  assert.equal(inline('__**a**__ b'), '<u><strong>a</strong></u> b');
  assert.equal(inline('\\*a\\*'), '*a*');
  assert.match(
    inline('x ||a **b**|| y'),
    /^x <span class="spoiler"[^>]*>a <strong>b<\/strong><\/span> y$/
  );
  assert.equal(toHtml('# a\n## b\n-# c'), '<h1>a</h1><h2>b</h2><p class="is-small">c</p>');
  assert.equal(toHtml('> a\nb'), '<blockquote><p>a</p></blockquote><p>b</p>');
  assert.equal(
    toHtml('x\n>>> a\n\nb'),
    '<p>x</p><blockquote><p>a</p><p><br></p><p>b</p></blockquote>'
  );
  assert.equal(
    toHtml('- a\n  - b\n- c\n3. d'),
    '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol start="3"><li>d</li></ol>'
  );
});

test('shows code in colours', () => {
  assert.match(toHtml('```js\nlet a\n```'), /<code><i class="code-kw">let<\/i> a<\/code>/);
  assert.match(toHtml('a\n```\n**b**\n```\nc'), /<p>a<\/p>.*<code>\*\*b\*\*<\/code>.*<p>c<\/p>/);
  assert.match(toHtml('```constructor\na\n```'), /<code>a<\/code>/);
});

test('leaves alone what is no mark', () => {
  assert.equal(inline('snake__case__name'), 'snake__case__name');
  assert.equal(inline('a || b'), 'a || b');
  assert.equal(inline('||||'), '||||');
  assert.equal(inline('2 * 3 * 4'), '2 * 3 * 4');
  assert.equal(inline('main.rs'), 'main.rs');
  assert.equal(inline('a\nb'), 'a<br>b');
  assert.equal(inline('a\n==='), 'a<br>===');
});

test('makes no element of what people write', () => {
  assert.equal(inline('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.doesNotMatch(toHtml('[a](javascript:alert(1)) [b](data:text/html,x)'), /<a/);
  assert.doesNotMatch(toHtml('![a](https://x.dev/a.png)'), /<img/);
  assert.doesNotMatch(toHtml('```"><script>\n1\n```'), /<script/);
  assert.doesNotMatch(toHtml('```html\n<script>1</script>\n```'), /<script/);
  assert.match(inline('https://x.dev/?a="b&c'), /href="https:\/\/x\.dev\/\?a=&quot;b&amp;c"/);
});

test('does not hang on many marks', () => {
  const start = performance.now();

  for (const mark of ['**', '||', '_', '`', '[', '~~', '> ', '```', '\\', '*_']) {
    toHtml(mark.repeat(19_000 / mark.length));
    toHtml(`${mark}a `.repeat(19_000 / (mark.length + 2)));
  }

  assert.ok(performance.now() - start < 6000, `${performance.now() - start}`);
});

test('finds messages of emojis only', () => {
  assert.ok(isEmojiOnly('👍🏽 ❤️'));
  assert.ok(!isEmojiOnly('12'));
  assert.ok(!isEmojiOnly('ok 👍'));
});

test('a line for a quote has no marks and hides what is hidden', () => {
  assert.equal(toPlain('**a** __b__ `c`\n\n- d\n- ||secret|| e'), 'a b c d ▒▒▒ e');
  assert.equal(toPlain('```js\nlet a;\n```'), 'let a;');
  assert.equal(toPlain(''), '');
});
