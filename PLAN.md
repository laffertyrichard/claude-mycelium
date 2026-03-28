# Claude Mycelium: Stigmergic Swarm Mind via Agent Subprocesses

## Origin & Motivation

The claude-ant project built a stigmergic swarm intelligence system where autonomous Claude instances explore a concept field via chemical-like signals on a shared graph. It works — 50-wave runs produced an 80-node knowledge graph on consciousness theories.

The problem: **agent execution**. The ant model spawns `claude -p` subprocesses for each agent. Without `--bare`, each subprocess launches the full Claude Code runtime (MCP servers, plugins, hooks, CLAUDE.md discovery) — consuming ~300MB each. With 3-6 concurrent agents per wave, that's 1-2GB per wave, and a 50-wave run consumed ~40GB before being killed.

With `--bare`, auth is restricted to `ANTHROPIC_API_KEY` only (no OAuth). The whole point of using Claude Code agents was to leverage existing session auth.

**The insight**: Instead of spawning independent subprocesses, use Claude Code's **native Agent tool** to dispatch subagents from a single orchestrator session. Subagents share the parent's runtime, auth, and MCP servers. Zero overhead per agent. And subagents can use tools (WebSearch, WebFetch, Read) natively — making agents genuinely capable researchers, not just prompt-in/text-out calls.

**The metaphor shifts from ants to fungi**: ants are independent organisms dispatched in waves. Mycelium is a single connected network where hyphal tips grow outward, all sharing the same organism's resources. The orchestrator is the mycelial network; the subagent explorers are hyphal tips.

---

## Architecture

### Core Loop

```
┌─────────────────────────────────────────────────────┐
│  Orchestrator (single Claude Code session)          │
│                                                     │
│  1. Load/create field state from disk               │
│  2. For each wave:                                  │
│     a. Decay signals                                │
│     b. Select growth points (nodes to explore from) │
│     c. Generate personalities                       │
│     d. Sense local context (BFS from each point)    │
│     e. Spawn N parallel Agent subagents             │
│        ┌──────────────────────────────────┐         │
│        │ Hyphal Tip Agent (subagent)      │         │
│        │  - Receives: local context JSON  │         │
│        │  - Can use: WebSearch, WebFetch  │         │
│        │  - Returns: JSON discoveries     │         │
│        └──────────────────────────────────┘         │
│     f. Parse results, apply to field                │
│     g. Reinforce edges, detect convergence          │
│     h. Prune if interval                            │
│     i. Save field state to disk                     │
│     j. Print wave summary                           │
│  3. Print final report                              │
└─────────────────────────────────────────────────────┘
```

### Key Design Decisions

**1. File-based state persistence**

The field (nodes, edges, signals) is serialized to `state/field.json` after each wave. This enables:
- Resuming a run after context compaction or session restart
- Inspecting the graph between waves
- Multiple sessions building on the same field

**2. Agent tool for exploration, not CLI subprocesses**

Each explorer is an `Agent` tool call with `subagent_type: "general-purpose"`. The orchestrator provides:
- A system prompt with role, personality, signal explanations, topic focus
- A user prompt with the local context (nearby nodes + signals)
- The agent does its work (optionally using WebSearch/WebFetch) and returns text
- The orchestrator parses the JSON from the response

**3. Parallel agent dispatch**

Claude Code supports multiple Agent tool calls in a single message. The orchestrator sends all hyphal tip agents in one batch — they run concurrently, sharing the session's resources.

**4. Two execution modes**

- **Fast mode**: Agents are dispatched with `model: "haiku"` and no tool access. Pure prompt-in/JSON-out. ~5 seconds per wave.
- **Rich mode**: Agents use `model: "sonnet"` with WebSearch + WebFetch access. They research before responding. ~30-60 seconds per wave but much deeper exploration.

**5. Domain profiles**

Carried over from claude-ant. YAML files that configure signal semantics, personality types, assessment criteria, and seed generation for different exploration domains.

---

## Data Model

Unchanged from claude-ant. The field is a directed graph with signals:

### FieldNode
```typescript
{
  id: string              // slugified label
  label: string           // human-readable name
  description: string     // 2-3 sentence plain English
  promise: number         // 0-1: likely valuable
  exhaustion: number      // 0-1: well-explored
  frustration: number     // 0-1: recently checked, nothing found
  convergence: number     // 0-1: multiple independent validations
  depositSources: Array<{ wave: number, startNodeId: string }>
  createdByWave: number
  age: number
}
```

### FieldEdge
```typescript
{
  id: string              // "source→target"
  source: string
  target: string
  weight: number          // 0-1: connection strength
  label: string           // relationship description
  createdByWave: number
  lastTraversedWave: number
}
```

### AgentResult (returned by each hyphal tip)
```typescript
{
  new_concepts: Array<{ name: string, description: string, promise_score: number }>
  connections: Array<{ from: string, to: string, label: string, insight: string }>
  key_insight: string
  assessment: "promising" | "exhausted" | "breakthrough"
}
```

---

## Implementation Plan

### Phase 1: Core Engine (port from claude-ant)

Port the pure-logic modules from `claude-ant/swarm-studio/packages/engine/src/`:

| Module | Source | Purpose |
|--------|--------|---------|
| `src/field.ts` | `engine/src/field.ts` | Graph data structure with BFS, serialization |
| `src/types.ts` | `engine/src/types.ts` | FieldNode, FieldEdge, AgentResult, etc. |
| `src/config.ts` | `engine/src/config.ts` | SwarmConfig with all tuning parameters |
| `src/decay.ts` | `engine/src/decay.ts` | Signal decay per wave |
| `src/selection.ts` | `engine/src/selection.ts` | Node selection for agent placement |
| `src/personality.ts` | `engine/src/personality.ts` | Agent personality generation |
| `src/convergence.ts` | `engine/src/convergence.ts` | Convergence detection |
| `src/pruning.ts` | `engine/src/pruning.ts` | Graph pruning |
| `src/similarity.ts` | `engine/src/similarity.ts` | Label similarity for dedup |
| `src/wave.ts` | `engine/src/wave.ts` | Wave execution (applyAgentResult, etc.) |
| `src/agent.ts` | `engine/src/agent.ts` | Prompt building and response parsing |

These are pure functions with no external dependencies. Direct copy with minor cleanup.

### Phase 2: Orchestrator

New file: `src/orchestrator.ts`

The orchestrator is the main script that runs the mycelium. It:

1. Reads config from `mycelium.config.yaml` or CLI args
2. Loads or creates the field (from `state/field.json` or seed generation)
3. Runs the wave loop:
   - Calls engine functions for decay, selection, personality, BFS context
   - Builds prompts for each agent
   - **Outputs a structured JSON instruction set to stdout** describing what agents to spawn
   - Reads agent results from `state/wave-{N}-results.json`
   - Applies results, runs convergence/pruning
   - Saves updated field

The orchestrator does NOT spawn agents itself — it's a pure state machine that reads inputs and produces outputs. This keeps it testable and decoupled.

### Phase 3: Driver Script

New file: `run.ts` (or a CLAUDE.md skill)

The driver reads the orchestrator's output and dispatches Agent tool calls. This is the glue between the engine and Claude Code's agent system.

In practice, the CLAUDE.md will instruct Claude to:
1. Run the orchestrator to get wave instructions
2. Spawn parallel Agent subagents for each hyphal tip
3. Collect results, write them to the results file
4. Run the orchestrator again to advance the wave
5. Repeat until done

This makes the entire swarm runnable from a single Claude Code session with no external infrastructure.

### Phase 4: Seed Generation

New file: `src/seeds.ts`

Two strategies:
- **LLM-generated seeds**: The orchestrator outputs a seed generation prompt. The driver spawns a single agent to generate topic-specific seeds. Results are parsed and written to the field.
- **Static seeds**: YAML files with pre-configured seed nodes for common domains (consciousness, geopolitics, technology).

Seed profiles from claude-ant can be reused: `profiles/consciousness-theories.yaml`, etc.

### Phase 5: Visualization

Port the D3 visualization from claude-ant (`viz/`) or build a simpler one:
- `viz/index.html` — single-page viewer
- `viz/server.ts` — Express server that serves field state as JSON
- Reads from `state/field.json`, auto-refreshes

Lower priority — the terminal output from the orchestrator is the primary interface.

### Phase 6: Rich Mode (Tool-Enabled Agents)

Enhance the hyphal tip agent prompt to instruct tool use:
- WebSearch for current research and papers
- WebFetch for reading specific URLs
- The agent researches before forming its JSON response
- Richer, more grounded discoveries at the cost of time

---

## File Structure

```
claude-mycelium/
├── CLAUDE.md                     # Project instructions for Claude Code
├── PLAN.md                       # This file
├── package.json                  # TypeScript, Vitest
├── tsconfig.json
├── src/
│   ├── types.ts                  # Core data types
│   ├── field.ts                  # Graph data structure
│   ├── config.ts                 # Configuration defaults
│   ├── decay.ts                  # Signal decay
│   ├── selection.ts              # Node selection for growth
│   ├── personality.ts            # Agent personality generation
│   ├── convergence.ts            # Convergence detection
│   ├── pruning.ts                # Graph pruning
│   ├── similarity.ts             # Label similarity matching
│   ├── wave.ts                   # Wave logic (apply results, reinforce)
│   ├── agent.ts                  # Prompt building, response parsing
│   ├── seeds.ts                  # Seed generation
│   └── orchestrator.ts           # Main orchestration loop
├── profiles/
│   ├── consciousness-theories.yaml
│   ├── geopolitical-risk.yaml
│   ├── technology-landscape.yaml
│   └── open-exploration.yaml
├── state/                        # Runtime state (gitignored)
│   ├── field.json
│   └── wave-N-results.json
├── output/                       # Logs and reports (gitignored)
│   └── swarm-log.txt
└── tests/
    └── *.test.ts
```

---

## Configuration

```yaml
# mycelium.config.yaml
topic: "Explore theories of consciousness"
profile: consciousness-theories
mode: fast                    # fast | rich

waves:
  max: 30
  interWaveDelay: 1000        # ms between waves

agents:
  basePerWave: 3
  maxPerWave: 6
  minPerWave: 2
  adaptive: true              # scale based on assessments
  model: haiku                # fast mode model
  richModel: sonnet           # rich mode model

field:
  maxNodes: 100
  maxEdges: 250
  maxNodesInContext: 15

signals:
  decayPromise: 0.997
  decayExhaustion: 0.994
  decayFrustration: 0.99
  decayEdgeWeight: 0.998

convergence:
  threshold: 3
  minDistance: 2
  cooldownWaves: 3

pruning:
  interval: 5
  minEdgeWeight: 0.05
  minNodeSignal: 0.02
```

---

## How It Runs

### From a Claude Code session:

```
User: Run the mycelium on "consciousness theories", fast mode, 10 waves

Claude: [reads CLAUDE.md, understands the protocol]
  1. tsx src/orchestrator.ts init --topic "consciousness theories" --profile consciousness --waves 10
  2. Reads output: wave 1 instructions with 3 agent prompts
  3. Spawns 3 Agent subagents in parallel (one message, three tool calls)
  4. Collects results, writes to state/wave-1-results.json
  5. tsx src/orchestrator.ts advance
  6. Reads output: wave 2 instructions...
  7. Repeat until wave 10 or "done"
  8. tsx src/orchestrator.ts report → final summary
```

### From the CLI directly (fast mode, no tools):

```bash
# Uses claude -p --bare (requires ANTHROPIC_API_KEY)
./run-fast.sh "consciousness theories" 10
```

This fallback script is kept for cases where API key auth is available and maximum speed is desired.

---

## What's Different From claude-ant

| Aspect | claude-ant | claude-mycelium |
|--------|-----------|-----------------|
| Agent execution | `claude -p` subprocess per agent | Agent tool subagent |
| Auth | Requires ANTHROPIC_API_KEY or full CLI | Inherits session auth |
| Memory per agent | ~300MB (full runtime) | ~0 (shared session) |
| Tool access | `--allowedTools` flag (heavy) | Native agent tool access |
| Orchestration | Bash scripts + TypeScript | Pure TypeScript + CLAUDE.md protocol |
| State persistence | File-based (kept) | File-based (kept) |
| Visualization | D3 + Three.js (Swarm Studio) | Simple D3 viewer (or port later) |
| Metaphor | Ant colony (independent agents) | Mycelial network (connected organism) |
| Monorepo | Yes (swarm-studio with Next.js) | No (single flat project) |
| Web UI | Next.js app with SSE | None (terminal-first, viz optional) |

---

## Risks

1. **Agent tool concurrency limits**: Claude Code may have limits on concurrent subagents. If so, batch agents in groups rather than all at once.

2. **Subagent output parsing**: Agent tool returns a text summary, not raw model output. The JSON parsing needs to be robust (already handles code blocks and markdown).

3. **Context window pressure**: The orchestrator runs in a session that accumulates context. With 30 waves of 3 agents each, that's 90 agent round-trips. May need periodic compaction or the orchestrator should be designed for context-efficient operation (minimal output, clear state separation).

4. **Rich mode latency**: Tool-enabled agents take 30-60 seconds each. A 30-wave rich run could take 30-60 minutes. Consider making wave count configurable and providing good progress output.

---

## Success Criteria

1. Run a 10-wave fast-mode swarm from a Claude Code session with zero external setup
2. Field grows from seed nodes (8-10) to 40+ discovered nodes
3. At least 1 convergence event detected
4. Rich mode agents produce discoveries grounded in real web research
5. Total memory usage stays under 500MB (vs 40GB+ with old approach)
6. Can resume a run after session restart by reading state/field.json
