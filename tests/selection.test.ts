import { describe, it, expect } from "vitest";
import { computeAttractiveness, selectPositions } from "../src/selection.js";
import { Field } from "../src/field.js";
import { DEFAULT_CONFIG } from "../src/config.js";

describe("computeAttractiveness", () => {
	it("returns higher score for high promise", () => {
		const high = computeAttractiveness(
			{ promise: 0.8, exhaustion: 0, frustration: 0 },
			DEFAULT_CONFIG,
		);
		const low = computeAttractiveness(
			{ promise: 0.1, exhaustion: 0, frustration: 0 },
			DEFAULT_CONFIG,
		);
		expect(high).toBeGreaterThan(low);
	});

	it("returns lower score for high exhaustion", () => {
		const fresh = computeAttractiveness(
			{ promise: 0.5, exhaustion: 0, frustration: 0 },
			DEFAULT_CONFIG,
		);
		const exhausted = computeAttractiveness(
			{ promise: 0.5, exhaustion: 0.8, frustration: 0 },
			DEFAULT_CONFIG,
		);
		expect(fresh).toBeGreaterThan(exhausted);
	});
});

describe("selectPositions", () => {
	it("returns empty for empty field", () => {
		const field = new Field();
		const positions = selectPositions(field, 3, DEFAULT_CONFIG);
		expect(positions).toHaveLength(0);
	});

	it("selects up to count nodes", () => {
		const field = new Field();
		for (let i = 0; i < 5; i++) {
			field.addNode({
				label: `Node ${i}`,
				description: "",
				promise: 0.5,
				exhaustion: 0,
				createdByWave: 0,
			});
		}

		const positions = selectPositions(field, 3, DEFAULT_CONFIG);
		expect(positions.length).toBeLessThanOrEqual(3);
		expect(positions.length).toBeGreaterThan(0);
		// All unique
		expect(new Set(positions).size).toBe(positions.length);
	});

	it("doesn't select more than available nodes", () => {
		const field = new Field();
		field.addNode({
			label: "Only",
			description: "",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 0,
		});

		const positions = selectPositions(field, 5, DEFAULT_CONFIG);
		expect(positions).toHaveLength(1);
	});
});
