import type { Field } from "./field.js";
import type { SwarmConfig } from "./types.js";

export function pruneField(
	field: Field,
	config: SwarmConfig,
): { nodesRemoved: number; edgesRemoved: number } {
	let edgesRemoved = 0;
	let nodesRemoved = 0;

	for (const edge of field.allEdges) {
		if (edge.weight < config.minEdgeWeight) {
			if (!wouldDisconnect(field, edge.id)) {
				field.removeEdge(edge.id);
				edgesRemoved++;
			}
		}
	}

	for (const node of field.allNodes) {
		if (node.createdByWave === 0) continue;

		const hasEdges = field.allEdges.some(
			(e) => e.source === node.id || e.target === node.id,
		);
		if (hasEdges) continue;

		const maxSignal = Math.max(
			node.promise,
			node.exhaustion,
			node.frustration,
			node.convergence,
		);
		if (maxSignal < config.minNodeSignal) {
			field.removeNode(node.id);
			nodesRemoved++;
		}
	}

	return { nodesRemoved, edgesRemoved };
}

function wouldDisconnect(field: Field, edgeId: string): boolean {
	const edge = field.allEdges.find((e) => e.id === edgeId);
	if (!edge) return false;

	const sourceDegree = field.allEdges.filter(
		(e) =>
			e.id !== edgeId && (e.source === edge.source || e.target === edge.source),
	).length;
	const targetDegree = field.allEdges.filter(
		(e) =>
			e.id !== edgeId && (e.source === edge.target || e.target === edge.target),
	).length;

	return sourceDegree === 0 || targetDegree === 0;
}
