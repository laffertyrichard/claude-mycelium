// === Core Data Model ===

export interface FieldNode {
	readonly id: string;
	readonly label: string;
	readonly description: string;
	readonly nodeType?: string;

	promise: number;
	exhaustion: number;
	frustration: number;
	convergence: number;

	readonly depositSources: Array<{
		readonly wave: number;
		readonly startNodeId: string;
	}>;
	readonly createdByWave: number;
	age: number;
}

export interface FieldEdge {
	readonly id: string;
	readonly source: string;
	readonly target: string;
	weight: number;
	label: string;
	readonly createdByWave: number;
	lastTraversedWave: number;
}

export interface AgentPersonality {
	readonly explorationDrive: number;
	readonly temperature: number;
	readonly senseDepth: number;
}

export interface AgentResult {
	readonly newConcepts: ReadonlyArray<{
		readonly name: string;
		readonly description: string;
		readonly promiseScore: number;
	}>;
	readonly connections: ReadonlyArray<{
		readonly from: string;
		readonly to: string;
		readonly label: string;
		readonly insight: string;
	}>;
	readonly keyInsight: string;
	readonly assessment: "promising" | "exhausted" | "breakthrough";
}

export interface ConvergenceEvent {
	readonly nodeId: string;
	readonly label: string;
	readonly description: string;
	readonly uniqueSources: number;
	readonly wave: number;
}

export interface WaveResult {
	readonly wave: number;
	readonly agentCount: number;
	readonly agentResults: ReadonlyArray<{
		readonly startNodeId: string;
		readonly personality: AgentPersonality;
		readonly result: AgentResult | null;
	}>;
	readonly convergenceEvents: ReadonlyArray<ConvergenceEvent>;
	readonly nodesAdded: number;
	readonly edgesAdded: number;
}

export interface LocalContext {
	readonly nodes: ReadonlyArray<FieldNode & { readonly distance: number }>;
	readonly edges: ReadonlyArray<FieldEdge>;
}

// === Domain Profile ===

export interface DomainProfile {
	readonly name: string;
	readonly description: string;
	readonly version: number;
	readonly seedGeneration: { readonly instructions: string };
	readonly nodeTypes: ReadonlyArray<string>;
	readonly signalSemantics: {
		readonly promise: string;
		readonly exhaustion: string;
		readonly frustration: string;
		readonly convergence: string;
	};
	readonly personalities: {
		readonly scout: string;
		readonly forager: string;
		readonly specialist: string;
	};
	readonly assessmentCriteria: {
		readonly breakthrough: string;
		readonly promising: string;
		readonly exhausted: string;
	};
}

// === Configuration ===

export interface SwarmConfig {
	readonly selectionK: number;
	readonly selectionN: number;

	readonly personalityDistribution: {
		readonly explorationDrive: {
			readonly mean: number;
			readonly stddev: number;
		};
		readonly temperature: { readonly min: number; readonly max: number };
		readonly senseDepth: { readonly min: number; readonly max: number };
	};

	readonly decayPromise: number;
	readonly decayExhaustion: number;
	readonly decayFrustration: number;
	readonly decayEdgeWeight: number;
	readonly edgeTraversalReinforcement: number;
	readonly edgeIdleDecay: number;

	readonly depositScale: {
		readonly exhausted: number;
		readonly promising: number;
		readonly breakthrough: number;
	};
	readonly frustrationDeposit: number;
	readonly exhaustionDeposit: number;

	readonly convergenceMinDistance: number;
	readonly convergenceCooldownWaves: number;
	readonly convergenceThreshold: number;

	readonly adaptiveAgentCount: boolean;
	readonly baseAgentsPerWave: number;
	readonly maxAgentsPerWave: number;
	readonly minAgentsPerWave: number;

	readonly pruneInterval: number;
	readonly minEdgeWeight: number;
	readonly minNodeSignal: number;

	readonly maxNodes: number;
	readonly maxEdges: number;

	readonly maxNodesInContext: number;

	readonly maxWaves: number;
	readonly interWaveDelay: number;

	readonly similarityThreshold: number;
}
