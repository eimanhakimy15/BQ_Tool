import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('the login page and menu link to both legal pages', () => {
  const html = read('index.html');
  for (const page of ['privacy.html', 'terms.html']) assert.equal(html.split(`href="${page}"`).length - 1, 2, page);
});

test('the privacy policy names the Drive scope and Google Limited Use', () => {
  const page = read('privacy.html');
  assert.match(page, /drive\.file/);
  assert.match(page, /Limited Use requirements/);
});
