import type { Field } from "./field.js";
import type { AgentResult, LocalContext, SwarmConfig } from "./types.js";
import { slugify } from "./field.js";
import { findBestMatch } from "./similarity.js";

export function applyAgentResult(
	field: Field,
	result: AgentResult,
	startNodeId: string,
	wave: number,
	config: SwarmConfig,
): void {
	for (const concept of result.newConcepts) {
		if (field.nodeCount >= config.maxNodes) break;

		const existingLabels = field.allNodes.map((n) => n.label);
		const match = findBestMatch(
			concept.name,
			existingLabels,
			config.similarityThreshold,
		);

		if (match === null) {
			const node = field.addNode({
				label: concept.name,
				description: concept.description,
				promise: concept.promiseScore,
				exhaustion: 0,
				createdByWave: wave,
			});
			field.addEdge({
				source: startNodeId,
				target: node.id,
				weight: 0.4,
				label: "discovered by exploration",
				createdByWave: wave,
			});
		} else {
			const existingNode = field.allNodes.find((n) => n.label === match);
			if (existingNode) {
				existingNode.promise = Math.min(
					1.0,
					existingNode.promise + concept.promiseScore * 0.5,
				);
				(
					existingNode.depositSources as Array<{
						wave: number;
						startNodeId: string;
					}>
				).push({ wave, startNodeId });
			}
		}
	}

	for (const conn of result.connections) {
		if (field.edgeCount >= config.maxEdges) break;

		const fromId = resolveNodeId(field, conn.from, config);
		const toId = resolveNodeId(field, conn.to, config);
		if (fromId === null || toId === null) continue;

		field.addEdge({
			source: fromId,
			target: toId,
			weight: 0.4,
			label: `${conn.label}: ${conn.insight}`,
			createdByWave: wave,
		});
	}

	const startNode = field.getNode(startNodeId);
	if (startNode) {
		const promiseAmount = config.depositScale[result.assessment];
		startNode.promise = Math.min(1.0, startNode.promise + promiseAmount);
		startNode.exhaustion = Math.min(
			1.0,
			startNode.exhaustion + config.exhaustionDeposit,
		);

		if (result.assessment === "exhausted") {
			startNode.frustration = Math.min(
				1.0,
				startNode.frustration + config.frustrationDeposit,
			);
		}

		(
			startNode.depositSources as Array<{ wave: number; startNodeId: string }>
		).push({ wave, startNodeId });
	}
}

function resolveNodeId(
	field: Field,
	reference: string,
	config: SwarmConfig,
): string | null {
	const directId = slugify(reference);
	if (field.hasNode(directId)) return directId;

	const existingLabels = field.allNodes.map((n) => n.label);
	const match = findBestMatch(
		reference,
		existingLabels,
		config.similarityThreshold,
	);
	if (match !== null) {
		const node = field.allNodes.find((n) => n.label === match);
		if (node) return node.id;
	}

	return null;
}

export function adaptAgentCount(
	assessments: ReadonlyArray<AgentResult["assessment"]>,
	config: SwarmConfig,
): number {
	if (!config.adaptiveAgentCount) return config.baseAgentsPerWave;

	const breakthroughs = assessments.filter((a) => a === "breakthrough").length;
	const exhausteds = assessments.filter((a) => a === "exhausted").length;

	let count = config.baseAgentsPerWave;
	if (breakthroughs >= 2) count = config.baseAgentsPerWave + 2;
	else if (exhausteds >= 2) count = config.baseAgentsPerWave - 1;

	return Math.max(
		config.minAgentsPerWave,
		Math.min(config.maxAgentsPerWave, count),
	);
}

export function reinforceTraversedEdges(
	field: Field,
	contexts: ReadonlyArray<LocalContext>,
	config: SwarmConfig,
	currentWave: number,
): void {
	const traversedEdgeIds = new Set<string>();
	for (const ctx of contexts) {
		for (const edge of ctx.edges) {
			traversedEdgeIds.add(edge.id);
		}
	}

	for (const edge of field.allEdges) {
		if (traversedEdgeIds.has(edge.id)) {
			edge.weight = Math.min(
				1.0,
				edge.weight + config.edgeTraversalReinforcement,
			);
			edge.lastTraversedWave = currentWave;
		}
	}
}
