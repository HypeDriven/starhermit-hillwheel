import { createState, isVehicleId, step, TERMINAL, TICK_RATE } from './rules.js';

export const CUP_TRACKS = [
	{ id: 'cup-1', seed: 0xc01040, length: 220, roughness: 0.48, fuel: 100, fuelCans: 2, theme: 'meadow' },
	{ id: 'cup-2', seed: 0xc01022, length: 290, roughness: 0.73, fuel: 105, fuelCans: 3, theme: 'dusk' },
	{ id: 'cup-3', seed: 0xc0104c, length: 370, roughness: 0.87, fuel: 110, fuelCans: 4, theme: 'frost' },
];
const MAX_TRACK_TICKS = 60 * TICK_RATE;
const SYMBOLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function cupConfig(index, vehicleId) {
	const { id, theme, ...track } = CUP_TRACKS[index];
	return { ...track, vehicleId, mode: 'cup', maxTicks: MAX_TRACK_TICKS, checkpoints: 2 };
}

export function cupTimeMs(ticks) {
	return Math.round(ticks * 1000 / TICK_RATE);
}

export function encodeCupInputs(commands) {
	let input = '', bits = 0, buffer = 0;
	for (const command of commands) {
		const flags = Number(command.throttle > 0) + Number(command.brake > 0) * 2 + (Math.sign(command.tilt) + 1) * 4;
		buffer |= flags << bits;
		bits += 4;
		if (bits >= 6) {
			input += SYMBOLS[buffer & 63];
			buffer >>= 6;
			bits -= 6;
		}
	}
	if (bits) input += SYMBOLS[buffer];
	return { ticks: commands.length, input };
}

function replayCupTrack(index, vehicleId, record) {
	if (!record || !Number.isInteger(record.ticks) || record.ticks < 1 || record.ticks > MAX_TRACK_TICKS ||
		typeof record.input !== 'string' || record.input.length !== Math.ceil(record.ticks * 4 / 6)) return null;
	let buffer = 0, bits = 0, pos = 0;
	const state = createState(cupConfig(index, vehicleId));
	for (let tick = 0; tick < record.ticks; tick++) {
		if (state.terminalReason) return null;
		if (bits < 4) {
			const symbol = SYMBOLS.indexOf(record.input[pos++]);
			if (symbol < 0) return null;
			buffer |= symbol << bits;
			bits += 6;
		}
		const flags = buffer & 15;
		if (flags > 11) return null;
		step(state, { throttle: flags & 1, brake: (flags >> 1) & 1, tilt: (flags >> 2) - 1 });
		buffer >>= 4;
		bits -= 4;
	}
	return !buffer && state.terminalReason === TERMINAL.FINISHED && state.tick === record.ticks ? state.tick : null;
}

export function verifyCupTime(vehicleId, tracks) {
	if (!isVehicleId(vehicleId) || !Array.isArray(tracks) || tracks.length !== CUP_TRACKS.length) return null;
	let ticks = 0;
	for (let i = 0; i < tracks.length; i++) {
		const time = replayCupTrack(i, vehicleId, tracks[i]);
		if (time === null) return null;
		ticks += time;
	}
	return cupTimeMs(ticks);
}
