window.__ModuleLoader__.load({
	id: 'dsh-agent-roster',
	factory(require) {
		const React = require('react')
		const h = React.createElement
		const NS = 'agentRoster'
		const ROUTE = '/dsh-plugins/agent-roster'
		const POLL_MS = 2000
		const dicts = {
			en: {
				title: 'Agents',
				main: 'main',
				idle: 'idle',
				failed: 'Roster unavailable',
				loading: 'Loading',
			},
			id: {
				title: 'Agen',
				main: 'utama',
				idle: 'idle',
				failed: 'Daftar agen tidak tersedia',
				loading: 'Memuat',
			},
		}
		// ponytail: bottom-left corner, opposite the OpenCode usage meter. Swap `left`/`bottom` for another corner.
		const CSS = [
			'.agr-root{position:fixed;left:14px;bottom:14px;z-index:1;font-size:12px;line-height:1.4;color:var(--dsw-alias-label-secondary)}',
			'.agr-pill{display:inline-flex;align-items:center;gap:7px;padding:5px 10px;border-radius:999px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);cursor:default;outline:none}',
			'.agr-root:hover .agr-pill,.agr-root:focus-within .agr-pill{border-color:var(--dsw-alias-border-l2)}',
			'.agr-root:focus-within .agr-pill{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
			'.agr-brand{font-weight:600;color:var(--dsw-alias-label-primary)}',
			'.agr-count{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}',
			'.agr-dot{display:inline-block;width:6px;height:6px;border-radius:999px;flex:none}',
			'.agr-panel{position:absolute;left:0;bottom:calc(100% + 8px);display:none;flex-direction:column;gap:6px;min-width:260px;max-height:50vh;overflow:auto;padding:10px 12px;border-radius:10px;background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l1)}',
			'.agr-root:hover .agr-panel,.agr-root:focus-within .agr-panel{display:flex}',
			'.agr-head{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--dsw-alias-label-primary);font-weight:600}',
			'.agr-row{display:flex;align-items:center;gap:8px;white-space:nowrap;max-width:360px}',
			'.agr-label{overflow:hidden;text-overflow:ellipsis;max-width:150px}',
			'.agr-depth{font-size:11px;font-weight:600}',
			'.agr-model{margin-left:auto;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}',
			'.agr-muted{opacity:.7}',
			'.agr-error{color:var(--dsw-alias-state-error-primary)}',
		].join('')

		function StyleTag() {
			return h('style', null, CSS)
		}

		// Agents and subagents differ by hue: brand for the top-level agent, business for delegated children.
		const TONE = {
			agent: 'var(--dsw-alias-brand-primary)',
			subagent: 'var(--dsw-alias-state-business-primary)',
		}

		function Dot(props) {
			return h('span', { className: 'agr-dot', style: { background: props.tone } })
		}

		function Row(props) {
			const { agent } = props
			const name = agent.label || agent.id.slice(0, 8)
			const isSubagent = agent.depth > 0
			const tone = isSubagent ? TONE.subagent : TONE.agent
			const depth = isSubagent ? '+' + agent.depth : props.mainLabel
			const route = agent.model || '\u2014'
			const title = [agent.provider, agent.model, agent.effort].filter(Boolean).join(' / ') || agent.id
			return h(
				'div',
				{ className: 'agr-row', title },
				h(Dot, { tone }),
				h('span', { className: 'agr-depth', style: { color: tone } }, depth),
				h('span', { className: 'agr-label' }, name),
				h('span', { className: 'agr-model' }, route),
			)
		}

		function RosterWidget(props) {
			const t = typeof props.t === 'function' ? props.t : (key) => (dicts.en[key] ?? key)
			const [state, setState] = React.useState({ status: 'loading', agents: [] })

			const load = React.useCallback(() => {
				fetch(ROUTE, { headers: { accept: 'application/json' } })
					.then((response) => response.json())
					.then((body) => {
						if (!body || !body.ok) throw new Error('request failed')
						setState({ status: 'ready', agents: Array.isArray(body.agents) ? body.agents : [] })
					})
					.catch((error) => {
						setState({ status: 'error', agents: [], message: (error && error.message) || String(error) })
					})
			}, [])

			React.useEffect(() => {
				load()
				const timer = setInterval(load, POLL_MS)
				return () => clearInterval(timer)
			}, [load])

			const active = state.agents.length
			const detail = state.status === 'error' ? t('failed') : state.status === 'loading' ? t('loading') : active > 0 ? String(active) : t('idle')

			const rows =
				state.status === 'ready' && state.agents.length > 0
					? state.agents.map((agent) => h(Row, { key: agent.id, agent, mainLabel: t('main') }))
					: [h('div', { key: 'empty', className: state.status === 'error' ? 'agr-row agr-error' : 'agr-row agr-muted' }, state.status === 'error' ? t('failed') : t('idle'))]

			return h(
				'div',
				{ className: 'agr-root', tabIndex: 0 },
				h(StyleTag),
				h(
					'span',
					{ className: 'agr-pill' },
					h('span', { className: 'agr-brand' }, t('title')),
					h(Dot, { tone: active > 0 ? TONE.agent : 'var(--dsw-alias-border-l2)' }),
					h('span', { className: 'agr-count' }, detail),
				),
				h(
					'div',
					{ className: 'agr-panel' },
					h('div', { className: 'agr-head' }, h('span', null, t('title')), h('span', { className: 'agr-muted' }, detail)),
					...rows,
				),
			)
		}

		return {
			inject: ['slots', 'locale'],
			apply(ctx) {
				const disposeDicts = Object.entries(dicts).map(([locale, dict]) => ctx.locale.register(NS, locale, dict))
				const disposeSlot = ctx.slots.inject('shell.overlay', () =>
					ctx.slots.register(
						{
							name: 'shell.overlay',
							id: 'agent-roster',
							order: 100,
							locale: NS,
						},
						RosterWidget,
					),
				)
				ctx.effect(() => () => {
					disposeSlot()
					for (const dispose of disposeDicts) dispose()
				})
			},
		}
	},
})
