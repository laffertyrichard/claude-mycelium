import { describe, it, expect } from "vitest";
import { detectConvergence } from "../src/convergence.js";
import { Field } from "../src/field.js";
import { DEFAULT_CONFIG } from "../src/config.js";

function buildConvergenceField(): Field {
	const field = new Field();

	// Create distant start nodes — each pair must be >= 2 hops apart
	// Layout: A -- bridge1 -- B -- bridge2 -- C
	field.addNode({
		label: "Start A",
		description: "",
		promise: 0.5,
		exhaustion: 0,
		createdByWave: 0,
	});
	field.addNode({
		label: "Bridge One",
		description: "",
		promise: 0.5,
		exhaustion: 0,
		createdByWave: 0,
	});
	field.addNode({
		label: "Start B",
		description: "",
		promise: 0.5,
		exhaustion: 0,
		createdByWave: 0,
	});
	field.addNode({
		label: "Bridge Two",
		description: "",
		promise: 0.5,
		exhaustion: 0,
		createdByWave: 0,
	});
	field.addNode({
		label: "Start C",
		description: "",
		promise: 0.5,
		exhaustion: 0,
		createdByWave: 0,
	});

	// Target node that multiple agents discovered
	const target = field.addNode({
		label: "Convergent Discovery",
		description: "Found by multiple agents",
		promise: 0.8,
		exhaustion: 0,
		createdByWave: 1,
	});

	// Chain: A -- bridge1 -- B -- bridge2 -- C
	// A-B distance = 2, B-C distance = 2, A-C distance = 4
	field.addEdge({
		source: "start-a",
		target: "bridge-one",
		weight: 0.5,
		label: "x",
		createdByWave: 0,
	});
	field.addEdge({
		source: "bridge-one",
		target: "start-b",
		weight: 0.5,
		label: "x",
		createdByWave: 0,
	});
	field.addEdge({
		source: "start-b",
		target: "bridge-two",
		weight: 0.5,
		label: "x",
		createdByWave: 0,
	});
	field.addEdge({
		source: "bridge-two",
		target: "start-c",
		weight: 0.5,
		label: "x",
		createdByWave: 0,
	});

	// Connect target to start nodes (these add 1-hop shortcuts but
	// convergence checks distance between START nodes, not to target)
	field.addEdge({
		source: "start-a",
		target: "convergent-discovery",
		weight: 0.5,
		label: "x",
		createdByWave: 1,
	});
	field.addEdge({
		source: "start-b",
		target: "convergent-discovery",
		weight: 0.5,
		label: "x",
		createdByWave: 1,
	});
	field.addEdge({
		source: "start-c",
		target: "convergent-discovery",
		weight: 0.5,
		label: "x",
		createdByWave: 1,
	});

	// Add deposit sources from distant start nodes
	(target.depositSources as Array<{ wave: number; startNodeId: string }>).push(
		{ wave: 1, startNodeId: "start-a" },
		{ wave: 2, startNodeId: "start-b" },
		{ wave: 3, startNodeId: "start-c" },
	);

	return field;
}

describe("detectConvergence", () => {
	it("detects convergence when threshold is met by distant sources", () => {
		const field = buildConvergenceField();
		const events = detectConvergence(field, DEFAULT_CONFIG, 4);

		expect(events.length).toBeGreaterThanOrEqual(1);
		const convergentEvent = events.find(
			(e) => e.nodeId === "convergent-discovery",
		);
		expect(convergentEvent).toBeDefined();
		expect(convergentEvent!.uniqueSources).toBeGreaterThanOrEqual(
			DEFAULT_CONFIG.convergenceThreshold,
		);
	});

	it("does not trigger convergence for nodes with few sources", () => {
		const field = new Field();
		field.addNode({
			label: "Lonely",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});

		const events = detectConvergence(field, DEFAULT_CONFIG, 1);
		expect(events).toHaveLength(0);
	});

	it("updates convergence signal on nodes", () => {
		const field = buildConvergenceField();
		detectConvergence(field, DEFAULT_CONFIG, 4);

		const node = field.getNode("convergent-discovery")!;
		expect(node.convergence).toBeGreaterThan(0.8);
	});
});
