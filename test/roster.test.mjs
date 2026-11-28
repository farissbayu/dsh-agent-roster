import assert from 'node:assert/strict'
import test from 'node:test'
import { snapshot, summarize } from '../index.js'

const session = (id, delegationDepth, cwd) => ({ id, header: { delegationDepth, cwd } })

test('summarize reads the requested route and the registry status', () => {
  const row = summarize(
    session('child-1', 1, '/home/me/project'),
    {
      modelSelection: {
        lastUsed: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' },
        next: { provider: 'opencode-go', model: 'deepseek-v4-pro', reasoningEffort: 'high' },
      },
      subagent: { mode: 'continuable', label: 'executor A' },
    },
    true,
  )
  assert.deepEqual(row, {
    id: 'child-1',
    label: 'executor A',
    mode: 'continuable',
    depth: 1,
    running: true,
    provider: 'opencode-go',
    model: 'deepseek-v4-pro',
    effort: 'high',
  })
})

test('summarize names a top-level session by its workspace and falls back to the last used route', () => {
  const row = summarize(
    session('session-abc12345', undefined, '/home/me/project'),
    { modelSelection: { lastUsed: { provider: 'opencode-go', model: 'glm-5.3-flash' }, next: null } },
    false,
  )
  assert.equal(row.label, 'project')
  assert.equal(row.model, 'glm-5.3-flash')
  assert.equal(row.depth, 0)
  assert.equal(row.running, false)
})

test('summarize tolerates a session without projections or workspace', () => {
  const row = summarize(session('session-abc12345', 2), undefined, true)
  assert.equal(row.label, 'abc12345')
  assert.equal(row.model, null)
  assert.equal(row.depth, 2)
  assert.equal(row.running, true)
})

test('snapshot keeps only running agents, shallowest first, and disposes every observation', async () => {
  const disposed = []
  const values = {
    'main': { modelSelection: { lastUsed: { provider: 'p', model: 'm-main' } } },
    'child': { modelSelection: { next: { provider: 'p', model: 'm-child' } }, subagent: { mode: 'continuable', label: 'exec' } },
    'idle': { modelSelection: { lastUsed: { provider: 'p', model: 'm-idle' } } },
  }
  const status = { 'main': 'running', 'child': 'running', 'idle': 'idle' }
  const ctx = {
    sessions: { list: () => [session('main', 0), session('child', 1), session('idle', 0)] },
    agents: { get: (id) => (status[id] ? { status: status[id] } : undefined) },
    sessionQuery: {
      observeSession: async (id) => ({
        projections: { values: values[id] },
        [Symbol.dispose]: () => disposed.push(id),
      }),
    },
  }

  const { ok, agents } = await snapshot(ctx)
  assert.equal(ok, true)
  assert.deepEqual(agents.map((agent) => agent.id), ['main', 'child'])
  assert.deepEqual(disposed.sort(), ['child', 'main'])
})
