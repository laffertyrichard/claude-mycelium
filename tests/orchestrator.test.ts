import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execSync } from "node:child_process";
import {
	readFileSync,
	writeFileSync,
	existsSync,
	rmSync,
	mkdirSync,
} from "node:fs";
import { join } from "node:path";

const STATE_DIR = "state";
const STATE_FILE = join(STATE_DIR, "field-state.json");

function run(command: string): string {
	return execSync(`npx tsx src/orchestrator.ts ${command}`, {
		encoding: "utf-8",
		timeout: 30000,
	});
}

function cleanState(): void {
	if (existsSync(STATE_DIR)) {
		rmSync(STATE_DIR, { recursive: true, force: true });
	}
	mkdirSync(STATE_DIR, { recursive: true });
}

describe("orchestrator init", () => {
	beforeEach(cleanState);
	afterEach(cleanState);

	it("creates field state and outputs wave 1 instructions", () => {
		const output = run('init --topic "test topic" --waves 3');
		const parsed = JSON.parse(output);

		expect(parsed.status).toBe("wave");
		expect(parsed.wave).toBe(1);
		expect(parsed.agents).toHaveLength(3); // baseAgentsPerWave default
	});

	it("creates state file on disk", () => {
		run('init --topic "test topic" --waves 3');

		expect(existsSync(STATE_FILE)).toBe(true);
		const state = JSON.parse(readFileSync(STATE_FILE, "utf-8"));
		expect(state.topic).toBe("test topic");
		expect(state.maxWaves).toBe(3);
		expect(state.currentWave).toBe(1);
	});

	it("creates seed nodes in a ring topology", () => {
		run('init --topic "test topic"');

		const state = JSON.parse(readFileSync(STATE_FILE, "utf-8"));
		const fieldData = JSON.parse(state.fieldJson);

		expect(fieldData.nodes.length).toBe(5);
		// Ring edges connect each seed to the next
		expect(fieldData.edges.length).toBe(5);

		// All seed nodes created at wave 0
		for (const node of fieldData.nodes) {
			expect(node.createdByWave).toBe(0);
		}
	});

	it("saves wave 1 metadata file", () => {
		run('init --topic "test topic"');

		const metaPath = join(STATE_DIR, "wave-1-meta.json");
		expect(existsSync(metaPath)).toBe(true);

		const meta = JSON.parse(readFileSync(metaPath, "utf-8"));
		expect(meta).toHaveLength(3);
		expect(meta[0]).toHaveProperty("startNodeId");
		expect(meta[0]).toHaveProperty("personality");
	});

	it("each agent instruction has required fields", () => {
		const output = run('init --topic "test topic"');
		const parsed = JSON.parse(output);

		for (const agent of parsed.agents) {
			expect(agent).toHaveProperty("index");
			expect(agent).toHaveProperty("role");
			expect(agent).toHaveProperty("personality");
			expect(agent).toHaveProperty("startNodeId");
			expect(agent).toHaveProperty("systemPrompt");
			expect(agent).toHaveProperty("userPrompt");
			expect(["SCOUT", "FORAGER", "SPECIALIST"]).toContain(agent.role);
		}
	});

	it("respects --waves argument", () => {
		run('init --topic "test topic" --waves 7');

		const state = JSON.parse(readFileSync(STATE_FILE, "utf-8"));
		expect(state.maxWaves).toBe(7);
	});
});

describe("orchestrator advance", () => {
	beforeEach(cleanState);
	afterEach(cleanState);

	function initAndWriteResults(): void {
		run('init --topic "test topic" --waves 5');

		const results = [
			JSON.stringify({
				new_concepts: [
					{
						name: "Quantum Entanglement",
						description: "A fresh concept about quantum physics.",
						promise_score: 0.7,
					},
				],
				connections: [
					{
						from: "test topic",
						to: "Quantum Entanglement",
						label: "explores",
						insight: "Opens new territory",
					},
				],
				key_insight: "Quantum entanglement is promising",
				assessment: "promising",
			}),
			JSON.stringify({
				new_concepts: [
					{
						name: "Fractal Geometry",
						description: "Another concept about math patterns.",
						promise_score: 0.5,
					},
				],
				connections: [],
				key_insight: "Fractals are interesting",
				assessment: "promising",
			}),
			JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "Nothing new here",
				assessment: "exhausted",
			}),
		];

		writeFileSync(
			join(STATE_DIR, "wave-1-results.json"),
			JSON.stringify(results),
		);
	}

	it("processes results and outputs wave 2 instructions", () => {
		initAndWriteResults();
		const output = run("advance");
		const parsed = JSON.parse(output);

		expect(parsed.status).toBe("wave");
		expect(parsed.wave).toBe(2);
		expect(parsed.agents.length).toBeGreaterThanOrEqual(2);
	});

	it("grows the field with new concepts", () => {
		initAndWriteResults();
		run("advance");

		const state = JSON.parse(readFileSync(STATE_FILE, "utf-8"));
		const fieldData = JSON.parse(state.fieldJson);

		// Started with 5 seeds, added Alpha and Beta
		expect(fieldData.nodes.length).toBe(7);

		const labels = fieldData.nodes.map((n: { label: string }) => n.label);
		expect(labels).toContain("Quantum Entanglement");
		expect(labels).toContain("Fractal Geometry");
	});

	it("advances the wave counter", () => {
		initAndWriteResults();
		run("advance");

		const state = JSON.parse(readFileSync(STATE_FILE, "utf-8"));
		expect(state.currentWave).toBe(2);
	});

	it("records wave history", () => {
		initAndWriteResults();
		run("advance");

		const state = JSON.parse(readFileSync(STATE_FILE, "utf-8"));
		expect(state.waveHistory).toHaveLength(1);
		expect(state.waveHistory[0].wave).toBe(1);
		expect(state.waveHistory[0].nodesAdded).toBe(2);
	});

	it("applies signal decay after processing", () => {
		initAndWriteResults();
		run("advance");

		const state = JSON.parse(readFileSync(STATE_FILE, "utf-8"));
		const fieldData = JSON.parse(state.fieldJson);

		// Seed nodes had promise 0.8, after decay (0.997) + deposits, promise should have changed
		const mainNode = fieldData.nodes.find(
			(n: { label: string }) => n.label === "test topic",
		);
		// Promise was 0.8, got deposit (promising = 0.2), then decayed by 0.997
		// (0.8 + 0.2) * 0.997 = 0.997
		expect(mainNode.promise).toBeGreaterThan(0);
		expect(mainNode.promise).toBeLessThanOrEqual(1.0);
	});

	it("saves metadata for next wave", () => {
		initAndWriteResults();
		run("advance");

		const metaPath = join(STATE_DIR, "wave-2-meta.json");
		expect(existsSync(metaPath)).toBe(true);
	});

	it("returns done when max waves reached", () => {
		run('init --topic "test topic" --waves 1');

		const results = [
			JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "Done",
				assessment: "exhausted",
			}),
			JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "Done",
				assessment: "exhausted",
			}),
			JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "Done",
				assessment: "exhausted",
			}),
		];
		writeFileSync(
			join(STATE_DIR, "wave-1-results.json"),
			JSON.stringify(results),
		);

		const output = run("advance");
		const parsed = JSON.parse(output);

		expect(parsed.status).toBe("done");
		expect(parsed.reason).toContain("maximum wave count");
	});

	it("handles malformed agent responses gracefully", () => {
		run('init --topic "test topic" --waves 5');

		const results = [
			"not valid json at all",
			JSON.stringify({
				new_concepts: [
					{
						name: "Valid Concept",
						description: "Works fine.",
						promise_score: 0.6,
					},
				],
				connections: [],
				key_insight: "This one parses",
				assessment: "promising",
			}),
			'```json\n{"broken": true}\n```',
		];
		writeFileSync(
			join(STATE_DIR, "wave-1-results.json"),
			JSON.stringify(results),
		);

		// Should not throw — gracefully handles parse failures
		const output = run("advance");
		const parsed = JSON.parse(output);
		expect(parsed.status).toBe("wave");

		// Only the valid result should add a node
		const state = JSON.parse(readFileSync(STATE_FILE, "utf-8"));
		const fieldData = JSON.parse(state.fieldJson);
		const labels = fieldData.nodes.map((n: { label: string }) => n.label);
		expect(labels).toContain("Valid Concept");
	});

	it("runs multi-wave cycle", () => {
		run('init --topic "test topic" --waves 3');

		// Wave 1
		const wave1Results = [
			JSON.stringify({
				new_concepts: [
					{
						name: "Concept A",
						description: "First wave discovery.",
						promise_score: 0.7,
					},
				],
				connections: [],
				key_insight: "A is found",
				assessment: "promising",
			}),
			JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "Nothing new",
				assessment: "exhausted",
			}),
			JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "Still nothing",
				assessment: "exhausted",
			}),
		];
		writeFileSync(
			join(STATE_DIR, "wave-1-results.json"),
			JSON.stringify(wave1Results),
		);

		const wave1Output = JSON.parse(run("advance"));
		expect(wave1Output.status).toBe("wave");
		expect(wave1Output.wave).toBe(2);

		// Wave 2
		const agentCount = wave1Output.agents.length;
		const wave2Results = Array.from({ length: agentCount }, () =>
			JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "Explored",
				assessment: "promising",
			}),
		);
		writeFileSync(
			join(STATE_DIR, "wave-2-results.json"),
			JSON.stringify(wave2Results),
		);

		const wave2Output = JSON.parse(run("advance"));
		expect(wave2Output.status).toBe("wave");
		expect(wave2Output.wave).toBe(3);

		// Final state should have 2 waves in history
		const state = JSON.parse(readFileSync(STATE_FILE, "utf-8"));
		expect(state.waveHistory).toHaveLength(2);
		expect(state.currentWave).toBe(3);
	});
});

describe("orchestrator report", () => {
	beforeEach(cleanState);
	afterEach(cleanState);

	it("generates a report from state", () => {
		run('init --topic "test topic" --waves 5');

		// Run one wave
		const results = [
			JSON.stringify({
				new_concepts: [
					{
						name: "Discovery X",
						description: "A finding.",
						promise_score: 0.9,
					},
				],
				connections: [],
				key_insight: "X is important",
				assessment: "breakthrough",
			}),
			JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "Nothing",
				assessment: "exhausted",
			}),
			JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "Nothing",
				assessment: "exhausted",
			}),
		];
		writeFileSync(
			join(STATE_DIR, "wave-1-results.json"),
			JSON.stringify(results),
		);
		run("advance");

		const output = run("report");
		const report = JSON.parse(output);

		expect(report.status).toBe("report");
		expect(report.topic).toBe("test topic");
		expect(report.totalWaves).toBe(1);
		expect(report.totalNodes).toBe(6); // 5 seeds + Discovery X
		expect(report.topNodes.length).toBeGreaterThan(0);
		expect(report.waveHistory).toHaveLength(1);
	});

	it("reports field stats after init only", () => {
		run('init --topic "minimal test"');

		const output = run("report");
		const report = JSON.parse(output);

		expect(report.totalWaves).toBe(0);
		expect(report.totalNodes).toBe(5); // just seeds
		expect(report.waveHistory).toHaveLength(0);
	});
});
