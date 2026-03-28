import { describe, it, expect } from "vitest";
import { decayField } from "../src/decay.js";
import { Field } from "../src/field.js";
import { DEFAULT_CONFIG } from "../src/config.js";

describe("decayField", () => {
	it("decays node signals", () => {
		const field = new Field();
		field.addNode({
			label: "Test",
			description: "",
			promise: 1.0,
			exhaustion: 1.0,
			createdByWave: 0,
		});

		decayField(field, DEFAULT_CONFIG);

		const node = field.getNode("test")!;
		expect(node.promise).toBeLessThan(1.0);
		expect(node.exhaustion).toBeLessThan(1.0);
		expect(node.age).toBe(1);
	});

	it("zeros out very small signals", () => {
		const field = new Field();
		field.addNode({
			label: "Weak",
			description: "",
			promise: 0.005,
			exhaustion: 0.005,
			createdByWave: 0,
		});

		decayField(field, DEFAULT_CONFIG);

		const node = field.getNode("weak")!;
		expect(node.promise).toBe(0);
		expect(node.exhaustion).toBe(0);
	});

	it("decays edge weights", () => {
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

		decayField(field, DEFAULT_CONFIG);

		const edge = field.getEdge("a", "b")!;
		expect(edge.weight).toBeLessThan(0.5);
	});

	it("clamps edge weight at zero", () => {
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
			weight: 0.001,
			label: "x",
			createdByWave: 0,
		});

		decayField(field, DEFAULT_CONFIG);

		const edge = field.getEdge("a", "b")!;
		expect(edge.weight).toBe(0);
	});
});
