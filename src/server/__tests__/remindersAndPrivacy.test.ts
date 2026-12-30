import assert from 'node:assert/strict';
import {
  buildDiscreetCycleNotification,
  formatLocalDate,
  formatLocalHHMM,
  isReminderCategoryEnabled,
  isSensitiveNotificationCategory,
  isWithinQuietHours,
  maskNotificationForDisplay,
  parseHHMMToMinutes,
} from '../../lib/reminderMath';
import {
  notificationSnoozeSchema,
  privacyLockUpdateSchema,
  privacyPinSetSchema,
  privacyPinVerifySchema,
} from '../validation';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

test('parseHHMMToMinutes parses valid times and rejects invalid values', () => {
  assert.equal(parseHHMMToMinutes('00:00'), 0);
  assert.equal(parseHHMMToMinutes('06:30'), 390);
  assert.equal(parseHHMMToMinutes('23:59'), 1439);
  assert.equal(parseHHMMToMinutes('24:00'), null);
  assert.equal(parseHHMMToMinutes('6:30'), null);
  assert.equal(parseHHMMToMinutes(''), null);
});

test('isWithinQuietHours handles overnight and daytime ranges accurately', () => {
  // Overnight 23:00 -> 06:00
  assert.equal(isWithinQuietHours('23:30', '23:00', '06:00'), true);
  assert.equal(isWithinQuietHours('02:15', '23:00', '06:00'), true);
  assert.equal(isWithinQuietHours('06:00', '23:00', '06:00'), false);
  assert.equal(isWithinQuietHours('14:00', '23:00', '06:00'), false);

  // Daytime 13:00 -> 15:00
  assert.equal(isWithinQuietHours('13:30', '13:00', '15:00'), true);
  assert.equal(isWithinQuietHours('15:00', '13:00', '15:00'), false);
  assert.equal(isWithinQuietHours('10:00', '13:00', '15:00'), false);
});

test('formatLocalDate and formatLocalHHMM convert UTC timestamp to timezone', () => {
  const sample = new Date('2026-12-29T20:00:00Z');
  assert.equal(formatLocalDate(sample, 'UTC'), '2026-12-29');
  assert.equal(formatLocalHHMM(sample, 'UTC'), '20:00');
  // Asia/Kolkata is UTC+5:30 -> next day 01:30
  assert.equal(formatLocalDate(sample, 'Asia/Kolkata'), '2026-12-30');
  assert.equal(formatLocalHHMM(sample, 'Asia/Kolkata'), '01:30');
});

test('isReminderCategoryEnabled supports exact keys and legacy aliases', () => {
  assert.equal(isReminderCategoryEnabled('cycle_discreet', ['cycle_discreet']), true);
  assert.equal(isReminderCategoryEnabled('cycle_discreet', ['reminder']), false);
  assert.equal(isReminderCategoryEnabled('reminder', ['Tasks']), true);
  assert.equal(isReminderCategoryEnabled('class', ['Classes']), true);
  assert.equal(isReminderCategoryEnabled('habit', []), false);
});

test('discreet cycle notification copy never exposes sensitive health terms', () => {
  for (const kind of ['approaching', 'logging', 'daily', 'personal'] as const) {
    const copy = buildDiscreetCycleNotification(kind);
    assert.doesNotMatch(`${copy.title} ${copy.body}`, /period|menstru|bleed|ovulat|fertile|symptom|cramp/i);
  }
});

test('maskNotificationForDisplay hides sensitive details only when locked', () => {
  assert.equal(isSensitiveNotificationCategory('cycle_discreet'), true);
  assert.equal(isSensitiveNotificationCategory('journal_private'), true);
  assert.equal(isSensitiveNotificationCategory('reminder'), false);

  const cycleNotif = { title: 'Personal check-in', body: 'Sensitive details here', category: 'cycle_discreet' };
  const masked = maskNotificationForDisplay(cycleNotif, true);
  assert.equal(masked.isMasked, true);
  assert.equal(masked.body, 'Unlock private modules to view details.');

  const unmasked = maskNotificationForDisplay(cycleNotif, false);
  assert.equal(unmasked.isMasked, false);
  assert.equal(unmasked.body, 'Sensitive details here');

  const taskNotif = { title: 'Submit lab report', body: 'Due today', category: 'reminder' };
  assert.equal(maskNotificationForDisplay(taskNotif, true).isMasked, false);
});

test('privacy PIN and snooze schemas validate bounds properly', () => {
  assert.equal(privacyPinSetSchema.safeParse({ pin: '1234' }).success, true);
  assert.equal(privacyPinSetSchema.safeParse({ pin: '123456', currentPin: '0000', autoLockMinutes: 30 }).success, true);
  assert.equal(privacyPinSetSchema.safeParse({ pin: '123' }).success, false);
  assert.equal(privacyPinSetSchema.safeParse({ pin: '1234567' }).success, false);
  assert.equal(privacyPinSetSchema.safeParse({ pin: 'abcd' }).success, false);

  assert.equal(privacyPinVerifySchema.safeParse({ pin: '4321' }).success, true);
  assert.equal(privacyLockUpdateSchema.safeParse({ autoLockMinutes: 15, maskNotificationsWhenLocked: true }).success, true);
  assert.equal(privacyLockUpdateSchema.safeParse({ autoLockMinutes: 2 }).success, false);

  assert.equal(notificationSnoozeSchema.safeParse({ minutes: 15 }).success, true);
  assert.equal(notificationSnoozeSchema.safeParse({ minutes: 1 }).success, false);
});

console.log(`\nAll ${passed} tests passed.`);
