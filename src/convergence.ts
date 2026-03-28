import type { Field } from "./field.js";
import type { SwarmConfig, ConvergenceEvent } from "./types.js";

export function detectConvergence(
	field: Field,
	config: SwarmConfig,
	currentWave: number,
): ReadonlyArray<ConvergenceEvent> {
	const events: ConvergenceEvent[] = [];

	for (const node of field.allNodes) {
		const sources = node.depositSources;
		if (sources.length < config.convergenceThreshold) {
			node.convergence = Math.min(
				1.0,
				sources.length / config.convergenceThreshold,
			);
			continue;
		}

		const distantSources = countDistantSources(
			sources,
			field,
			config.convergenceMinDistance,
		);
		const oldConvergence = node.convergence;
		node.convergence = Math.min(
			1.0,
			distantSources / config.convergenceThreshold,
		);

		if (node.convergence > 0.8 && oldConvergence <= 0.8) {
			events.push({
				nodeId: node.id,
				label: node.label,
				description: node.description,
				uniqueSources: distantSources,
				wave: currentWave,
			});
		}
	}

	return events;
}

function countDistantSources(
	sources: ReadonlyArray<{
		readonly wave: number;
		readonly startNodeId: string;
	}>,
	field: Field,
	minDistance: number,
): number {
	const startNodeIds = [...new Set(sources.map((s) => s.startNodeId))];

	let maxDistantCluster = 0;

	for (let i = 0; i < startNodeIds.length; i++) {
		const cluster = [startNodeIds[i]!];
		for (let j = 0; j < startNodeIds.length; j++) {
			if (i === j) continue;
			const candidate = startNodeIds[j]!;
			const isDistantFromAll = cluster.every(
				(existing) =>
					field.shortestPathLength(existing, candidate) >= minDistance,
			);
			if (isDistantFromAll) {
				cluster.push(candidate);
			}
		}
		maxDistantCluster = Math.max(maxDistantCluster, cluster.length);
	}

	return maxDistantCluster;
}
