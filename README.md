# dsh-agent-roster

A live roster pill for the DSH Web GUI: every resident session and subagent, whether it is
currently running, and the model it **actually requested with**.

Reads Host state only — no API keys, no external network calls.

```
Agents ● 2 ────────────────
  ● +1  executor A   deepseek-v4.1-flash
  ○ main             glm-5.3-flash
```

- **Running** (`●`) means the session has an open turn, folded from its `turnBoundary` projection.
- **Model** comes from the session's `modelSelection` projection, which folds `request/header`
  events. A child that inherits the parent route still shows the route it really used — so this
  is the same truth as the provider log, not a declared intent.
- Depth `+1`, `+2` marks subagents; `main` is a top-level session.

## Install

Push this directory to a public repo, then on any machine with DSH:

```bash
cd ~/.dsh/profiles/web
pnpm add github:<you>/dsh-agent-roster
```

Add it to the profile's bundle list in `~/.dsh/profiles/web/package.json`:

```json
{
  "dsh": {
    "profile": {
      "bundles": ["...", "dsh-agent-roster"]
    }
  }
}
```

Restart `dsh` (config and bundles are read at startup), then reload the page.
The pill appears bottom-left, opposite the OpenCode usage meter.

Local iteration without pushing:

```bash
pnpm add file:/path/to/dsh-agent-roster
```

## Verify

1. Start any delegation (a `subagent` call, or a `workflow` run).
2. The pill count rises; rows show each child's model next to the parent's.
3. Compare against the provider log: the model on each row must match the model on that child's
   request. A mismatch means the route was overridden somewhere else.

## Test

```bash
node --test
```

## Notes

- One Host route: `GET /dsh-plugins/agent-roster` → `{ ok, at, agents: [{ id, label, mode, depth, running, provider, model, effort }] }`.
- The client polls every 2s. Cheap (local JSON), but it is polling; swap for an SSE route if the
  Host ever exposes one.
- The route is unauthenticated loopback, like the usage meter. Add a token check before exposing
  the GUI beyond `127.0.0.1`.
- Renders only what the built-in subagent tree lacks: a model column. It deliberately does not
  duplicate status, tokens, duration, or navigation.
