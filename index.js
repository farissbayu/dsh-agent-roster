/**
 * Host half of the agent roster: one loopback JSON route listing every agent
 * that is running right now, with the model route each one uses.
 *
 * Running comes from the live agent registry (`idle` ⇄ `running`), not from a
 * turn projection: turn boundaries are Host-only and never reach a projection
 * snapshot. The model comes from the session's own `modelSelection` projection,
 * which folds `request/header` events, so it reports the model that was actually
 * requested — including children that inherit the parent route.
 */

const ROUTE = '/dsh-plugins/agent-roster'

export const inject = ['webServer', 'sessions', 'sessionQuery', 'agents']

/** Last path segment of a working directory, used to name a top-level session. */
function workspaceName(cwd) {
  if (typeof cwd !== 'string' || cwd.length === 0) return null
  const parts = cwd.split('/').filter(Boolean)
  return parts.at(-1) ?? null
}

/**
 * Project one live Session plus its projection values into a roster row.
 * @param session - live Session (supplies id and immutable header).
 * @param values - projection values at the observed cut, when the registry is mounted.
 * @param running - whether the live agent registry reports `running`.
 * @returns the row the client renders.
 */
export function summarize(session, values, running) {
  const selection = values?.modelSelection
  const route = selection?.next ?? selection?.lastUsed ?? null
  const identity = values?.subagent ?? null
  const depth = session.header?.delegationDepth ?? 0
  return {
    id: session.id,
    label: identity?.label ?? workspaceName(session.header?.cwd) ?? session.id.replace(/^session-/, '').slice(0, 8),
    mode: identity?.mode ?? null,
    depth,
    running: running === true,
    provider: route?.provider ?? null,
    model: route?.model ?? null,
    effort: route?.reasoningEffort ?? null,
  }
}

/** Read one Session's roster row; a failed observation never fails the roster. */
async function readRow(ctx, session) {
  let observation
  try {
    observation = await ctx.sessionQuery.observeSession(session.id)
    return summarize(session, observation.projections?.values, ctx.agents.get(session.id)?.status === 'running')
  } catch (error) {
    ctx.logger?.warn('agent-roster: %s: %s', session.id, error?.message ?? error)
    return null
  } finally {
    observation?.[Symbol.dispose]?.()
  }
}

/**
 * Snapshot every running agent, shallowest first.
 * @param ctx - context carrying the session store, query service, and agent registry.
 * @returns the roster payload.
 */
export async function snapshot(ctx) {
  const sessions = ctx.sessions.list().filter((session) => ctx.agents.get(session.id)?.status === 'running')
  const agents = (await Promise.all(sessions.map((session) => readRow(ctx, session)))).filter((row) => row !== null)
  agents.sort((left, right) => left.depth - right.depth)
  return { ok: true, at: new Date().toISOString(), agents }
}

/**
 * Answer the roster route for the Web composer pill.
 * @param ctx - Host context carrying `webServer`, `sessions`, `sessionQuery`, and `agents`.
 */
export function apply(ctx) {
  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: ROUTE,
        // ponytail: unauthenticated loopback read of session metadata. Add a token check if the GUI is ever exposed beyond 127.0.0.1.
        async handler(req, res) {
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(405, { allow: 'GET, HEAD' }).end()
            return
          }
          const text = JSON.stringify(await snapshot(ctx))
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          res.end(req.method === 'HEAD' ? undefined : text)
        },
      }),
    'agent-roster: roster route',
  )
}
