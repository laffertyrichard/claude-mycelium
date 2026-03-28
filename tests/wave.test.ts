import { describe, it, expect } from "vitest";
import {
	applyAgentResult,
	adaptAgentCount,
	reinforceTraversedEdges,
} from "../src/wave.js";
import { Field } from "../src/field.js";
import { DEFAULT_CONFIG } from "../src/config.js";
import type { AgentResult } from "../src/types.js";

describe("applyAgentResult", () => {
	it("adds new concepts as nodes", () => {
		const field = new Field();
		field.addNode({
			label: "Start",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});

		const result: AgentResult = {
			newConcepts: [
				{
					name: "New Discovery",
					description: "Something novel",
					promiseScore: 0.7,
				},
			],
			connections: [],
			keyInsight: "Found something new",
			assessment: "promising",
		};

		applyAgentResult(field, result, "start", 1, DEFAULT_CONFIG);

		expect(field.nodeCount).toBe(2);
		expect(field.hasNode("new-discovery")).toBe(true);
		expect(field.getNode("new-discovery")!.promise).toBe(0.7);
		// Edge from start to new discovery
		expect(field.getEdge("start", "new-discovery")).toBeDefined();
	});

	it("merges similar concepts instead of creating duplicates", () => {
		const field = new Field();
		field.addNode({
			label: "Consciousness",
			description: "The hard problem",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});

		const result: AgentResult = {
			newConcepts: [
				{
					name: "Consciousnes",
					description: "Nearly the same",
					promiseScore: 0.6,
				},
			],
			connections: [],
			keyInsight: "Rediscovered",
			assessment: "promising",
		};

		applyAgentResult(field, result, "consciousness", 1, DEFAULT_CONFIG);

		expect(field.nodeCount).toBe(1); // no new node
		expect(field.getNode("consciousness")!.promise).toBeGreaterThan(0.5);
	});

	it("creates connections between existing nodes", () => {
		const field = new Field();
		field.addNode({
			label: "Alpha",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addNode({
			label: "Beta",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});

		const result: AgentResult = {
			newConcepts: [],
			connections: [
				{
					from: "Alpha",
					to: "Beta",
					label: "relates to",
					insight: "They're connected",
				},
			],
			keyInsight: "Connection found",
			assessment: "promising",
		};

		applyAgentResult(field, result, "alpha", 1, DEFAULT_CONFIG);

		expect(field.getEdge("alpha", "beta")).toBeDefined();
	});

	it("deposits signals based on assessment", () => {
		const field = new Field();
		field.addNode({
			label: "Start",
			description: "",
			promise: 0,
			exhaustion: 0,
			createdByWave: 0,
		});

		const breakthroughResult: AgentResult = {
			newConcepts: [],
			connections: [],
			keyInsight: "Amazing",
			assessment: "breakthrough",
		};

		applyAgentResult(field, breakthroughResult, "start", 1, DEFAULT_CONFIG);

		const node = field.getNode("start")!;
		expect(node.promise).toBe(DEFAULT_CONFIG.depositScale.breakthrough);
		expect(node.exhaustion).toBe(DEFAULT_CONFIG.exhaustionDeposit);
	});

	it("deposits frustration for exhausted assessment", () => {
		const field = new Field();
		field.addNode({
			label: "Start",
			description: "",
			promise: 0,
			exhaustion: 0,
			createdByWave: 0,
		});

		const exhaustedResult: AgentResult = {
			newConcepts: [],
			connections: [],
			keyInsight: "Nothing new",
			assessment: "exhausted",
		};

		applyAgentResult(field, exhaustedResult, "start", 1, DEFAULT_CONFIG);

		const node = field.getNode("start")!;
		expect(node.frustration).toBe(DEFAULT_CONFIG.frustrationDeposit);
	});

	it("respects maxNodes limit", () => {
		const config = { ...DEFAULT_CONFIG, maxNodes: 2 };
		const field = new Field();
		field.addNode({
			label: "Existing A",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addNode({
			label: "Existing B",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});

		const result: AgentResult = {
			newConcepts: [
				{ name: "New", description: "Should not be added", promiseScore: 0.8 },
			],
			connections: [],
			keyInsight: "...",
			assessment: "promising",
		};

		applyAgentResult(field, result, "existing-a", 1, config);
		expect(field.nodeCount).toBe(2);
	});
});

describe("adaptAgentCount", () => {
	it("returns base count with no strong signals", () => {
		const count = adaptAgentCount(["promising", "promising"], DEFAULT_CONFIG);
		expect(count).toBe(DEFAULT_CONFIG.baseAgentsPerWave);
	});

	it("increases count after breakthroughs", () => {
		const count = adaptAgentCount(
			["breakthrough", "breakthrough", "promising"],
			DEFAULT_CONFIG,
		);
		expect(count).toBe(DEFAULT_CONFIG.baseAgentsPerWave + 2);
	});

	it("decreases count after exhaustion", () => {
		const count = adaptAgentCount(
			["exhausted", "exhausted", "promising"],
			DEFAULT_CONFIG,
		);
		expect(count).toBe(DEFAULT_CONFIG.baseAgentsPerWave - 1);
	});

	it("clamps to min/max", () => {
		const manyExhausted = adaptAgentCount(
			["exhausted", "exhausted", "exhausted", "exhausted", "exhausted"],
			DEFAULT_CONFIG,
		);
		expect(manyExhausted).toBeGreaterThanOrEqual(
			DEFAULT_CONFIG.minAgentsPerWave,
		);

		const manyBreakthroughs = adaptAgentCount(
			["breakthrough", "breakthrough", "breakthrough", "breakthrough"],
			DEFAULT_CONFIG,
		);
		expect(manyBreakthroughs).toBeLessThanOrEqual(
			DEFAULT_CONFIG.maxAgentsPerWave,
		);
	});

	it("returns base when adaptive is disabled", () => {
		const config = { ...DEFAULT_CONFIG, adaptiveAgentCount: false };
		const count = adaptAgentCount(["breakthrough", "breakthrough"], config);
		expect(count).toBe(config.baseAgentsPerWave);
	});
});

describe("reinforceTraversedEdges", () => {
	it("reinforces edges in agent contexts", () => {
		const field = new Field();
		field.addNode({
			label: "A",
			description: "",
			promise: 0,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addNode({
			label: "B",
			description: "",
			promise: 0,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addEdge({
			source: "a",
			target: "b",
			weight: 0.5,
			label: "x",
			createdByWave: 0,
		});

		const context = field.bfsContext("a", 2);
		reinforceTraversedEdges(field, [context], DEFAULT_CONFIG, 1);

		const edge = field.getEdge("a", "b")!;
		expect(edge.weight).toBeGreaterThan(0.5);
		expect(edge.lastTraversedWave).toBe(1);
	});
});
