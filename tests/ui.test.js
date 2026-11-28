import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { highlightCommand, catalogStats, stripTags } from '../js/core.js';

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

test('catalogStats counts categories, commands and playbooks', () => {
  assert.deepEqual(catalogStats([{ items: [1, 2] }, { items: [3] }], [{}]), { categories: 2, commands: 3, playbooks: 1 });
});
