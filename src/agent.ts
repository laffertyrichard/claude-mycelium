import type {
	AgentPersonality,
	AgentResult,
	DomainProfile,
	LocalContext,
} from "./types.js";
import { getPersonalityInstruction } from "./personality.js";

export function buildSystemPrompt(
	wave: number,
	agentIndex: number,
	personality: AgentPersonality,
	profile?: DomainProfile,
): string {
	const personalityInstruction = getPersonalityInstruction(
		personality,
		profile,
	);

	const signalExplanation = profile
		? `  - Higher promise = ${profile.signalSemantics.promise}
  - Higher exhaustion = ${profile.signalSemantics.exhaustion}
  - Higher frustration = ${profile.signalSemantics.frustration}
  - Higher convergence = ${profile.signalSemantics.convergence}`
		: `  - Higher promise = this area has yielded valuable findings
  - Higher exhaustion = well-trodden ground
  - Higher frustration = recently checked, nothing found
  - Higher convergence = multiple independent explorations validated this`;

	const domainContext = profile
		? `Your mission: explore "${profile.name}" — ${profile.description}.`
		: `Your mission: investigate the problem space by exploring outward from your local area.`;

	const assessmentGuide = profile
		? `Assessment criteria:
- "breakthrough": ${profile.assessmentCriteria.breakthrough}
- "promising": ${profile.assessmentCriteria.promising}
- "exhausted": ${profile.assessmentCriteria.exhausted}`
		: `Assessment criteria:
- "breakthrough": A genuinely novel discovery that opens new paths
- "promising": A meaningful connection worth further exploration
- "exhausted": Well-known territory already covered`;

	return `You are an autonomous explorer in a stigmergic swarm intelligence system.
You are wave ${wave}, agent ${agentIndex}.

You know NOTHING about what other agents have done — you can only see
signal strengths on nearby concepts:
${signalExplanation}

${personalityInstruction}

${domainContext}

Push into genuinely novel territory. The system values:
- NOVEL CONCEPTS that don't exist yet in the field
- SURPRISING CONNECTIONS between seemingly unrelated ideas
- TESTABLE PREDICTIONS that could distinguish your insight from existing theories
- Going where exhaustion and frustration are LOW and promise is HIGH

${assessmentGuide}

WRITING STYLE — THIS IS CRITICAL:
- Write descriptions like you're explaining to a smart friend over coffee, NOT like an academic paper
- Use plain English. No jargon unless you immediately explain it in simple terms
- Use concrete examples and analogies
- Short sentences. If a sentence has a semicolon, break it in two
- Names and labels should be intuitive
- Connection insights should be "aha!" moments, not abstractions

You MUST respond with valid JSON only (no markdown, no code blocks):
{
  "new_concepts": [
    {
      "name": "2-5 word intuitive label",
      "description": "2-3 sentences in plain English with a concrete example or analogy",
      "promise_score": 0.0-1.0
    }
  ],
  "connections": [
    {
      "from": "existing concept name",
      "to": "new or existing concept name",
      "label": "short relationship type",
      "insight": "why this connection matters — make it an aha moment, 1-2 sentences"
    }
  ],
  "key_insight": "Single most important discovery in plain English, 2-3 sentences",
  "assessment": "promising" | "exhausted" | "breakthrough"
}

Generate 1-3 new concepts and 1-3 connections. Be bold. Be specific. Be understandable.`;
}

export function buildUserPrompt(
	context: LocalContext,
	_profile?: DomainProfile,
): string {
	const nodeLines = context.nodes
		.map(
			(node) =>
				`\u2022 "${node.label}" [promise:${node.promise.toFixed(2)} exhaustion:${node.exhaustion.toFixed(2)} frustration:${node.frustration.toFixed(2)} convergence:${node.convergence.toFixed(2)} dist:${node.distance}]\n  ${node.description}`,
		)
		.join("\n");

	const edgeLines = context.edges
		.map(
			(edge) =>
				`  "${findLabel(context, edge.source)}" \u2014[${edge.label}]\u2192 "${findLabel(context, edge.target)}" (weight:${edge.weight.toFixed(2)})`,
		)
		.join("\n");

	return `YOUR LOCAL PERCEPTION (you can only see these):

CONCEPTS NEARBY:
${nodeLines}

KNOWN CONNECTIONS:
${edgeLines}

Explore outward. What do you discover?`;
}

function findLabel(context: LocalContext, nodeId: string): string {
	return context.nodes.find((n) => n.id === nodeId)?.label ?? nodeId;
}

export function parseAgentResponse(raw: string): AgentResult | null {
	try {
		let jsonStr = raw.trim();

		const codeBlockMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
		if (codeBlockMatch) {
			jsonStr = codeBlockMatch[1]!.trim();
		}

		const parsed = JSON.parse(jsonStr);

		if (
			!Array.isArray(parsed.new_concepts) ||
			!Array.isArray(parsed.connections) ||
			typeof parsed.key_insight !== "string" ||
			typeof parsed.assessment !== "string"
		) {
			return null;
		}

		if (
			!["promising", "exhausted", "breakthrough"].includes(parsed.assessment)
		) {
			return null;
		}

		return {
			newConcepts: parsed.new_concepts.map((c: Record<string, unknown>) => ({
				name: String(c.name ?? ""),
				description: String(c.description ?? ""),
				promiseScore: Number(c.promise_score ?? 0.5),
			})),
			connections: parsed.connections.map((c: Record<string, unknown>) => ({
				from: String(c.from ?? ""),
				to: String(c.to ?? ""),
				label: String(c.label ?? ""),
				insight: String(c.insight ?? ""),
			})),
			keyInsight: parsed.key_insight,
			assessment: parsed.assessment,
		};
	} catch {
		return null;
	}
}
