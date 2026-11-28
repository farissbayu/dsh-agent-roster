import assert from 'node:assert/strict'
import test from 'node:test'
import { snapshot, summarize } from '../index.js'

const session = (id, delegationDepth) => ({ id, header: { delegationDepth } })

test('summarize reads the requested route and open turn', () => {
  const row = summarize(session('child-1', 1), {
    modelSelection: { lastUsed: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' }, next: { provider: 'opencode-go', model: 'deepseek-v4-pro', reasoningEffort: 'high' } },
    subagent: { mode: 'continuable', label: 'executor A' },
    turnBoundary: { openTurnStartSeq: 12 },
  })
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

test('summarize falls back to the last used route when no selection is pending', () => {
  const row = summarize(session('main', undefined), {
    modelSelection: { lastUsed: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' }, next: null },
    turnBoundary: { openTurnStartSeq: null },
  })
  assert.equal(row.model, 'deepseek-v4.1-flash')
  assert.equal(row.running, false)
  assert.equal(row.depth, 0)
  assert.equal(row.label, null)
})

test('summarize tolerates a session without projections', () => {
  const row = summarize(session('bare', 2), undefined)
  assert.equal(row.model, null)
  assert.equal(row.running, false)
  assert.equal(row.depth, 2)
})

test('snapshot lists running agents first, skips empty sessions, disposes every observation', async () => {
  const disposed = []
  const values = {
    'main': { modelSelection: { lastUsed: { provider: 'p', model: 'm-main' } }, turnBoundary: { openTurnStartSeq: null } },
    'child': { modelSelection: { next: { provider: 'p', model: 'm-child' } }, subagent: { mode: 'continuable', label: 'exec' }, turnBoundary: { openTurnStartSeq: 3 } },
    'empty': {},
  }
  const ctx = {
    sessions: { list: () => [session('main', 0), session('child', 1), session('empty', 0)] },
    sessionQuery: {
      observeSession: async (id) => {
        if (id === 'empty') throw new Error('unreadable')
        return { projections: { values: values[id] }, [Symbol.dispose]: () => disposed.push(id) }
      },
    },
  }

  const { ok, agents } = await snapshot(ctx)
  assert.equal(ok, true)
  assert.deepEqual(agents.map((agent) => agent.id), ['child', 'main'])
  assert.deepEqual(disposed.sort(), ['child', 'main'])
})
