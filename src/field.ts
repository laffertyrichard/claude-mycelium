import type { FieldNode, FieldEdge, LocalContext } from "./types.js";

interface AddNodeParams {
	readonly label: string;
	readonly description: string;
	readonly promise: number;
	readonly exhaustion: number;
	readonly createdByWave: number;
	readonly nodeType?: string;
}

interface AddEdgeParams {
	readonly source: string;
	readonly target: string;
	readonly weight: number;
	readonly label: string;
	readonly createdByWave: number;
}

export function slugify(label: string): string {
	return label
		.toLowerCase()
		.replace(/[^a-z0-9\s-]/g, "")
		.replace(/\s+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");
}

export class Field {
	private readonly nodes: Map<string, FieldNode> = new Map();
	private readonly edges: Map<string, FieldEdge> = new Map();

	get nodeCount(): number {
		return this.nodes.size;
	}

	get edgeCount(): number {
		return this.edges.size;
	}

	get allNodes(): ReadonlyArray<FieldNode> {
		return Array.from(this.nodes.values());
	}

	get allEdges(): ReadonlyArray<FieldEdge> {
		return Array.from(this.edges.values());
	}

	addNode(params: AddNodeParams): FieldNode {
		const id = slugify(params.label);
		const node: FieldNode = {
			id,
			label: params.label,
			description: params.description,
			nodeType: params.nodeType,
			promise: params.promise,
			exhaustion: params.exhaustion,
			frustration: 0,
			convergence: 0,
			depositSources: [],
			createdByWave: params.createdByWave,
			age: 0,
		};
		this.nodes.set(id, node);
		return node;
	}

	getNode(id: string): FieldNode | undefined {
		return this.nodes.get(id);
	}

	hasNode(id: string): boolean {
		return this.nodes.has(id);
	}

	removeNode(id: string): void {
		this.nodes.delete(id);
		for (const [edgeId, edge] of this.edges) {
			if (edge.source === id || edge.target === id) {
				this.edges.delete(edgeId);
			}
		}
	}

	addEdge(params: AddEdgeParams): FieldEdge {
		const edgeId = `${params.source}→${params.target}`;
		const existing = this.edges.get(edgeId);

		if (existing) {
			const merged: FieldEdge = {
				...existing,
				weight: (existing.weight + params.weight) / 2,
				label: `${existing.label}; ${params.label}`,
			};
			this.edges.set(edgeId, merged);
			return merged;
		}

		const edge: FieldEdge = {
			id: edgeId,
			source: params.source,
			target: params.target,
			weight: params.weight,
			label: params.label,
			createdByWave: params.createdByWave,
			lastTraversedWave: params.createdByWave,
		};
		this.edges.set(edgeId, edge);
		return edge;
	}

	getEdge(source: string, target: string): FieldEdge | undefined {
		return this.edges.get(`${source}→${target}`);
	}

	removeEdge(edgeId: string): void {
		this.edges.delete(edgeId);
	}

	getNeighbors(nodeId: string): ReadonlyArray<FieldNode> {
		const neighborIds = new Set<string>();
		for (const edge of this.edges.values()) {
			if (edge.source === nodeId) neighborIds.add(edge.target);
			if (edge.target === nodeId) neighborIds.add(edge.source);
		}
		return Array.from(neighborIds)
			.map((id) => this.nodes.get(id))
			.filter((n): n is FieldNode => n !== undefined);
	}

	bfsContext(startId: string, depth: number, maxNodes?: number): LocalContext {
		const cap = maxNodes ?? Infinity;
		const visited = new Map<string, number>();
		const queue: Array<{ id: string; dist: number }> = [
			{ id: startId, dist: 0 },
		];
		visited.set(startId, 0);

		while (queue.length > 0) {
			const current = queue.shift()!;
			if (current.dist >= depth) continue;
			if (visited.size >= cap) break;

			for (const neighbor of this.getNeighbors(current.id)) {
				if (!visited.has(neighbor.id) && visited.size < cap) {
					visited.set(neighbor.id, current.dist + 1);
					queue.push({ id: neighbor.id, dist: current.dist + 1 });
				}
			}
		}

		const contextNodes = Array.from(visited.entries())
			.map(([id, distance]) => {
				const node = this.nodes.get(id)!;
				return { ...node, distance };
			})
			.sort((a, b) => a.distance - b.distance);

		const contextNodeIds = new Set(visited.keys());
		const contextEdges = Array.from(this.edges.values()).filter(
			(e) => contextNodeIds.has(e.source) && contextNodeIds.has(e.target),
		);

		return { nodes: contextNodes, edges: contextEdges };
	}

	shortestPathLength(fromId: string, toId: string): number {
		if (fromId === toId) return 0;
		const visited = new Set<string>([fromId]);
		const queue: Array<{ id: string; dist: number }> = [
			{ id: fromId, dist: 0 },
		];

		while (queue.length > 0) {
			const current = queue.shift()!;
			for (const neighbor of this.getNeighbors(current.id)) {
				if (neighbor.id === toId) return current.dist + 1;
				if (!visited.has(neighbor.id)) {
					visited.add(neighbor.id);
					queue.push({ id: neighbor.id, dist: current.dist + 1 });
				}
			}
		}
		return Infinity;
	}

	toJSON(): string {
		return JSON.stringify({
			nodes: Array.from(this.nodes.values()),
			edges: Array.from(this.edges.values()),
		});
	}

	static fromJSON(json: string): Field {
		const data = JSON.parse(json) as {
			nodes: FieldNode[];
			edges: FieldEdge[];
		};
		const field = new Field();
		for (const node of data.nodes) {
			field.nodes.set(node.id, node);
		}
		for (const edge of data.edges) {
			field.edges.set(edge.id, edge);
		}
		return field;
	}
}
