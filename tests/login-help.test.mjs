import test from 'node:test';
import assert from 'node:assert/strict';
import { chromeLink, googleTrouble, inAppBrowser, passwordTrouble } from '../src/utils/loginHelp.ts';

const CHROME = 'Mozilla/5.0 (Linux; Android 13; RMX3760) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const MESSENGER = 'Mozilla/5.0 (Linux; Android 13; RMX3760; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/450.0.0;]';

test('browsers inside other apps are recognised, ordinary ones are not', () => {
  assert.equal(inAppBrowser(CHROME), '');
  assert.equal(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'), '');
  assert.equal(inAppBrowser(MESSENGER), 'Messenger');
  assert.equal(inAppBrowser(CHROME.replace('RMX3760)', 'RMX3760; wv)')), 'this app');
  assert.ok(chromeLink(MESSENGER, 'https://x.y/account?mode=login').startsWith('intent://x.y/account?mode=login#Intent'));
  assert.equal(chromeLink('iPhone', 'https://x.y/'), '');
});

test('every way Google can stop is explained, a closed window included', () => {
  for (const code of ['auth/popup-closed-by-user', 'auth/popup-blocked', 'auth/network-request-failed', 'auth/internal-error', '']) {
    const trouble = googleTrouble({ code }, CHROME);
    assert.ok(trouble.title && trouble.text && trouble.steps.includes('retry'), code);
  }
  assert.match(googleTrouble({ code: 'auth/internal-error' }, CHROME).text, /auth\/internal-error/);
  assert.deepEqual(googleTrouble({ code: 'auth/popup-blocked' }, MESSENGER).steps, ['browser']);
});

test('a wrong password offers Google, a new password and joining', () => {
  assert.deepEqual(passwordTrouble({ code: 'auth/invalid-credential' }).steps, ['google', 'reset', 'join']);
  assert.ok(!passwordTrouble({ code: 'auth/network-request-failed' }).steps.includes('join'));
});
