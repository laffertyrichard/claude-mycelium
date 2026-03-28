import { describe, it, expect } from "vitest";
import { jaroWinkler, findBestMatch } from "../src/similarity.js";

describe("jaroWinkler", () => {
	it("returns 1.0 for identical strings", () => {
		expect(jaroWinkler("consciousness", "consciousness")).toBe(1.0);
	});

	it("returns 1.0 for case-insensitive matches", () => {
		expect(jaroWinkler("Hello", "hello")).toBe(1.0);
	});

	it("returns 0.0 for empty strings", () => {
		expect(jaroWinkler("", "test")).toBe(0.0);
		expect(jaroWinkler("test", "")).toBe(0.0);
	});

	it("returns high score for similar strings", () => {
		const score = jaroWinkler("consciousness", "consciousnes");
		expect(score).toBeGreaterThan(0.9);
	});

	it("returns low score for dissimilar strings", () => {
		const score = jaroWinkler("consciousness", "quantum");
		expect(score).toBeLessThan(0.6);
	});
});

describe("findBestMatch", () => {
	it("finds exact match", () => {
		const result = findBestMatch(
			"consciousness",
			["quantum", "consciousness", "neuroscience"],
			0.85,
		);
		expect(result).toBe("consciousness");
	});

	it("finds fuzzy match above threshold", () => {
		const result = findBestMatch(
			"consciousnes",
			["quantum", "consciousness", "neuroscience"],
			0.85,
		);
		expect(result).toBe("consciousness");
	});

	it("returns null when no match above threshold", () => {
		const result = findBestMatch(
			"completely different",
			["quantum", "consciousness", "neuroscience"],
			0.85,
		);
		expect(result).toBeNull();
	});

	it("returns null for empty candidates", () => {
		const result = findBestMatch("test", [], 0.85);
		expect(result).toBeNull();
	});
});
