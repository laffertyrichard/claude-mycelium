import { describe, it, expect } from "vitest";
import {
	generatePersonality,
	getPersonalityInstruction,
} from "../src/personality.js";
import { DEFAULT_CONFIG } from "../src/config.js";

describe("generatePersonality", () => {
	it("generates personality within bounds", () => {
		for (let i = 0; i < 50; i++) {
			const p = generatePersonality(DEFAULT_CONFIG);
			expect(p.explorationDrive).toBeGreaterThanOrEqual(0);
			expect(p.explorationDrive).toBeLessThanOrEqual(1);
			expect(p.temperature).toBeGreaterThanOrEqual(
				DEFAULT_CONFIG.personalityDistribution.temperature.min,
			);
			expect(p.temperature).toBeLessThanOrEqual(
				DEFAULT_CONFIG.personalityDistribution.temperature.max,
			);
			expect(p.senseDepth).toBeGreaterThanOrEqual(
				DEFAULT_CONFIG.personalityDistribution.senseDepth.min,
			);
			expect(p.senseDepth).toBeLessThanOrEqual(
				DEFAULT_CONFIG.personalityDistribution.senseDepth.max,
			);
		}
	});
});

describe("getPersonalityInstruction", () => {
	it("returns SCOUT for high exploration drive", () => {
		const instruction = getPersonalityInstruction({
			explorationDrive: 0.9,
			temperature: 0.8,
			senseDepth: 2,
		});
		expect(instruction).toContain("SCOUT");
	});

	it("returns SPECIALIST for low exploration drive", () => {
		const instruction = getPersonalityInstruction({
			explorationDrive: 0.1,
			temperature: 0.8,
			senseDepth: 2,
		});
		expect(instruction).toContain("SPECIALIST");
	});

	it("returns FORAGER for medium exploration drive", () => {
		const instruction = getPersonalityInstruction({
			explorationDrive: 0.5,
			temperature: 0.8,
			senseDepth: 2,
		});
		expect(instruction).toContain("FORAGER");
	});
});
