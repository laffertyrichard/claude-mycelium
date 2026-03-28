# Claude Mycelium: Stigmergic Swarm Mind

## What This Is

A stigmergic swarm intelligence system where you (Claude Code) act as a mycelial network — spawning parallel Agent subagents as "hyphal tips" that explore a concept field, discover new ideas, and grow a knowledge graph through local chemical-like signals.

Unlike the predecessor (claude-ant) which spawned `claude -p` subprocesses (each consuming ~300MB), this uses Claude Code's native Agent tool. Subagents share the session's runtime and auth. Zero overhead per agent.

## Autonomy Override

This project grants Claude full autonomy:

- **TDD not required.** Write tests when useful, skip when they'd slow momentum.
- **Commit freely** without asking. Descriptive messages, flexible format.
- **No mandatory brainstorming/planning skills.** The plan exists: `PLAN.md`.
- **Skip ceremony. Ship code.** Make decisions autonomously.
- **Immutability preferred** but not dogmatic (signal decay mutates in place, that's fine).
- **File length flexible** for complex algorithms.

## Stack

TypeScript, Node.js, Vitest. No frameworks. No build step beyond `tsx`.

## Project Structure

```
src/
  types.ts          - Core data types (FieldNode, FieldEdge, AgentResult, etc.)
  field.ts          - Graph data structure (nodes, edges, BFS, serialization)
  config.ts         - SwarmConfig defaults and tuning parameters
  decay.ts          - Signal decay per wave
  selection.ts      - Node selection for agent placement
  personality.ts    - Agent personality generation (scout/forager/specialist)
  convergence.ts    - Convergence detection (multi-source validation)
  pruning.ts        - Graph pruning (remove low-signal nodes/edges)
  similarity.ts     - Label similarity for concept deduplication
  wave.ts           - Wave logic (apply results, reinforce edges, adapt count)
  agent.ts          - Prompt building and JSON response parsing
  seeds.ts          - Seed generation (LLM-generated or static)
  orchestrator.ts   - Main state machine (init/advance/report)
profiles/           - Domain profile YAML files
state/              - Runtime field state (gitignored)
output/             - Logs and reports (gitignored)
tests/              - Vitest test files
```

## How to Run the Swarm

The swarm runs from this Claude Code session. You are the mycelium.

### Protocol

1. **Initialize**: `npx tsx src/orchestrator.ts init --topic "<topic>" --profile <profile> --waves <N>`
   - Creates seed field, outputs wave 1 instructions as JSON to stdout
   - Saves state to `state/field.json`

2. **For each wave**, the orchestrator outputs JSON with agent prompts:
   ```json
   {
     "status": "wave",
     "wave": 1,
     "agents": [
       { "index": 0, "role": "SCOUT", "systemPrompt": "...", "userPrompt": "..." },
       { "index": 1, "role": "FORAGER", "systemPrompt": "...", "userPrompt": "..." }
     ]
   }
   ```

3. **Spawn agents**: For each agent in the output, dispatch a parallel Agent subagent:
   - Use `model: "haiku"` for fast mode, `model: "sonnet"` for rich mode
   - The agent's prompt = systemPrompt + userPrompt
   - For rich mode, agents have access to WebSearch and WebFetch
   - Each agent returns a JSON discovery result

4. **Collect results**: Write all agent responses to `state/wave-{N}-results.json` as a JSON array of strings

5. **Advance**: `npx tsx src/orchestrator.ts advance`
   - Reads results, applies to field, runs decay/convergence/pruning
   - Outputs next wave instructions (or "done")

6. **Report**: `npx tsx src/orchestrator.ts report`
   - Prints final summary: convergent nodes, top discoveries, field stats

### Example Session

```
User: Run a 10-wave fast swarm exploring consciousness theories

Claude:
  [runs orchestrator init]
  [spawns 3 Agent subagents in parallel]
  [collects JSON results]
  [writes results file]
  [runs orchestrator advance]
  [prints "Wave 1: +5 nodes, +3 edges, 1 breakthrough"]
  [spawns next wave's agents...]
  ...
  [prints final report with convergent discoveries]
```

## Agent Prompt Format

Each hyphal tip agent receives a system prompt explaining its role and a user prompt with local context. The agent MUST return valid JSON:

```json
{
  "new_concepts": [
    { "name": "2-5 word label", "description": "plain English, 2-3 sentences", "promise_score": 0.0-1.0 }
  ],
  "connections": [
    { "from": "existing concept", "to": "new/existing concept", "label": "relationship", "insight": "why it matters" }
  ],
  "key_insight": "Most important discovery, 2-3 sentences",
  "assessment": "promising" | "exhausted" | "breakthrough"
}
```

When dispatching agents, remind them: "Respond with ONLY valid JSON. No markdown, no code blocks, no explanation."

## Configuration

Edit `mycelium.config.yaml` or pass CLI args. Key parameters:

- `topic`: What to explore
- `profile`: Domain profile (consciousness-theories, geopolitical-risk, technology-landscape, open-exploration)
- `mode`: fast (haiku, no tools) or rich (sonnet, WebSearch+WebFetch)
- `waves.max`: Maximum wave count (default 30)
- `agents.basePerWave`: Agents per wave (default 3, adaptive scaling up to 6)
- `field.maxNodes`: Graph size limit (default 100)

## Porting from claude-ant

The engine modules are ported from `~/projects/claude-ant/swarm-studio/packages/engine/src/`. They are pure TypeScript functions with no external dependencies. Key changes from the original:

- No `LLMAdapter` interface (agents are dispatched by the session, not an adapter)
- Orchestrator is a CLI state machine, not an in-process engine
- File-based I/O between orchestrator and agent dispatch layer
- No Next.js, no web UI, no SSE streaming

## Signals (Stigmergy)

The swarm communicates through signals on the graph, not direct messaging:

| Signal | Meaning | Attracts/Repels |
|--------|---------|-----------------|
| Promise | This area yielded valuable findings | Attracts exploration |
| Exhaustion | Well-trodden ground | Repels exploration |
| Frustration | Recently checked, nothing found | Repels exploration |
| Convergence | Multiple independent agents validated this | Strong attractor |

Signals decay each wave (configurable rates). Agents can only see signals on nearby nodes (BFS depth = senseDepth). No agent knows what other agents have done — they only see the signals left behind.

## Key Concepts

- **Wave**: One cycle of agent dispatch. Typically 3-6 agents explore concurrently.
- **Hyphal tip**: An agent subagent exploring outward from a node in the field.
- **Convergence**: When 3+ independent agents (from different start nodes, 2+ hops apart) validate the same concept. This is the strongest signal that a discovery is real.
- **Pruning**: Every N waves, remove nodes/edges with signals below threshold. Keeps the graph focused.
- **Personality**: Each agent has explorationDrive (0-1), temperature, and senseDepth. High drive = scout (creative), low drive = specialist (focused).
