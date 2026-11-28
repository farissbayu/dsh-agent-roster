/**
 * Host half of the agent roster: one loopback JSON route listing every live
 * Session with its model route and whether it currently has an open turn.
 *
 * The model comes from the session's own `modelSelection` projection, which
 * folds `request/header` events, so it reports the model that was actually
 * requested — including children that inherit the parent route instead of
 * declaring one.
 */

const ROUTE = '/dsh-plugins/agent-roster'

export const inject = ['webServer', 'sessions', 'sessionQuery']

/**
 * Project one live Session plus its projection values into a roster row.
 * @param session - live Session (supplies id and immutable header).
 * @param values - projection values at the observed cut, when the registry is mounted.
 * @returns the row the client renders.
 */
export function summarize(session, values) {
  const selection = values?.modelSelection
  const route = selection?.next ?? selection?.lastUsed ?? null
  const identity = values?.subagent ?? null
  const openTurn = values?.turnBoundary?.openTurnStartSeq ?? null
  return {
    id: session.id,
    label: identity?.label ?? null,
    mode: identity?.mode ?? null,
    depth: session.header?.delegationDepth ?? 0,
    running: openTurn !== null,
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
    return summarize(session, observation.projections?.values)
  } catch (error) {
    ctx.logger?.warn('agent-roster: %s: %s', session.id, error?.message ?? error)
    return { id: session.id, label: null, mode: null, depth: session.header?.delegationDepth ?? 0, running: false, provider: null, model: null, effort: null }
  } finally {
    observation?.[Symbol.dispose]?.()
  }
}

/**
 * Snapshot every live Session, running first then shallowest first.
 * @param ctx - context carrying the session store and query service.
 * @returns the roster payload.
 */
export async function snapshot(ctx) {
  const sessions = ctx.sessions.list()
  const agents = (await Promise.all(sessions.map((session) => readRow(ctx, session)))).filter(
    (row) => row.mode !== null || row.depth > 0 || row.running || row.model !== null,
  )
  agents.sort((left, right) => Number(right.running) - Number(left.running) || left.depth - right.depth)
  return { ok: true, at: new Date().toISOString(), agents }
}

/**
 * Answer the roster route for the Web composer pill.
 * @param ctx - Host context carrying `webServer`, `sessions`, and `sessionQuery`.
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
