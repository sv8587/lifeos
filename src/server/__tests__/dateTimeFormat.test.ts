import assert from 'node:assert/strict';
import {
  APP_LOCALE,
  APP_TIMEZONE,
  formatDate,
  formatDateTime,
  formatMonthYear,
  formatTime,
  formatWeekdayDate,
  formatWeekdayShort,
  getNowTimeIst,
  getTodayIsoIst,
  isValidIsoDateString,
  maskDateDigits,
  maskTimeDigits,
  normalizeTime24Input,
  parseIndianDateInput,
} from '../../lib/dateTimeFormat';

// Locale and timezone constants
assert.equal(APP_LOCALE, 'en-IN');
assert.equal(APP_TIMEZONE, 'Asia/Kolkata');

// formatDate: pure date-only strings must never shift across timezones
assert.equal(formatDate('2027-01-05'), '05-01-2027');
assert.equal(formatDate('2026-12-30'), '30-12-2026');
assert.equal(formatDate('2027-08-15'), '15-08-2027');
assert.equal(formatDate('30-12-2026'), '30-12-2026');

// formatDate: UTC timestamps crossing midnight into IST (+05:30)
assert.equal(formatDate('2026-12-30T20:00:00Z'), '31-12-2026');
assert.equal(formatDate('2026-12-30T13:00:00Z'), '30-12-2026');

// formatDate: empty/null/invalid
assert.equal(formatDate(''), '—');
assert.equal(formatDate(null), '—');
assert.equal(formatDate(undefined), '—');
assert.equal(formatDate('not-a-date', 'N/A'), 'N/A');

// formatTime: strict 24-hour HH:mm, no AM/PM
assert.equal(formatTime('00:00'), '00:00');
assert.equal(formatTime('06:30'), '06:30');
assert.equal(formatTime('09:05:42'), '09:05');
assert.equal(formatTime('13:45'), '13:45');
assert.equal(formatTime('23:00'), '23:00');
assert.equal(formatTime('2026-12-30T13:00:00Z'), '18:30');
assert.equal(formatTime('2026-12-30T18:30:00Z'), '00:00');
assert.equal(/am|pm/i.test(formatTime('2026-12-30T13:00:00Z')), false);
assert.equal(formatTime(''), '—');
assert.equal(formatTime(null), '—');

// formatDateTime: "DD-MM-YYYY, HH:mm" in Asia/Kolkata
assert.equal(formatDateTime('2026-12-30T13:00:00Z'), '30-12-2026, 18:30');
assert.equal(formatDateTime('2026-12-30T20:15:00Z'), '31-12-2026, 01:45');
assert.equal(/am|pm/i.test(formatDateTime('2026-12-30T13:00:00Z')), false);
// Date-only string passed to formatDateTime stays DD-MM-YYYY without fabricated time
assert.equal(formatDateTime('2027-01-05'), '05-01-2027');
assert.equal(formatDateTime(null), '—');

// formatWeekdayDate, formatWeekdayShort, formatMonthYear
assert.equal(formatWeekdayDate('2026-12-30'), 'Wednesday, 30-12-2026');
assert.equal(formatWeekdayShort('2026-12-30'), 'Wed');
assert.equal(formatMonthYear('2026-12'), 'December 2026');
assert.equal(formatMonthYear('2027-01-05'), 'January 2027');

// getTodayIsoIst and getNowTimeIst crossing IST midnight
const utcLateNight = new Date('2026-12-30T20:00:00Z');
assert.equal(getTodayIsoIst(utcLateNight), '2026-12-31');
assert.equal(getNowTimeIst(utcLateNight), '01:30');

const utcAfternoon = new Date('2026-12-30T13:00:00Z');
assert.equal(getTodayIsoIst(utcAfternoon), '2026-12-30');
assert.equal(getNowTimeIst(utcAfternoon), '18:30');

// isValidIsoDateString & parseIndianDateInput
assert.equal(isValidIsoDateString('2027-01-05'), true);
assert.equal(isValidIsoDateString('2028-02-29'), true);
assert.equal(isValidIsoDateString('2027-02-29'), false);
assert.equal(isValidIsoDateString('2027-13-01'), false);

assert.equal(parseIndianDateInput('05-01-2027'), '2027-01-05');
assert.equal(parseIndianDateInput('29-02-2028'), '2028-02-29');
assert.equal(parseIndianDateInput('31-02-2027'), null);
assert.equal(parseIndianDateInput('32-01-2027'), null);
assert.equal(parseIndianDateInput('29-02-2027'), null);
assert.equal(parseIndianDateInput('2027-01-05'), null);

// normalizeTime24Input
assert.equal(normalizeTime24Input('06:30'), '06:30');
assert.equal(normalizeTime24Input('23:59:10'), '23:59');
assert.equal(normalizeTime24Input('24:00'), null);
assert.equal(normalizeTime24Input('12:60'), null);
assert.equal(normalizeTime24Input('6:30 AM'), null);

// Input masks
assert.equal(maskDateDigits('05012027'), '05-01-2027');
assert.equal(maskDateDigits('0501'), '05-01');
assert.equal(maskDateDigits('05'), '05');
assert.equal(maskTimeDigits('1830'), '18:30');
assert.equal(maskTimeDigits('09'), '09');

console.log('dateTimeFormat tests passed');
