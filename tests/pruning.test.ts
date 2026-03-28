import { describe, it, expect } from "vitest";
import { pruneField } from "../src/pruning.js";
import { Field } from "../src/field.js";
import { DEFAULT_CONFIG } from "../src/config.js";

describe("pruneField", () => {
	it("removes weak edges", () => {
		const field = new Field();
		field.addNode({
			label: "A",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addNode({
			label: "B",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addNode({
			label: "C",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});
		// Strong edge keeps A-B connected
		field.addEdge({
			source: "a",
			target: "b",
			weight: 0.8,
			label: "strong",
			createdByWave: 0,
		});
		// Weak edge A-C below threshold
		field.addEdge({
			source: "a",
			target: "c",
			weight: 0.01,
			label: "weak",
			createdByWave: 0,
		});
		// Give C another edge so removing A-C doesn't disconnect
		field.addEdge({
			source: "b",
			target: "c",
			weight: 0.8,
			label: "strong2",
			createdByWave: 0,
		});

		const result = pruneField(field, DEFAULT_CONFIG);
		expect(result.edgesRemoved).toBe(1);
		expect(field.getEdge("a", "c")).toBeUndefined();
	});

	it("protects seed nodes (wave 0)", () => {
		const field = new Field();
		field.addNode({
			label: "Seed",
			description: "",
			promise: 0,
			exhaustion: 0,
			createdByWave: 0,
		});

		const result = pruneField(field, DEFAULT_CONFIG);
		expect(result.nodesRemoved).toBe(0);
		expect(field.hasNode("seed")).toBe(true);
	});

	it("removes dead non-seed nodes with no edges and low signals", () => {
		const field = new Field();
		field.addNode({
			label: "Dead",
			description: "",
			promise: 0.001,
			exhaustion: 0,
			createdByWave: 1,
		});

		const result = pruneField(field, DEFAULT_CONFIG);
		expect(result.nodesRemoved).toBe(1);
		expect(field.hasNode("dead")).toBe(false);
	});

	it("keeps nodes with edges even if signals are low", () => {
		const field = new Field();
		field.addNode({
			label: "Connected",
			description: "",
			promise: 0.001,
			exhaustion: 0,
			createdByWave: 1,
		});
		field.addNode({
			label: "Other",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addEdge({
			source: "connected",
			target: "other",
			weight: 0.5,
			label: "x",
			createdByWave: 1,
		});

		const result = pruneField(field, DEFAULT_CONFIG);
		expect(result.nodesRemoved).toBe(0);
	});
});
