import type { Field } from "./field.js";
import type { SwarmConfig } from "./types.js";

interface SignalLevels {
	readonly promise: number;
	readonly exhaustion: number;
	readonly frustration: number;
}

export function computeAttractiveness(
	signals: SignalLevels,
	config: SwarmConfig,
): number {
	const k = config.selectionK;
	const n = config.selectionN;
	const numerator = Math.pow(k + signals.promise, n);
	const denominator = Math.pow(k + signals.exhaustion + signals.frustration, n);
	return numerator / denominator;
}

export function selectPositions(
	field: Field,
	count: number,
	config: SwarmConfig,
): ReadonlyArray<string> {
	const nodes = field.allNodes;
	if (nodes.length === 0) return [];

	const actualCount = Math.min(count, nodes.length);
	const selected: string[] = [];
	const suppressedIds = new Set<string>();

	for (let pick = 0; pick < actualCount; pick++) {
		const candidates = nodes.filter((n) => !selected.includes(n.id));
		if (candidates.length === 0) break;

		const weights = candidates.map((node) => {
			const base = computeAttractiveness(node, config);
			const suppression = suppressedIds.has(node.id) ? 0.3 : 1.0;
			return base * suppression;
		});

		const totalWeight = weights.reduce((sum, w) => sum + w, 0);
		if (totalWeight === 0) break;

		let random = Math.random() * totalWeight;
		let chosenIdx = 0;
		for (let i = 0; i < weights.length; i++) {
			random -= weights[i]!;
			if (random <= 0) {
				chosenIdx = i;
				break;
			}
		}

		const chosen = candidates[chosenIdx]!;
		selected.push(chosen.id);

		for (const neighbor of field.getNeighbors(chosen.id)) {
			suppressedIds.add(neighbor.id);
		}
	}

	return selected;
}
