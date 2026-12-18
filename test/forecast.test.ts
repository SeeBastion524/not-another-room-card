import { test } from 'node:test';
import assert from 'node:assert/strict';
import { airingWindow, hourLabel, sameDay, type HourTemp } from '../src/core/forecast.js';

const H = 3_600_000;
// 12.07.2026 14:30 local time; forecast hours from 14:00 on
const now = new Date(2026, 6, 12, 14, 30).getTime();
const start = new Date(2026, 6, 12, 14, 0).getTime();
const day = (temps: number[]): HourTemp[] => temps.map((temp, i) => ({ t: start + i * H, temp }));

test('airing: later today – from the first hour ≥ 5 K cooler', () => {
  // 14 … 21 Uhr warm, 22 Uhr 18 °C, room 24 °C
  const hours = day([30, 30, 29, 28, 26, 24, 22, 20, 18, 17, 16, 16, 15, 15, 15, 16, 17, 19, 21, 24, 27, 29, 30, 31]);
  const w = airingWindow(hours, 24, now)!;
  assert.equal(new Date(w.from).getHours(), 22);
  assert.equal(new Date(w.to).getHours(), 8); // 7 Uhr still 19 °C (≤ 19), 8 Uhr 21 °C ends it
  assert.equal(w.open, false);
  assert.equal(w.coolest, 15);
  assert.ok(!sameDay(w.to, now));
});

test('airing: right now, until the window ends', () => {
  const hours = day([18, 18, 19, 25, 26, 27]);
  const w = airingWindow(hours, 24, now)!;
  assert.ok(w.from <= now);
  assert.equal(new Date(w.to).getHours(), 17);
});

test('airing: 5 K is the bar (4 K cooler is not worth it)', () => {
  assert.equal(airingWindow(day([20, 20, 20]), 24, now), undefined);
  assert.ok(airingWindow(day([19, 20, 20]), 24, now));
});

test('airing: none within 24 h (heat wave) → nothing; hours beyond 24 h are ignored', () => {
  const hours = day([...Array(25).fill(28), 15, 15]); // cool only from 15 Uhr tomorrow – beyond the 24 h
  assert.equal(airingWindow(hours, 24, now), undefined);
});

test('airing: a window reaching the end of the look-ahead is open (no "until")', () => {
  const hours = day(Array(30).fill(10));
  const w = airingWindow(hours, 24, now)!;
  assert.equal(w.open, true);
});

test('airing: gaps in the forecast end the window', () => {
  const hours: HourTemp[] = [{ t: start, temp: 10 }, { t: start + H, temp: 10 }, { t: start + 4 * H, temp: 10 }];
  const w = airingWindow(hours, 24, now)!;
  assert.equal(w.to, start + 2 * H);
});

test('hour label in the user language', () => {
  assert.match(hourLabel(start + 8 * H, 'de'), /22/);
});
