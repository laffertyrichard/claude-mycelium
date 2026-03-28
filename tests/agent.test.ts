import { describe, it, expect } from "vitest";
import {
	buildSystemPrompt,
	buildUserPrompt,
	parseAgentResponse,
} from "../src/agent.js";
import { Field } from "../src/field.js";
import type { AgentPersonality } from "../src/types.js";

describe("buildSystemPrompt", () => {
	it("includes wave and agent index", () => {
		const personality: AgentPersonality = {
			explorationDrive: 0.5,
			temperature: 0.8,
			senseDepth: 2,
		};
		const prompt = buildSystemPrompt(3, 1, personality);
		expect(prompt).toContain("wave 3");
		expect(prompt).toContain("agent 1");
	});

	it("assigns SCOUT for high exploration drive", () => {
		const personality: AgentPersonality = {
			explorationDrive: 0.9,
			temperature: 0.8,
			senseDepth: 2,
		};
		const prompt = buildSystemPrompt(1, 0, personality);
		expect(prompt).toContain("SCOUT");
	});

	it("assigns SPECIALIST for low exploration drive", () => {
		const personality: AgentPersonality = {
			explorationDrive: 0.1,
			temperature: 0.8,
			senseDepth: 2,
		};
		const prompt = buildSystemPrompt(1, 0, personality);
		expect(prompt).toContain("SPECIALIST");
	});

	it("assigns FORAGER for medium exploration drive", () => {
		const personality: AgentPersonality = {
			explorationDrive: 0.5,
			temperature: 0.8,
			senseDepth: 2,
		};
		const prompt = buildSystemPrompt(1, 0, personality);
		expect(prompt).toContain("FORAGER");
	});
});

describe("buildUserPrompt", () => {
	it("formats local context with signals", () => {
		const field = new Field();
		field.addNode({
			label: "Test Node",
			description: "A test description",
			promise: 0.7,
			exhaustion: 0.1,
			createdByWave: 0,
		});
		field.addNode({
			label: "Neighbor",
			description: "Nearby concept",
			promise: 0.3,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addEdge({
			source: "test-node",
			target: "neighbor",
			weight: 0.5,
			label: "connects to",
			createdByWave: 0,
		});

		const context = field.bfsContext("test-node", 2);
		const prompt = buildUserPrompt(context);

		expect(prompt).toContain("Test Node");
		expect(prompt).toContain("promise:0.70");
		expect(prompt).toContain("Neighbor");
		expect(prompt).toContain("connects to");
	});
});

describe("parseAgentResponse", () => {
	it("parses valid JSON response", () => {
		const raw = JSON.stringify({
			new_concepts: [
				{
					name: "Test Concept",
					description: "A new idea",
					promise_score: 0.8,
				},
			],
			connections: [
				{
					from: "A",
					to: "B",
					label: "relates",
					insight: "They connect",
				},
			],
			key_insight: "Important finding",
			assessment: "promising",
		});

		const result = parseAgentResponse(raw);
		expect(result).not.toBeNull();
		expect(result!.newConcepts).toHaveLength(1);
		expect(result!.newConcepts[0]!.name).toBe("Test Concept");
		expect(result!.connections).toHaveLength(1);
		expect(result!.keyInsight).toBe("Important finding");
		expect(result!.assessment).toBe("promising");
	});

	it("handles JSON in code blocks", () => {
		const raw = `\`\`\`json
{
  "new_concepts": [],
  "connections": [],
  "key_insight": "Nothing new",
  "assessment": "exhausted"
}
\`\`\``;

		const result = parseAgentResponse(raw);
		expect(result).not.toBeNull();
		expect(result!.assessment).toBe("exhausted");
	});

	it("returns null for invalid JSON", () => {
		expect(parseAgentResponse("not json")).toBeNull();
	});

	it("returns null for missing required fields", () => {
		const raw = JSON.stringify({
			new_concepts: [],
			// missing connections, key_insight, assessment
		});
		expect(parseAgentResponse(raw)).toBeNull();
	});

	it("returns null for invalid assessment", () => {
		const raw = JSON.stringify({
			new_concepts: [],
			connections: [],
			key_insight: "test",
			assessment: "invalid",
		});
		expect(parseAgentResponse(raw)).toBeNull();
	});

	it("handles all assessment types", () => {
		for (const assessment of ["promising", "exhausted", "breakthrough"]) {
			const raw = JSON.stringify({
				new_concepts: [],
				connections: [],
				key_insight: "test",
				assessment,
			});
			const result = parseAgentResponse(raw);
			expect(result).not.toBeNull();
			expect(result!.assessment).toBe(assessment);
		}
	});
});
