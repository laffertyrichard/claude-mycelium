import type { Field } from "./field.js";
import type { SwarmConfig } from "./types.js";

export function decayField(field: Field, config: SwarmConfig): void {
	for (const node of field.allNodes) {
		node.promise *= config.decayPromise;
		node.exhaustion *= config.decayExhaustion;
		node.frustration *= config.decayFrustration;
		node.age += 1;

		if (node.promise < 0.01) node.promise = 0;
		if (node.exhaustion < 0.01) node.exhaustion = 0;
		if (node.frustration < 0.01) node.frustration = 0;
	}

	for (const edge of field.allEdges) {
		edge.weight *= config.decayEdgeWeight;
		edge.weight -= config.edgeIdleDecay;
		if (edge.weight < 0) edge.weight = 0;
	}
}
