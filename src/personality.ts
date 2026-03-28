import type { AgentPersonality, DomainProfile, SwarmConfig } from "./types.js";

function normalRandom(mean: number, stddev: number): number {
	const u1 = Math.random();
	const u2 = Math.random();
	const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
	return mean + z * stddev;
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

export function generatePersonality(config: SwarmConfig): AgentPersonality {
	const { personalityDistribution } = config;

	const explorationDrive = clamp(
		normalRandom(
			personalityDistribution.explorationDrive.mean,
			personalityDistribution.explorationDrive.stddev,
		),
		0,
		1,
	);

	const temperature =
		personalityDistribution.temperature.min +
		Math.random() *
			(personalityDistribution.temperature.max -
				personalityDistribution.temperature.min);

	const range =
		personalityDistribution.senseDepth.max -
		personalityDistribution.senseDepth.min +
		1;
	const weights = Array.from({ length: range }, (_, i) => {
		const depth = personalityDistribution.senseDepth.min + i;
		return depth === 2 ? 2 : 1;
	});
	const totalWeight = weights.reduce((sum, w) => sum + w, 0);
	let roll = Math.random() * totalWeight;
	let senseDepth = personalityDistribution.senseDepth.min;
	for (let i = 0; i < weights.length; i++) {
		roll -= weights[i]!;
		if (roll <= 0) {
			senseDepth = personalityDistribution.senseDepth.min + i;
			break;
		}
	}

	return { explorationDrive, temperature, senseDepth };
}

export function getPersonalityInstruction(
	personality: AgentPersonality,
	profile?: DomainProfile,
): string {
	if (profile) {
		if (personality.explorationDrive > 0.7) return profile.personalities.scout;
		if (personality.explorationDrive < 0.3)
			return profile.personalities.specialist;
		return profile.personalities.forager;
	}

	if (personality.explorationDrive > 0.7) {
		return "You are a SCOUT. Ignore well-trodden paths. Push into the most distant, unexplored territory you can reach. Prioritize novelty over validation. Wild hypotheses welcome.";
	}
	if (personality.explorationDrive < 0.3) {
		return "You are a SPECIALIST. Focus deeply on the highest-convergence or highest-promise area in your local context. Validate, extend, and refine existing discoveries.";
	}
	return "You are a FORAGER. Follow promising signals but branch into unexplored territory when opportunity arises. Balance depth with breadth.";
}
