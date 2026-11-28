import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { highlightCommand, catalogStats, applyVars, stripTags } from '../js/core.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8'));
const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

test('highlightCommand marks program, flags and strings', () => {
  assert.equal(
    highlightCommand('grep -i "error" log'),
    '<span class="tk-bin">grep</span> <span class="tk-flag">-i</span> <span class="tk-str">"error"</span> log',
  );
});

test('highlightCommand restarts the program after sudo, pipes and &&', () => {
  const html = highlightCommand('sudo apt update && ps aux | sort');
  for (const bin of ['sudo', 'apt', 'ps', 'sort']) assert.ok(html.includes(`<span class="tk-bin">${bin}</span>`), bin);
  assert.ok(html.includes('<span class="tk-op">&amp;&amp;</span>'));
});

test('highlightCommand escapes HTML', () => {
  const html = highlightCommand('echo <img src=x> "<b>"');
  assert.ok(!html.includes('<img') && !html.includes('<b>'));
});

test('highlightCommand never changes the visible text of any real command', () => {
  const cmds = [
    ...read('data.json').flatMap((c) => c.items.map((i) => i.cmd)),
    ...read('playbooks.json').flatMap((p) => p.steps.map((s) => s.cmd)),
  ];
  for (const cmd of cmds) assert.equal(unescape(stripTags(highlightCommand(cmd))), cmd);
});

const OWN_TAGS = /<span class="tk-(?:bin|flag|str|op|com)">|<\/span>/g;

const hostileCommands = [
  ['multiline single quotes', "echo 'a\n<img src=x onerror=alert(1)>'"],
  ['user value inside multiline quotes', applyVars("printf '%s\n{{dominio}}'", { dominio: '<img src=x onerror=alert(1)>' })],
  ['comment with apostrophe', "ls # don't\n<b>x</b> '"],
  ['multiline double quotes', 'echo "a & b\n<b>c</b>"'],
  ['unterminated quote', 'echo "a\n<b>c</b>'],
];
for (const [name, cmd] of hostileCommands) {
  test(`highlightCommand emits only its own tags: ${name}`, () => {
    const html = highlightCommand(cmd);
    assert.ok(!html.replace(OWN_TAGS, '').includes('<'), html);
    assert.equal(unescape(html.replace(OWN_TAGS, '')), cmd);
  });
}

test('highlightCommand classifies a multiline quoted text as a string', () => {
  assert.ok(highlightCommand('echo "a\nb"').includes('<span class="tk-str">"a\nb"</span>'));
});

test('highlightCommand ends a comment at the line break', () => {
  assert.equal(
    highlightCommand("ls # don't\ncat 'a'"),
    '<span class="tk-bin">ls</span> <span class="tk-com"># don\'t</span>\n<span class="tk-bin">cat</span> <span class="tk-str">\'a\'</span>',
  );
});

test('highlightCommand does not treat # inside a word as a comment', () => {
  assert.ok(!highlightCommand('echo ${#var}').includes('tk-com'));
});

test('highlightCommand keeps placeholders intact inside a multiline string', () => {
  assert.ok(highlightCommand("echo 'a\n{{dominio}}'").includes('{{dominio}}'));
});

test('catalogStats counts categories, commands and playbooks', () => {
  assert.deepEqual(catalogStats([{ items: [1, 2] }, { items: [3] }], [{}]), { categories: 2, commands: 3, playbooks: 1 });
});
