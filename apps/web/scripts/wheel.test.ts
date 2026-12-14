import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detailFrame, frameSpan, journey, LOCK_PITCH, lockTurns, NOSE, NUT_FOOT, UNTHREAD } from '../src/routes/wheel/playback.ts';

test('centre lock runs off the nose at the thread pitch and then stops turning', () => {
	assert.equal(lockTurns(UNTHREAD[0]), 0);
	assert.equal(lockTurns(0.5), 8.5);
	assert.equal(lockTurns(1), lockTurns(UNTHREAD[1]));
	assert.equal(NUT_FOOT - lockTurns(UNTHREAD[1]) * LOCK_PITCH, NOSE);
});

test('the camera moves continuously between the lock, brake, bearings and pads', () => {
	for (const aspect of [0.46, 1, 1.78]) {
		let last = detailFrame(0, aspect);
		for (let step = 1; step <= 1000; step++) {
			const pose = detailFrame(step / 1000, aspect);
			for (const k of Object.keys(pose) as (keyof typeof pose)[]) {
				assert.ok(Math.abs(last[k] - pose[k]) < 0.01);
			}
			last = pose;
		}
	}
});

test('both speeds finish on time and retrace the same poses', () => {
	for (const seconds of [2, 10] as const) {
		const out = journey(0, 0, 1, seconds);
		const back = journey(1, 0, 0, seconds);
		for (let frame = 0; frame < seconds * 60; frame++) {
			const t = frame / 60;
			assert.ok(!out(t).done);
			assert.ok(Math.abs(out(t).amount - back(seconds - t).amount) < 1e-10);
		}
		assert.deepEqual(out(seconds), { amount: 1, speed: 0, done: true });
		assert.deepEqual(back(seconds), { amount: 0, speed: 0, done: true });
	}
});

test('reversing a fast trip brakes once and changes direction within 200 ms', () => {
	for (const to of [0, 1] as const) {
		const start = to === 1 ? 0 : 1;
		const skip = journey(start, 0, to, 2);
		for (const time of [0.05, 0.94, 1.75, 1.99]) {
			const { amount, speed } = skip(time);
			const reverse = journey(amount, speed, start, 10);
			assert.equal(reverse(0).amount, amount);
			assert.equal(reverse(0).speed, speed);
			assert.ok(reverse(0.2).speed * speed < 0);
			for (let frame = 0; frame <= 24; frame++) {
				const pose = reverse(frame / 120);
				assert.ok(pose.amount >= 0 && pose.amount <= 1);
			}
			assert.equal(reverse(11).amount, start);
		}
	}
});

test('switching pace near an endpoint cannot carry a piece past its seat', () => {
	const { amount, speed } = journey(1, 0, 0, 2)(1.96);
	const slow = journey(amount, speed, 0, 10);
	let previous = amount;
	for (let t = 0; t <= 1; t += 0.001) {
		const current = slow(t).amount;
		assert.ok(current >= 0 && current <= previous);
		previous = current;
	}
	assert.equal(previous, 0);
});

test('portrait fits the entire axle and the landscape pullback blends into the limit', () => {
	const diameter = 0.694;
	const length = 1.95;
	const wide = frameSpan(diameter, length, 1.9);
	const narrow = frameSpan(diameter, length, 390 / 776);
	assert.equal(narrow, length);
	assert.equal(frameSpan(diameter, 0.27, 1.9), diameter);
	assert.ok(wide >= length / 1.9);
	for (let row = 0.4; row <= 1; row += 0.001) {
		const span = frameSpan(diameter, row, 1);
		assert.ok(span >= Math.max(row, diameter));
		const second = frameSpan(diameter, row + 0.001, 1) + frameSpan(diameter, row - 0.001, 1) - 2 * span;
		assert.ok(Math.abs(second) < 0.00001);
	}
});
