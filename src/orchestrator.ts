import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { Field } from "./field.js";
import { DEFAULT_CONFIG } from "./config.js";
import { decayField } from "./decay.js";
import { selectPositions } from "./selection.js";
import { generatePersonality } from "./personality.js";
import { buildSystemPrompt, buildUserPrompt } from "./agent.js";
import {
	applyAgentResult,
	adaptAgentCount,
	reinforceTraversedEdges,
} from "./wave.js";
import { detectConvergence } from "./convergence.js";
import { pruneField } from "./pruning.js";
import { parseAgentResponse } from "./agent.js";
import type {
	SwarmConfig,
	AgentPersonality,
	LocalContext,
	ConvergenceEvent,
	WaveResult,
	DomainProfile,
} from "./types.js";

// --- State schema persisted to disk ---

interface OrchestratorState {
	readonly topic: string;
	readonly profile: string | null;
	readonly mode: "fast" | "rich";
	readonly maxWaves: number;
	readonly currentWave: number;
	readonly fieldJson: string;
	readonly waveHistory: ReadonlyArray<WaveResult>;
	readonly config: SwarmConfig;
}

// --- Output types written to stdout ---

interface AgentInstruction {
	readonly index: number;
	readonly role: string;
	readonly personality: AgentPersonality;
	readonly startNodeId: string;
	readonly systemPrompt: string;
	readonly userPrompt: string;
}

interface WaveOutput {
	readonly status: "wave";
	readonly wave: number;
	readonly agents: ReadonlyArray<AgentInstruction>;
}

interface DoneOutput {
	readonly status: "done";
	readonly wave: number;
	readonly reason: string;
}

interface ReportOutput {
	readonly status: "report";
	readonly topic: string;
	readonly totalWaves: number;
	readonly totalNodes: number;
	readonly totalEdges: number;
	readonly convergenceEvents: ReadonlyArray<ConvergenceEvent>;
	readonly topNodes: ReadonlyArray<{
		label: string;
		promise: number;
		convergence: number;
	}>;
	readonly waveHistory: ReadonlyArray<{
		wave: number;
		nodesAdded: number;
		edgesAdded: number;
		convergenceCount: number;
	}>;
}

// --- File paths ---

const STATE_DIR = "state";
const STATE_FILE = join(STATE_DIR, "field-state.json");

function resultsFile(wave: number): string {
	return join(STATE_DIR, `wave-${wave}-results.json`);
}

// --- Core functions ---

function loadState(): OrchestratorState {
	if (!existsSync(STATE_FILE)) {
		throw new Error(`No state file found at ${STATE_FILE}. Run 'init' first.`);
	}
	return JSON.parse(readFileSync(STATE_FILE, "utf-8")) as OrchestratorState;
}

function saveState(state: OrchestratorState): void {
	if (!existsSync(STATE_DIR)) {
		mkdirSync(STATE_DIR, { recursive: true });
	}
	writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function loadProfile(profileName: string): DomainProfile | undefined {
	const profilePath = join("profiles", `${profileName}.json`);
	if (existsSync(profilePath)) {
		return JSON.parse(readFileSync(profilePath, "utf-8")) as DomainProfile;
	}
	return undefined;
}

function getRoleName(personality: AgentPersonality): string {
	if (personality.explorationDrive > 0.7) return "SCOUT";
	if (personality.explorationDrive < 0.3) return "SPECIALIST";
	return "FORAGER";
}

function buildWaveInstructions(
	field: Field,
	wave: number,
	agentCount: number,
	config: SwarmConfig,
	profile?: DomainProfile,
): WaveOutput {
	const positions = selectPositions(field, agentCount, config);
	const agents: AgentInstruction[] = [];

	for (let i = 0; i < positions.length; i++) {
		const startNodeId = positions[i]!;
		const personality = generatePersonality(config);
		const context = field.bfsContext(
			startNodeId,
			personality.senseDepth,
			config.maxNodesInContext,
		);
		const systemPrompt = buildSystemPrompt(wave, i, personality, profile);
		const userPrompt = buildUserPrompt(context, profile);

		agents.push({
			index: i,
			role: getRoleName(personality),
			personality,
			startNodeId,
			systemPrompt,
			userPrompt,
		});
	}

	return { status: "wave", wave, agents };
}

// --- Commands ---

function init(args: {
	topic: string;
	profile?: string;
	mode?: "fast" | "rich";
	waves?: number;
}): void {
	const config = { ...DEFAULT_CONFIG };
	if (args.waves !== undefined) {
		(config as { maxWaves: number }).maxWaves = args.waves;
	}

	const field = new Field();
	const profile = args.profile ? loadProfile(args.profile) : undefined;

	// Create seed nodes from the topic
	const seedConcepts = generateSeeds(args.topic);
	for (const seed of seedConcepts) {
		field.addNode({
			label: seed.label,
			description: seed.description,
			promise: seed.promise,
			exhaustion: 0,
			createdByWave: 0,
		});
	}

	// Connect seeds in a ring so the graph is traversable
	const seedNodes = field.allNodes;
	for (let i = 0; i < seedNodes.length; i++) {
		const next = seedNodes[(i + 1) % seedNodes.length]!;
		field.addEdge({
			source: seedNodes[i]!.id,
			target: next.id,
			weight: 0.3,
			label: "seed connection",
			createdByWave: 0,
		});
	}

	const state: OrchestratorState = {
		topic: args.topic,
		profile: args.profile ?? null,
		mode: args.mode ?? "fast",
		maxWaves: config.maxWaves,
		currentWave: 1,
		fieldJson: field.toJSON(),
		waveHistory: [],
		config,
	};

	saveState(state);

	// Output wave 1 instructions
	const instructions = buildWaveInstructions(
		field,
		1,
		config.baseAgentsPerWave,
		config,
		profile,
	);

	// Save wave 1 metadata so advance can match results to agents
	const metaPath = join(STATE_DIR, "wave-1-meta.json");
	const meta = instructions.agents.map((a) => ({
		startNodeId: a.startNodeId,
		personality: a.personality,
	}));
	writeFileSync(metaPath, JSON.stringify(meta, null, 2));

	process.stdout.write(JSON.stringify(instructions));
}

function generateSeeds(
	topic: string,
): ReadonlyArray<{ label: string; description: string; promise: number }> {
	// Static seed generation — creates initial concepts from the topic.
	// Phase 4 will add LLM-generated seeds via an agent call.
	const words = topic
		.toLowerCase()
		.split(/\s+/)
		.filter((w) => w.length > 3);
	const coreConcept = words.length > 0 ? words.join(" ") : topic;

	return [
		{
			label: topic,
			description: `The central topic of exploration: ${topic}. This is the starting point for all investigation.`,
			promise: 0.8,
		},
		{
			label: `${coreConcept} foundations`,
			description: `The foundational principles and established knowledge underlying ${topic}.`,
			promise: 0.6,
		},
		{
			label: `${coreConcept} frontiers`,
			description: `The cutting edge and open questions in ${topic}. Where current understanding breaks down.`,
			promise: 0.7,
		},
		{
			label: `${coreConcept} applications`,
			description: `Practical applications and real-world implications of ${topic}.`,
			promise: 0.5,
		},
		{
			label: `${coreConcept} critics`,
			description: `Criticisms, counterarguments, and alternative perspectives on ${topic}.`,
			promise: 0.6,
		},
	];
}

function advance(): void {
	const state = loadState();
	const wave = state.currentWave;

	// Check termination
	if (wave > state.maxWaves) {
		const output: DoneOutput = {
			status: "done",
			wave: wave - 1,
			reason: `Reached maximum wave count (${state.maxWaves})`,
		};
		process.stdout.write(JSON.stringify(output));
		return;
	}

	// Load agent results for current wave
	const resultsPath = resultsFile(wave);
	if (!existsSync(resultsPath)) {
		throw new Error(
			`No results file found at ${resultsPath}. Dispatch agents and write results first.`,
		);
	}

	const rawResults = JSON.parse(
		readFileSync(resultsPath, "utf-8"),
	) as ReadonlyArray<string>;
	const field = Field.fromJSON(state.fieldJson);
	const config = state.config;
	const profile = state.profile ? loadProfile(state.profile) : undefined;

	// Parse the wave instruction from state to get agent metadata
	// We need the startNodeIds and personalities — rebuild them deterministically
	// by re-selecting positions with the same config.
	// However, since selection uses Math.random(), we need to store the agent metadata.
	// Better approach: read the agent instructions that were output during init/previous advance.
	// Simplest approach: store agent metadata alongside results.

	// For now, read agent metadata from a companion file
	const metaPath = join(STATE_DIR, `wave-${wave}-meta.json`);
	let agentMeta: ReadonlyArray<{
		startNodeId: string;
		personality: AgentPersonality;
	}>;

	if (existsSync(metaPath)) {
		agentMeta = JSON.parse(readFileSync(metaPath, "utf-8")) as ReadonlyArray<{
			startNodeId: string;
			personality: AgentPersonality;
		}>;
	} else {
		// Fallback: assign results to random nodes
		const positions = selectPositions(field, rawResults.length, config);
		agentMeta = positions.map((startNodeId) => ({
			startNodeId,
			personality: generatePersonality(config),
		}));
	}

	// Apply each agent's result
	const parsedResults: Array<{
		startNodeId: string;
		personality: AgentPersonality;
		result: ReturnType<typeof parseAgentResponse>;
	}> = [];
	const contexts: LocalContext[] = [];

	for (let i = 0; i < rawResults.length; i++) {
		const raw = rawResults[i]!;
		const meta = agentMeta[i] ?? {
			startNodeId: field.allNodes[0]?.id ?? "",
			personality: generatePersonality(config),
		};
		const result = parseAgentResponse(raw);

		parsedResults.push({
			startNodeId: meta.startNodeId,
			personality: meta.personality,
			result,
		});

		if (result) {
			applyAgentResult(field, result, meta.startNodeId, wave, config);
		}

		const context = field.bfsContext(
			meta.startNodeId,
			meta.personality.senseDepth,
			config.maxNodesInContext,
		);
		contexts.push(context);
	}

	// Reinforce traversed edges
	reinforceTraversedEdges(field, contexts, config, wave);

	// Detect convergence
	const convergenceEvents = detectConvergence(field, config, wave);

	// Decay signals
	decayField(field, config);

	// Prune if interval
	let pruneStats = { nodesRemoved: 0, edgesRemoved: 0 };
	if (wave % config.pruneInterval === 0) {
		pruneStats = pruneField(field, config);
	}

	// Compute wave result
	const nodesAddedBefore = Field.fromJSON(state.fieldJson).nodeCount;
	const waveResult: WaveResult = {
		wave,
		agentCount: rawResults.length,
		agentResults: parsedResults.map((p) => ({
			startNodeId: p.startNodeId,
			personality: p.personality,
			result: p.result,
		})),
		convergenceEvents,
		nodesAdded: field.nodeCount - nodesAddedBefore,
		edgesAdded: 0, // approximate — tracked for reporting
	};

	// Adapt agent count for next wave
	const assessments = parsedResults
		.map((p) => p.result?.assessment)
		.filter((a): a is NonNullable<typeof a> => a !== undefined);
	const nextAgentCount = adaptAgentCount(assessments, config);

	// Save updated state
	const nextWave = wave + 1;
	const updatedState: OrchestratorState = {
		...state,
		currentWave: nextWave,
		fieldJson: field.toJSON(),
		waveHistory: [...state.waveHistory, waveResult],
	};
	saveState(updatedState);

	// Check if done
	if (nextWave > state.maxWaves) {
		const output: DoneOutput = {
			status: "done",
			wave,
			reason: `Reached maximum wave count (${state.maxWaves})`,
		};
		process.stdout.write(JSON.stringify(output));
		return;
	}

	// Output next wave instructions
	const instructions = buildWaveInstructions(
		field,
		nextWave,
		nextAgentCount,
		config,
		profile,
	);

	// Save agent metadata for next wave so advance can match results to agents
	const nextMetaPath = join(STATE_DIR, `wave-${nextWave}-meta.json`);
	const nextMeta = instructions.agents.map((a) => ({
		startNodeId: a.startNodeId,
		personality: a.personality,
	}));
	writeFileSync(nextMetaPath, JSON.stringify(nextMeta, null, 2));

	process.stdout.write(JSON.stringify(instructions));
}

function report(): void {
	const state = loadState();
	const field = Field.fromJSON(state.fieldJson);

	const topNodes = field.allNodes
		.sort((a, b) => b.promise + b.convergence - (a.promise + a.convergence))
		.slice(0, 10)
		.map((n) => ({
			label: n.label,
			promise: n.promise,
			convergence: n.convergence,
		}));

	const allConvergenceEvents = state.waveHistory.flatMap(
		(w) => w.convergenceEvents,
	);

	const output: ReportOutput = {
		status: "report",
		topic: state.topic,
		totalWaves: state.currentWave - 1,
		totalNodes: field.nodeCount,
		totalEdges: field.edgeCount,
		convergenceEvents: allConvergenceEvents,
		topNodes,
		waveHistory: state.waveHistory.map((w) => ({
			wave: w.wave,
			nodesAdded: w.nodesAdded,
			edgesAdded: w.edgesAdded,
			convergenceCount: w.convergenceEvents.length,
		})),
	};

	process.stdout.write(JSON.stringify(output, null, 2));
}

// --- CLI entry point ---

function main(): void {
	const args = process.argv.slice(2);
	const command = args[0];

	switch (command) {
		case "init": {
			const topic = getArg(args, "--topic");
			if (!topic) {
				process.stderr.write("Error: --topic is required for init\n");
				process.exit(1);
			}
			const profile = getArg(args, "--profile") ?? undefined;
			const mode = (getArg(args, "--mode") ?? "fast") as "fast" | "rich";
			const wavesStr = getArg(args, "--waves");
			const waves = wavesStr ? parseInt(wavesStr, 10) : undefined;

			init({ topic, profile, mode, waves });
			break;
		}

		case "advance":
			advance();
			break;

		case "report":
			report();
			break;

		default:
			process.stderr.write(`Usage: orchestrator <init|advance|report>\n`);
			process.stderr.write(
				`  init --topic "..." [--profile name] [--mode fast|rich] [--waves N]\n`,
			);
			process.stderr.write(`  advance\n`);
			process.stderr.write(`  report\n`);
			process.exit(1);
	}
}

function getArg(args: string[], flag: string): string | null {
	const idx = args.indexOf(flag);
	if (idx === -1 || idx + 1 >= args.length) return null;
	return args[idx + 1]!;
}

main();
