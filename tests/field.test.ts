import { describe, it, expect } from "vitest";
import { Field, slugify } from "../src/field.js";

describe("slugify", () => {
	it("converts labels to url-safe ids", () => {
		expect(slugify("Hard Problem of Consciousness")).toBe(
			"hard-problem-of-consciousness",
		);
		expect(slugify("  multiple   spaces  ")).toBe("multiple-spaces");
		expect(slugify("special!@#chars")).toBe("specialchars");
		expect(slugify("already-slugified")).toBe("already-slugified");
	});

	it("handles empty string", () => {
		expect(slugify("")).toBe("");
	});
});

describe("Field", () => {
	it("adds and retrieves nodes", () => {
		const field = new Field();
		const node = field.addNode({
			label: "Test Concept",
			description: "A test",
			promise: 0.5,
			exhaustion: 0,
			createdByWave: 1,
		});

		expect(node.id).toBe("test-concept");
		expect(node.label).toBe("Test Concept");
		expect(node.promise).toBe(0.5);
		expect(field.nodeCount).toBe(1);
		expect(field.getNode("test-concept")).toBe(node);
		expect(field.hasNode("test-concept")).toBe(true);
		expect(field.hasNode("nonexistent")).toBe(false);
	});

	it("adds and retrieves edges", () => {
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

		const edge = field.addEdge({
			source: "a",
			target: "b",
			weight: 0.5,
			label: "relates to",
			createdByWave: 1,
		});

		expect(edge.id).toBe("a→b");
		expect(field.edgeCount).toBe(1);
		expect(field.getEdge("a", "b")).toBe(edge);
	});

	it("merges duplicate edges", () => {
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
			weight: 0.4,
			label: "first",
			createdByWave: 1,
		});
		const merged = field.addEdge({
			source: "a",
			target: "b",
			weight: 0.8,
			label: "second",
			createdByWave: 2,
		});

		expect(field.edgeCount).toBe(1);
		expect(merged.weight).toBeCloseTo(0.6); // average of 0.4 and 0.8
		expect(merged.label).toBe("first; second");
	});

	it("removes nodes and their edges", () => {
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

		field.removeNode("a");
		expect(field.nodeCount).toBe(1);
		expect(field.edgeCount).toBe(0);
	});

	it("finds neighbors in both directions", () => {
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
		field.addNode({
			label: "C",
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
		field.addEdge({
			source: "c",
			target: "a",
			weight: 0.5,
			label: "x",
			createdByWave: 0,
		});

		const neighbors = field.getNeighbors("a");
		expect(neighbors.map((n) => n.id).sort()).toEqual(["b", "c"]);
	});

	it("computes BFS context", () => {
		const field = new Field();
		field.addNode({
			label: "Center",
			description: "",
			promise: 0,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addNode({
			label: "Near",
			description: "",
			promise: 0,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addNode({
			label: "Far",
			description: "",
			promise: 0,
			exhaustion: 0,
			createdByWave: 0,
		});
		field.addEdge({
			source: "center",
			target: "near",
			weight: 0.5,
			label: "x",
			createdByWave: 0,
		});
		field.addEdge({
			source: "near",
			target: "far",
			weight: 0.5,
			label: "x",
			createdByWave: 0,
		});

		const ctx = field.bfsContext("center", 1);
		expect(ctx.nodes).toHaveLength(2); // center + near
		expect(ctx.nodes[0]!.id).toBe("center");
		expect(ctx.nodes[0]!.distance).toBe(0);
		expect(ctx.nodes[1]!.id).toBe("near");
		expect(ctx.nodes[1]!.distance).toBe(1);
	});

	it("respects maxNodes in BFS", () => {
		const field = new Field();
		for (let i = 0; i < 10; i++) {
			field.addNode({
				label: `Node ${i}`,
				description: "",
				promise: 0,
				exhaustion: 0,
				createdByWave: 0,
			});
		}
		for (let i = 0; i < 9; i++) {
			field.addEdge({
				source: `node-${i}`,
				target: `node-${i + 1}`,
				weight: 0.5,
				label: "x",
				createdByWave: 0,
			});
		}

		const ctx = field.bfsContext("node-0", 10, 3);
		expect(ctx.nodes).toHaveLength(3);
	});

	it("computes shortest path", () => {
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
		field.addNode({
			label: "C",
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
		field.addEdge({
			source: "b",
			target: "c",
			weight: 0.5,
			label: "x",
			createdByWave: 0,
		});

		expect(field.shortestPathLength("a", "c")).toBe(2);
		expect(field.shortestPathLength("a", "a")).toBe(0);
		expect(field.shortestPathLength("c", "a")).toBe(2); // undirected traversal
	});

	it("returns Infinity for disconnected nodes", () => {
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

		expect(field.shortestPathLength("a", "b")).toBe(Infinity);
	});

	it("serializes and deserializes", () => {
		const field = new Field();
		field.addNode({
			label: "Test",
			description: "desc",
			promise: 0.7,
			exhaustion: 0.1,
			createdByWave: 1,
		});
		field.addNode({
			label: "Other",
			description: "desc2",
			promise: 0.3,
			exhaustion: 0,
			createdByWave: 2,
		});
		field.addEdge({
			source: "test",
			target: "other",
			weight: 0.5,
			label: "link",
			createdByWave: 2,
		});

		const json = field.toJSON();
		const restored = Field.fromJSON(json);

		expect(restored.nodeCount).toBe(2);
		expect(restored.edgeCount).toBe(1);
		expect(restored.getNode("test")!.promise).toBe(0.7);
		expect(restored.getEdge("test", "other")!.weight).toBe(0.5);
	});
});
