import assert from 'node:assert/strict';
import test from 'node:test';
import { webLink } from '../src/utils/webLink.ts';

test('web links are completed, and anything that is not a web address is dropped', () => {
  assert.equal(webLink('linkedin.com/in/rahim'), 'https://linkedin.com/in/rahim');
  assert.equal(webLink(' https://www.linkedin.com/in/rahim/ '), 'https://www.linkedin.com/in/rahim/');
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', 'hello', '', undefined, null]) {
    assert.equal(webLink(bad), '', String(bad));
  }
});
