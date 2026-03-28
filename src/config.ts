import type { SwarmConfig } from "./types.js";

export const DEFAULT_CONFIG: SwarmConfig = {
	selectionK: 6,
	selectionN: 2,

	personalityDistribution: {
		explorationDrive: { mean: 0.4, stddev: 0.25 },
		temperature: { min: 0.6, max: 1.0 },
		senseDepth: { min: 1, max: 3 },
	},

	decayPromise: 0.997,
	decayExhaustion: 0.994,
	decayFrustration: 0.99,
	decayEdgeWeight: 0.998,
	edgeTraversalReinforcement: 0.02,
	edgeIdleDecay: 0.005,

	depositScale: {
		exhausted: 0.0,
		promising: 0.2,
		breakthrough: 0.5,
	},
	frustrationDeposit: 0.3,
	exhaustionDeposit: 0.15,

	convergenceMinDistance: 2,
	convergenceCooldownWaves: 3,
	convergenceThreshold: 3,

	adaptiveAgentCount: true,
	baseAgentsPerWave: 3,
	maxAgentsPerWave: 6,
	minAgentsPerWave: 2,

	pruneInterval: 5,
	minEdgeWeight: 0.05,
	minNodeSignal: 0.02,

	maxNodes: 100,
	maxEdges: 250,

	maxNodesInContext: 15,

	maxWaves: 30,
	interWaveDelay: 1000,

	similarityThreshold: 0.85,
};
