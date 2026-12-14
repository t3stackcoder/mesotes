/** Fraction of a move completed at this point in the sequence, in either direction. */
export function ease(amount: number, [from, to]: readonly [number, number]) {
	const t = Math.min(Math.max((amount - from) / (to - from), 0), 1);
	return t * t * (3 - 2 * t);
}

/** Axial dimensions in metres. The lock turns only until its foot passes the nose. */
export const NOSE = -0.063;
export const NUT_FOOT = -0.046;
export const LOCK_PITCH = 0.002;
export const UNTHREAD: [number, number] = [0.045, 0.14];
export const ENGAGEMENT = NUT_FOOT - NOSE;

export function lockTurns(amount: number) {
	return ENGAGEMENT * ease(amount, UNTHREAD) / LOCK_PITCH;
}

/** Close views follow the part being removed. Keep the long pad pins in the
 * short dimension of a phone until the last move, when the pads part. */
export function detailFrame(amount: number, aspect: number) {
	const portrait = 1 - ease(aspect, [0.8, 1.5]);
	const cross = ease(amount, [0.14, 0.275]);
	const brake = ease(amount, [0.19, 0.33]);
	const lift = ease(amount, [0.3, 0.46]);
	const axle = ease(amount, [0.46, 0.71]);
	const pads = ease(amount, [0.8, 0.96]);
	const spread = ease(amount, [0.55, 0.71]);
	return {
		x: 0.12 * brake + 0.1 * lift - 0.07 * axle + 0.21 * pads,
		y: 0.34 - 0.04 * brake - 0.03 * lift + 0.02 * axle - 0.04 * pads,
		z: -0.1 + 0.41 * brake + 0.44 * axle - 0.24 * pads,
		alpha: -1.04 + 0.9 * cross - 0.19 * lift + 0.15 * axle - 0.38 * pads,
		beta: 1.38 - 0.32 * brake + 0.06 * axle - 0.46 * pads,
		span: 0.24 + 0.46 * cross - 0.22 * brake + 0.05 * lift + (0.05 + 0.36 * portrait) * spread
			- (0.2 + 0.26 * portrait) * pads
	};
}

/** A complete trip takes ten seconds, or two with an end button. */
const RAMP = 0.5;
const BRAKE = 0.18;

/**
 * Plan once per command. Integrating the ramps by time keeps the same path at
 * any refresh rate, including the frame that straddles a change of direction.
 */
export function journey(start: number, speed: number, to: 0 | 1, seconds: 2 | 10) {
	const sign = to === 1 ? 1 : -1;
	const pace = 1 / (seconds - RAMP);
	const incoming = speed * sign;
	const initial = Math.max(0, Math.min(incoming, pace));
	// Shorten the stop near an endpoint so the incoming move never overshoots.
	let brake = 0;
	if (incoming < 0) {
		const room = to === 1 ? start : 1 - start;
		brake = Math.min(BRAKE, 2 * room / -incoming);
	} else if (incoming > pace) {
		brake = Math.min(BRAKE, Math.abs(to - start) / incoming);
	}
	const from = start + sign * brake * (incoming + initial) / 2;
	const distance = Math.abs(to - from);
	const acceleration = Math.max(pace / RAMP, distance ? initial ** 2 / (2 * distance) : 0);
	const peak = Math.min(pace, Math.sqrt(distance * acceleration + initial ** 2 / 2));
	const rise = (peak - initial) / acceleration;
	const fall = peak / acceleration;
	const cruise = peak ? Math.max(0, (distance - (initial + peak) * rise / 2) / peak - fall / 2) : 0;
	const duration = brake + rise + cruise + fall;

	return (elapsed: number) => {
		const t = elapsed - brake;
		const left = duration - elapsed;
		if (left <= 1e-9) return { amount: to, speed: 0, done: true };
		if (elapsed === 0) return { amount: start, speed };
		if (t < 0) {
			const v = incoming + (initial - incoming) * elapsed / brake;
			return { amount: start + sign * (incoming + v) * elapsed / 2, speed: sign * v };
		}
		if (t < rise) {
			const v = initial + acceleration * t;
			return { amount: from + sign * (initial + v) * t / 2, speed: sign * v };
		}
		if (left < fall) return { amount: to - sign * acceleration * left ** 2 / 2, speed: sign * acceleration * left };
		return { amount: to - sign * peak * (left - fall / 2), speed: sign * peak };
	};
}

/** Approach the longer of the two spans without a sudden change in camera speed. */
export function frameSpan(diameter: number, length: number, aspect: number) {
	const across = length / Math.max(aspect, 1);
	const blend = diameter * 0.25;
	const overlap = Math.max(blend - Math.abs(across - diameter), 0);
	return Math.max(diameter, across) + overlap ** 2 / (4 * blend);
}
