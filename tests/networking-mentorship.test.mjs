import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');

test('Firestore rules secure connection requests by ownership and status', () => {
  assert.match(rules, /match \/connectionRequests\/\{requestId\}/);
  assert.match(rules, /request\.resource\.data\.senderId == request\.auth\.uid/);
  assert.match(rules, /request\.resource\.data\.recipientId != request\.auth\.uid/);
  assert.match(rules, /request\.resource\.data\.status == 'PENDING'/);
  assert.match(rules, /resource\.data\.recipientId == request\.auth\.uid/);
  assert.match(rules, /request\.resource\.data\.status in \['ACCEPTED', 'DECLINED'\]/);
  assert.match(rules, /resource\.data\.senderId == request\.auth\.uid[\s\S]{0,400}request\.resource\.data\.status == 'CANCELLED'/);
});

test('Firestore rules secure mentorship requests with message validation and role authorization', () => {
  assert.match(rules, /match \/mentorshipRequests\/\{requestId\}/);
  assert.match(rules, /request\.resource\.data\.studentId == request\.auth\.uid/);
  assert.match(rules, /request\.resource\.data\.mentorId != request\.auth\.uid/);
  assert.match(rules, /request\.resource\.data\.message\.size\(\) >= 10/);
  assert.match(rules, /resource\.data\.mentorId == request\.auth\.uid/);
  assert.match(rules, /request\.resource\.data\.status in \['ACCEPTED', 'DECLINED', 'COMPLETED'\]/);
  assert.match(rules, /resource\.data\.studentId == request\.auth\.uid[\s\S]{0,400}request\.resource\.data\.status == 'CANCELLED'/);
});

test('Firestore rules permit networking and mentorship notification dispatches', () => {
  assert.match(rules, /request\.resource\.data\.type in \['CONNECTION', 'MENTORSHIP'\]/);
});

test('connections and mentorship have no second, unprotected path through the server', () => {
  assert.doesNotMatch(server, /\/api\/(connections|mentorship)\//);
  assert.doesNotMatch(server, /x-user-id/);
});
