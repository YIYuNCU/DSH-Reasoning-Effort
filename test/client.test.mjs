/**
 * Browser-half checks without a browser: a fake `window.__ModuleLoader__`
 * unpacks the bundle, then the tests check
 *   1. every require() is a platform baseline module;
 *   2. the slot registration shape;
 *   3. presets against the pi-ai 1.11.0 catalog snapshot and real proxy ids
 *      (GPT, Claude, Google, Grok, GLM, Kimi, MiniMax and MiMo), plus the
 *      per-protocol fit DSH 0.4.0-rc.1 applies;
 *   4. the settings ops, staged-entry resolution and the conflict-retrying commit;
 *   5. the preset panel's rendering and stage callbacks;
 *   6. the DOM helpers that find the provider card and place the panel.
 *
 *   node test/client.test.mjs
 */
import fs from 'node:fs'
import assert from 'node:assert/strict'

const clientSrc = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const manifest = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const catalog = JSON.parse(fs.readFileSync(new URL('./fixtures/pi-ai-1.11.0-reasoning.json', import.meta.url), 'utf8'))

const BASELINE = new Set([
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
])

let passed = 0
const test = async (name, fn) => {
  await fn()
  passed += 1
  console.log(`ok - ${name}`)
}

// --- fake runtime ---
const reactStub = {
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: (fn) => {
    fn()
  },
  useRef: (value) => ({ current: value }),
  useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
}
const element = (type, props, key) => ({ type, props, key })
const Fragment = Symbol('Fragment')
const portals = []
const requireStub = (spec) => {
  assert.ok(BASELINE.has(spec), `require("${spec}") must be a platform baseline module`)
  if (spec === 'react') return reactStub
  if (spec === 'react-dom') return { createPortal: (child, host) => (portals.push(host), { portal: child, host }) }
  if (spec === 'react/jsx-runtime') return { jsx: element, jsxs: element, Fragment }
  throw new Error(`unexpected module request: ${spec}`)
}

let record = null
const fakeWindow = { __ModuleLoader__: { load: (entry) => (record = entry) } }
new Function('window', clientSrc)(fakeWindow)
assert.equal(record.id, 'dsh-desktop-ui-reasoning-effort', 'module id is the package name')
const mod = record.factory(requireStub)
const {
  LEVELS, normalizeModelId, presetFor, recommendFor, effortsEqual, classify, settlePending,
  computeOps, commitChanges, recommendedPending, commitRecommended,
  ReasoningPanel, AddProviderReasoningPanel, AddProviderMarker, ProviderCardSlot,
  AddProviderReasoning, addContextOf, catalogAddTarget, customAddTarget, addTargetAtClick,
  ProviderCardReasoning, placeHost, scopeOf,
} = mod.__test

/** Every element in a rendered tree. */
function walk(node, out = []) {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, out)
  } else if (node !== null && typeof node === 'object') {
    if (node.portal !== undefined) walk(node.portal, out)
    if (node.type !== undefined) {
      out.push(node)
      walk(node.props?.children, out)
    }
  }
  return out
}
const t = (key, params) => (params ? `${key}${JSON.stringify(params)}` : key)
const textOf = (node) => walk(node).map((child) => child.props?.children).filter((value) => typeof value === 'string')
const tagsOf = (tree) => walk(tree)
  .filter((node) => typeof node.props?.className === 'string' && node.props.className.split(' ').includes('dre-tag'))
  .map((node) => node.props.children)
const buttonsOf = (tree, key) => walk(tree).filter((node) => node.type === 'button' && node.key === key)

await test('requires only baseline modules', () => {
  const requested = [...clientSrc.matchAll(/require\("([^"]+)"\)/g)].map((match) => match[1])
  assert.deepEqual(requested.filter((spec) => !BASELINE.has(spec)), [])
})

await test('module face and slot registration', () => {
  assert.equal(mod.name, 'dsh-desktop-ui-reasoning-effort')
  assert.deepEqual(mod.inject, ['slots', 'locale', 'remote', 'remote:settings', 'configForms'])
  const registrations = []
  const locales = []
  let ensured = 0
  const mirror = { ensure: () => (ensured += 1), subscribe: () => () => {}, getSnapshot: () => ({ status: 'idle' }) }
  mod.apply({
    effect: (fn) => fn(),
    locale: { register: (ns, dict) => locales.push({ ns, dict }) },
    configForms: { describe: () => mirror },
    remote: {},
    slots: {
      inject: (name, fn) => {
        for (const entry of fn()) registrations.push({ name, entry })
      },
      register: (spec, Component) => ({ spec, Component }),
    },
  })
  assert.equal(ensured, 1)
  assert.deepEqual(locales.map((entry) => entry.ns), ['desktopUiReasoningEffort'])
  assert.deepEqual(Object.keys(locales[0].dict.zh).sort(), Object.keys(locales[0].dict.en).sort(), 'zh/en have the same keys')
  assert.equal(registrations.length, 2)
  const providerCard = registrations.find(({ name }) => name === 'settings.models.provider-card')
  const footer = registrations.find(({ name }) => name === 'settings.models.footer')
  assert.ok(providerCard)
  assert.ok(footer)
  assert.equal(providerCard.entry.spec.name, 'settings.models.provider-card')
  assert.equal(providerCard.entry.spec.key, 'llm-pi-ai')
  assert.equal(providerCard.entry.spec.locale, 'desktopUiReasoningEffort')
  assert.equal(providerCard.entry.Component, ProviderCardSlot)
  assert.equal(footer.entry.spec.name, 'settings.models.footer')
  assert.equal(footer.entry.spec.id, 'dsh-desktop-ui-reasoning-effort:add')
  assert.equal(footer.entry.spec.key, undefined)
  assert.equal(footer.entry.spec.locale, 'desktopUiReasoningEffort')
  assert.equal(footer.entry.Component, AddProviderReasoning)
  const injected = providerCard.entry.spec.inject()
  assert.equal(typeof injected.commitReasoning, 'function')
  assert.equal(typeof injected.commitRecommended, 'function')
  assert.equal(injected.settingsSource.getSnapshot().status, 'idle')
  const footerInjected = footer.entry.spec.inject()
  assert.equal(typeof footerInjected.commitRecommended, 'function')
  assert.equal(footerInjected.settingsSource.getSnapshot().status, 'idle')
})

await test('package targets DSH 0.4.0-rc.1', () => {
  assert.equal(manifest.version, '0.4.0')
  assert.equal(manifest.engines.dsh, '^0.4.0-rc.1')
  assert.equal(manifest.peerDependencies['@deepseek-ai/dsh'], '^0.4.0-rc.1')
  assert.match(manifest.description, /0\.4\.0\+/)
  assert.match(manifest.description, /pi-ai 1\.11\.0/)
})

await test('presets match the pi-ai 1.11.0 catalog', () => {
  for (const [provider, id, efforts] of catalog) {
    let expected = efforts === false ? null : { ...efforts }
    // Anthropic's effort scale has no "minimal" (pi-ai maps it to "low").
    if (expected !== null && provider === 'anthropic') delete expected.minimal
    const actual = presetFor(id)
    assert.deepEqual(actual === null ? null : actual.efforts, expected, `${provider}/${id}`)
  }
})

await test('preset families, adaptive flag and 1.11.0 catalog changes', () => {
  assert.equal(presetFor('claude-opus-4-7').adaptive, true)
  assert.equal(presetFor('claude-sonnet-4-5').adaptive, false)
  assert.equal(presetFor('gpt-5.5').family, 'GPT')
  assert.equal(presetFor('grok-4.6').family, 'Grok')
  assert.equal(presetFor('glm-5.3').family, 'GLM')
  assert.equal(presetFor('mimo-v2.6-pro').family, 'MiMo')
  assert.equal(presetFor('claude-opus-5').adaptive, true)
  // 1.9.0: Grok 4.3/4.5 gained XHigh; MiMo 2.6 only offers Off (sent as "off") and High.
  assert.equal(presetFor('grok-4.3').efforts.xhigh, 'xhigh')
  assert.equal(presetFor('grok-4.5').efforts.xhigh, 'xhigh')
  assert.deepEqual(presetFor('mimo-v2.6-pro').efforts, { off: 'off', high: 'high' })
  assert.equal(presetFor('mimo-v2.6-pro').efforts.off, 'off')
  // 1.9.0: some GPT variants cannot turn reasoning off.
  assert.equal(presetFor('gpt-5.6-cyber').efforts.off, undefined)
  assert.equal(presetFor('gpt-6-cyber').efforts.off, undefined)
  assert.equal(presetFor('gpt-6.1-sol').efforts.off, undefined)
  assert.equal(presetFor('gpt-6.1-terra').efforts.off, 'none')
  assert.equal(presetFor('gpt-6.2-sol').efforts.off, undefined)
  assert.equal(presetFor('gpt-6.2-astra').efforts.off, undefined)
  assert.equal(presetFor('gpt-daybreak-blue-latest').efforts.off, 'none')
  assert.deepEqual(Object.keys(presetFor('chat-latest').efforts), ['off', 'minimal', 'low', 'medium', 'high'])
  // 1.9.0: Opus 5.0 still has Off, Opus 5.5 and Sonnet 5.5 start at Low.
  assert.equal(presetFor('claude-opus-5').efforts.off, null)
  assert.equal(presetFor('claude-opus-5-5').efforts.off, undefined)
  assert.equal(presetFor('claude-sonnet-5-5').efforts.off, undefined)
  assert.equal(presetFor('claude-sonnet-5').efforts.off, null)
  // The families added after the DSH 0.3.0 update: Gemini (and its Google
  // catalog siblings), MiniMax and Kimi.
  assert.equal(presetFor('gemini-4-neon').family, 'Gemini')
  assert.equal(presetFor('gemma-4-31b-it').family, 'Gemma')
  assert.equal(presetFor('MiniMax-M4').family, 'MiniMax')
  assert.equal(presetFor('kimi-k3').family, 'Kimi')
  assert.deepEqual(presetFor('gemini-4-carbon').efforts, { low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(presetFor('gemini-4-neon').efforts, { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh' })
  assert.deepEqual(presetFor('gemini-2.5-pro').efforts, { off: null, minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(presetFor('gemini-3.8-flash').efforts, { low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(presetFor('gemma-4-31b-it').efforts, { minimal: 'MINIMAL', high: 'HIGH' })
  assert.deepEqual(presetFor('MiniMax-M3').efforts, { off: null, minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(presetFor('MiniMax-M4').efforts, { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' })
  assert.equal(presetFor('MiniMax-M3.1-Flash').adaptive, true)
  assert.equal(presetFor('MiniMax-M2.7').adaptive, false)
  assert.deepEqual(presetFor('kimi-k2.6').efforts, { off: null, minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(presetFor('kimi-k2.7-code').efforts, { minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(presetFor('kimi-k3.1-pro').efforts, { low: 'low', high: 'high', max: 'max' })
  assert.deepEqual(presetFor('kimi-for-coding-highspeed').efforts, { minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(presetFor('k3-256k').efforts, { low: 'low', high: 'high', max: 'max' })
  // Earlier GPT and Claude entries from the catalog stay covered.
  assert.equal(presetFor('gpt-6.2-sol').family, 'GPT')
  assert.equal(presetFor('claude-fable-5-2').family, 'Claude')
  assert.equal(presetFor('claude-fable-5-2').adaptive, true)
  // 1.11.0 adds Gemini Helium, GPT-6.3 Astra, Claude Opus/Sonnet 5.6 and
  // MiniMax's M4-Highspeed / DeepSeek-Flash entries; gemini-flash-latest loses
  // Minimal while gemini-flash-lite-latest keeps it.
  assert.deepEqual(presetFor('gemini-helium').efforts, { minimal: 'minimal', low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh' })
  assert.deepEqual(presetFor('gemini-flash-latest').efforts, { low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(presetFor('gemini-flash-lite-latest').efforts, { minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(presetFor('gpt-6.3-astra-healthcare').efforts, { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' })
  assert.equal(presetFor('gpt-6-luna-healthcare').efforts.off, 'none')
  assert.equal(presetFor('claude-opus-5-6').adaptive, true)
  assert.equal(presetFor('claude-sonnet-5-6').family, 'Claude')
  assert.equal(presetFor('MiniMax-M4-Highspeed').adaptive, true)
  assert.deepEqual(presetFor('MiniMax-M4-Highspeed').efforts, { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' })
  assert.deepEqual(presetFor('DeepSeek-Flash').efforts, { low: 'low', high: 'high', max: 'max' })
  assert.equal(presetFor('DeepSeek-Flash').adaptive, true)
})

await test('recommendFor fits presets to the provider protocol', () => {
  // The Gemini protocol accepts only its five fixed levels and sends each one
  // under its own name. Off and Max are dropped, and catalog spellings such
  // as Gemma's MINIMAL/HIGH are rewritten to the level name.
  const geminiLevels = ['minimal', 'low', 'medium', 'high', 'xhigh']
  for (const id of ['gemini-2.5-pro', 'gemini-3.1-pro-preview', 'gemini-4-argon', 'gemini-4-hydrogen', 'gemma-4-31b-it']) {
    const fitted = recommendFor(id, 'google-generative-ai')
    assert.notEqual(fitted, null, id)
    assert.equal(fitted.adaptive, false, id)
    for (const [level, wire] of Object.entries(fitted.efforts)) {
      assert.ok(geminiLevels.includes(level), `${id}: ${level}`)
      assert.equal(wire, level, `${id}: ${level}`)
    }
  }
  assert.deepEqual(recommendFor('gemini-2.5-pro', 'google-generative-ai').efforts, { minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(recommendFor('gemini-4-hydrogen', 'google-generative-ai').efforts, { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh' })
  assert.deepEqual(recommendFor('gemma-4-31b-it', 'google-generative-ai').efforts, { minimal: 'minimal', high: 'high' })
  assert.deepEqual(recommendFor('gemini-helium', 'google-generative-ai').efforts, { minimal: 'minimal', low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh' })
  assert.deepEqual(recommendFor('gemini-flash-latest', 'google-generative-ai').efforts, { low: 'low', medium: 'medium', high: 'high' })

  // Other protocols keep the catalog's wire values (Gemma's uppercase ones here).
  assert.deepEqual(recommendFor('gemini-2.5-pro', 'anthropic-messages').efforts, { off: null, minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(recommendFor('gemma-4-31b-it', 'openai-completions').efforts, { minimal: 'MINIMAL', high: 'HIGH' })

  // Adaptive thinking only applies over Anthropic Messages.
  assert.equal(presetFor('MiniMax-M4').adaptive, true)
  assert.equal(recommendFor('MiniMax-M4', 'anthropic-messages').adaptive, true)
  assert.equal(recommendFor('MiniMax-M4', 'openai-responses').adaptive, false)
  assert.equal(recommendFor('claude-fable-5-2', 'openai-completions').adaptive, false)
  assert.equal(recommendFor('DeepSeek-Flash', 'anthropic-messages').adaptive, true)
  assert.equal(recommendFor('DeepSeek-Flash', 'openai-responses').adaptive, false)
  assert.equal(recommendFor('composer-2.5', 'anthropic-messages'), null)
})

await test('Qwen presets follow the Alibaba Cloud Model Studio effort tables', () => {
  // Qwen4 maps minimal/low -> low, medium/high -> high, xhigh/max -> xhigh,
  // and none turns thinking off. Only the merged tiers are offered.
  for (const id of ['qwen4-max', 'qwen4-35b-a3b', 'Qwen/Qwen4-Max', 'qwen4.1-max']) {
    const qwen = presetFor(id)
    assert.equal(qwen.family, 'Qwen', id)
    assert.deepEqual(qwen.efforts, { off: 'none', low: 'low', high: 'high', xhigh: 'xhigh' }, id)
    assert.equal(qwen.adaptive, false, id)
  }
  // Qwen3.8 and qwen3.6-flash: minimal/low -> low, medium -> medium,
  // high/xhigh/max -> xhigh, none -> Off.
  for (const id of ['qwen3.8-max', 'qwen3.8-max-0902', 'qwen3.8-flash', 'qwen3.8-27b', 'qwen3.8-omni-flash', 'qwen3.6-flash', 'qwen3.6-flash-2026-04-16', 'qwen3-8-max', 'alibaba/qwen3.8-max-prime']) {
    const qwen = presetFor(id)
    assert.equal(qwen.family, 'Qwen', id)
    assert.deepEqual(qwen.efforts, { off: 'none', low: 'low', medium: 'medium', xhigh: 'xhigh' }, id)
  }
  // The 2.4T open model is documented as thinking-only.
  assert.deepEqual(presetFor('qwen3.8-2.4t-a95b').efforts, { low: 'low', medium: 'medium', xhigh: 'xhigh' })
  // These older entries only have the five-level shape from the installed
  // pi-ai Token Plan catalogs; the Bailian docs do not list an effort table.
  for (const id of ['qwen3.7-max', 'qwen3.7-plus', 'qwen3.7-max-2026-05-20', 'qwen3.7-plus-2026-05-26', 'qwen3.6-plus', 'qwen3.6-plus-2026-04-02', 'qwen-3-7-max']) {
    assert.deepEqual(presetFor(id).efforts, { off: null, minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' }, id)
  }
  // Generations without a documented effort scale stay with the native editor.
  for (const id of ['qwen3.7-flash', 'qwen3.5-plus', 'qwen3-max', 'qwen-plus', 'qwen-flash', 'qwen3-vl-plus', 'qwen3-coder-plus']) {
    assert.equal(presetFor(id), null, id)
  }
  // Qwen presets are offered only on the OpenAI-compatible endpoints whose
  // reasoning_effort tables the Bailian docs describe.
  for (const api of ['openai-completions', 'openai-responses']) {
    assert.deepEqual(recommendFor('qwen4-max', api).efforts, { off: 'none', low: 'low', high: 'high', xhigh: 'xhigh' }, api)
    assert.deepEqual(recommendFor('qwen3.8-max', api).efforts, { off: 'none', low: 'low', medium: 'medium', xhigh: 'xhigh' }, api)
  }
  for (const api of ['anthropic-messages', 'google-generative-ai', 'bedrock-converse-stream']) {
    assert.equal(recommendFor('qwen4-max', api), null, api)
  }
  assert.deepEqual(recommendFor('qwen/qwen3.8-flash', 'openai-responses').efforts, { off: 'none', low: 'low', medium: 'medium', xhigh: 'xhigh' })
  assert.deepEqual(recommendFor('alibaba/qwen4-max', 'openai-completions').efforts, { off: 'none', low: 'low', high: 'high', xhigh: 'xhigh' })
})

await test('proxy and vendor id variants resolve to the standard model', () => {
  const same = [
    ['gpt-5.6-terra-openai-compact', 'gpt-5.6-terra'],
    ['gpt-5.5-openai-compact', 'gpt-5.5'],
    ['claude-opus-4-6-thinking', 'claude-opus-4-6'],
    ['claude-sonnet-4-5-20250929-thinking', 'claude-sonnet-4-5'],
    ['anthropic/claude-sonnet-4.6', 'claude-sonnet-4-6'],
    ['openai/gpt-5.5', 'gpt-5.5'],
    ['x-ai/grok-4.6:thinking', 'grok-4.6'],
    ['XiaomiMiMo/MiMo-V2.5-Pro', 'mimo-v2.5-pro'],
    ['z-ai/glm-5.3', 'glm-5.3'],
    ['z-ai/glm-5.4', 'glm-5.4'],
    ['x-ai/grok-4.7', 'grok-4.7'],
    ['google/gemini-4-neon', 'gemini-4-neon'],
    ['Google/gemini-3.1-pro-preview-customtools', 'gemini-3.1-pro-preview-customtools'],
    ['Google/gemini-helium-preview', 'gemini-helium'],
    ['MiniMax/MiniMax-M4', 'minimax-m4'],
    ['MiniMax/DeepSeek-Flash', 'deepseek-flash'],
    ['moonshotai/Kimi-K3', 'kimi-k3'],
    ['moonshotai/Kimi-K3.1-Pro', 'kimi-k3.1-pro'],
    ['gpt-4o-2024-08-06', 'gpt-4o'],
  ]
  for (const [variant, base] of same) {
    assert.equal(normalizeModelId(variant), base, variant)
  }
  // Newer versions than the catalog fall into their family's latest shape.
  assert.deepEqual(Object.keys(presetFor('gpt-6.1').efforts), ['off', 'low', 'medium', 'high', 'xhigh', 'max'])
  // pi-ai 1.11.0 catalogues gpt-6.3-astra with low/medium/high/xhigh/max and
  // no none/minimal, matching the 6.2 astra shape.
  const gpt63Astra = presetFor('gpt-6.3-astra')
  assert.equal(gpt63Astra.family, 'GPT')
  assert.deepEqual(gpt63Astra.efforts, { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' })
  assert.equal(gpt63Astra.adaptive, false)
  assert.deepEqual(presetFor('openai/gpt-6.3-astra').efforts, gpt63Astra.efforts)
  assert.deepEqual(Object.keys(presetFor('claude-opus-6').efforts), ['low', 'medium', 'high', 'xhigh', 'max'])
  assert.deepEqual(Object.keys(presetFor('grok-5').efforts), ['low', 'medium', 'high', 'xhigh'])
  assert.deepEqual(Object.keys(presetFor('glm-6').efforts), ['low', 'high', 'max'])
  assert.deepEqual(Object.keys(presetFor('gpt-oss-120b-free').efforts), ['low', 'medium', 'high'])
  assert.deepEqual(Object.keys(presetFor('grok-4.1-fast-reasoning').efforts), ['low', 'high'])
  assert.deepEqual(Object.keys(presetFor('grok-4.2-mini').efforts), ['low', 'high'])
  assert.deepEqual(Object.keys(presetFor('grok-4-1-fast-reasoning').efforts), ['low', 'high'])
  assert.deepEqual(Object.keys(presetFor('glm-5-3-flash').efforts), ['low', 'high', 'max'])
  assert.equal(presetFor('claude-3-7-sonnet-20250219').family, 'Claude')
  for (const unknown of ['gpt-image-2', 'gpt-4.1', 'gpt-5-chat-latest', 'codex-auto-review', 'composer-2.5', 'claude-3-5-haiku', 'deepseek-ai/DeepSeek-V4-Flash', 'nemotron-3-super-free']) {
    assert.equal(presetFor(unknown), null, unknown)
  }
  // Every preset is valid for pi-ai: only "off" may send nothing, and some level beyond "off".
  for (const id of ['gpt-5', 'gpt-5.1', 'gpt-6-astra', 'claude-opus-5-5', 'grok-4.3', 'glm-5.2', 'mimo-v2.5', 'mimo-v2.6-pro', 'o3']) {
    const efforts = presetFor(id).efforts
    for (const [level, wire] of Object.entries(efforts)) {
      assert.ok(LEVELS.includes(level), `${id}: ${level}`)
      assert.ok(wire === null ? level === 'off' : typeof wire === 'string' && wire.length > 0, `${id}: ${level}`)
    }
    assert.ok(Object.keys(efforts).some((level) => level !== 'off'), id)
  }
})

await test('effortsEqual and classify', () => {
  assert.ok(effortsEqual(undefined, undefined))
  assert.ok(!effortsEqual(undefined, false))
  assert.ok(effortsEqual({ high: 'high', off: null }, { off: null, high: 'high' }))
  assert.ok(!effortsEqual({ off: null }, { off: 'none' }))
  assert.ok(!effortsEqual({ off: null }, {}))
  const recommended = presetFor('gpt-5.5')
  assert.equal(classify(undefined, recommended), 'unset')
  assert.equal(classify(false, recommended), 'disabled')
  assert.equal(classify({ ...recommended.efforts }, recommended), 'preset')
  assert.equal(classify({ high: 'high' }, recommended), 'custom')
  assert.equal(classify({ high: 'high' }, null), 'custom')
})

await test('settlePending keeps only dirty, unchanged staged entries', () => {
  const sol = { id: 'gpt-6.1-sol', reasoningEfforts: { ...presetFor('gpt-6.1-sol').efforts } }
  const haiku = { id: 'claude-haiku-4-5', reasoningEfforts: { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' } }
  const opusEfforts = { ...presetFor('claude-opus-4-8').efforts }
  const opus = { id: 'claude-opus-4-8', reasoningEfforts: opusEfforts }
  const pending = {
    // untouched model: staged preset is still needed
    'gpt-5.5': { next: { high: 'high' }, adaptive: false, base: { efforts: undefined, adaptive: false } },
    // already carries the staged value: not dirty
    'gpt-6.1-sol': { next: { ...presetFor('gpt-6.1-sol').efforts }, adaptive: false, base: { efforts: undefined, adaptive: false } },
    // edited natively after staging (no longer unset): the native edit wins
    'claude-haiku-4-5': { next: { high: 'high' }, adaptive: true, base: { efforts: undefined, adaptive: false } },
    // same levels but adaptive thinking is still missing: must still be written
    'claude-opus-4-8': { next: { ...opusEfforts }, adaptive: true, base: { efforts: { ...opusEfforts }, adaptive: false } },
    // model no longer exists
    'removed-model': { next: { high: 'high' }, adaptive: false, base: { efforts: undefined, adaptive: false } },
  }
  assert.deepEqual(settlePending(pending, [{ id: 'gpt-5.5' }, sol, haiku, opus]), [
    { id: 'gpt-5.5', next: { high: 'high' }, adaptive: false },
    { id: 'claude-opus-4-8', next: opusEfforts, adaptive: true },
  ])
})

await test('computeOps addresses stored models by index', () => {
  const path = ['providers', 'yapi']
  const user = {
    models: [
      { id: 'gpt-5.5' },
      { id: 'claude-opus-4-7', reasoningEfforts: { high: 'high' } },
      { id: 'grok-4.6', reasoningEfforts: { low: 'low' } },
    ],
  }
  const ops = computeOps(user, user, path, [
    { id: 'gpt-5.5', next: { off: 'none', high: 'high' } },
    { id: 'claude-opus-4-7', next: { off: null, high: 'high' }, adaptive: true },
    { id: 'grok-4.6', next: undefined },
    { id: 'removed-model', next: { high: 'high' } },
  ])
  assert.deepEqual(ops, [
    { op: 'set', path: ['providers', 'yapi', 'models', '0', 'reasoningEfforts'], value: { off: 'none', high: 'high' } },
    { op: 'set', path: ['providers', 'yapi', 'models', '1', 'reasoningEfforts'], value: { off: null, high: 'high' } },
    { op: 'set', path: ['providers', 'yapi', 'models', '1', 'compat', 'forceAdaptiveThinking'], value: true },
    { op: 'unset', path: ['providers', 'yapi', 'models', '2', 'reasoningEfforts'] },
  ])
  // Already stored: nothing to write.
  assert.deepEqual(computeOps(user, user, path, [{ id: 'grok-4.6', next: { low: 'low' } }]), [])
})

await test('computeOps writes the whole list when the user layer lacks it', () => {
  const effective = { models: [{ id: 'glm-5.3', name: 'GLM' }, { id: 'glm-4.7' }] }
  const ops = computeOps({}, effective, ['providers', 'zai'], [{ id: 'glm-5.3', next: { low: 'low', high: 'high' } }])
  assert.deepEqual(ops, [
    {
      op: 'set',
      path: ['providers', 'zai', 'models'],
      value: [{ id: 'glm-5.3', name: 'GLM', reasoningEfforts: { low: 'low', high: 'high' } }, { id: 'glm-4.7' }],
    },
  ])
  assert.notEqual(ops[0].value[1], effective.models[1], 'the effective list is copied, not shared')
})

await test('commitChanges re-reads and retries a revision conflict', async () => {
  const path = ['providers', 'yapi']
  let revision = 4
  const calls = []
  const accepted = []
  const remote = {
    settings: {
      describe: async () => ({
        ok: true,
        value: { writable: true, namespaces: [{ ns: 'llm-pi-ai', revision, user: { providers: { yapi: { models: [{ id: 'gpt-5.5' }] } } }, value: { providers: { yapi: { models: [{ id: 'gpt-5.5' }] } } } }] },
      }),
      mutate: async (ns, ops, expected) => {
        calls.push({ ns, ops, expected })
        if (calls.length === 1) {
          revision = 5
          return { ok: false, error: { code: 'settings/conflict', message: 'changed' } }
        }
        return { ok: true, value: { ns, revision: expected + 1 } }
      },
    },
  }
  const pending = { 'gpt-5.5': { next: { high: 'high' }, adaptive: false, base: { efforts: undefined, adaptive: false } } }
  const result = await commitChanges(remote, { acceptView: (view) => accepted.push(view) }, 'llm-pi-ai', path, pending)
  assert.deepEqual(result, { ok: true, count: 1 })
  assert.deepEqual(calls.map((call) => call.expected), [4, 5])
  assert.equal(calls[1].ns, 'llm-pi-ai')
  assert.deepEqual(calls[1].ops, [{ op: 'set', path: ['providers', 'yapi', 'models', '0', 'reasoningEfforts'], value: { high: 'high' } }])
  assert.deepEqual(accepted, [{ ns: 'llm-pi-ai', revision: 6 }])

  const refused = await commitChanges(
    { settings: { describe: remote.settings.describe, mutate: async () => ({ ok: false, error: { code: 'settings/invalid', message: 'bad' } }) } },
    undefined,
    'llm-pi-ai',
    path,
    pending,
  )
  assert.deepEqual(refused, { ok: false, code: 'settings/invalid', message: 'bad' })
})

await test('commitChanges writes a pi-ai provider row in its own root namespace', async () => {
  const calls = []
  const ns = 'team-gateway'
  const remote = {
    settings: {
      describe: async () => ({
        ok: true,
        value: {
          writable: true,
          namespaces: [{
            ns,
            revision: 2,
            user: {},
            value: { api: 'openai-completions', models: [{ id: 'gpt-5.5' }] },
          }],
        },
      }),
      mutate: async (namespace, ops, expected) => {
        calls.push({ namespace, ops, expected })
        return { ok: true, value: { ns: namespace, revision: expected + 1 } }
      },
    },
  }
  const pending = { 'gpt-5.5': { next: { high: 'high' }, adaptive: false, base: { efforts: undefined, adaptive: false } } }
  const result = await commitChanges(remote, undefined, ns, [], pending)
  assert.deepEqual(result, { ok: true, count: 1 })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].namespace, ns)
  assert.equal(calls[0].expected, 2)
  assert.deepEqual(calls[0].ops, [
    { op: 'set', path: ['models'], value: [{ id: 'gpt-5.5', reasoningEfforts: { high: 'high' } }] },
  ])
})

await test('commitChanges drops a staged entry the editor changed natively', async () => {
  let mutated = 0
  const remote = {
    settings: {
      describe: async () => ({
        ok: true,
        value: {
          writable: true,
          namespaces: [{
            ns: 'llm-pi-ai',
            revision: 3,
            user: { providers: { yapi: { models: [{ id: 'gpt-5.5', reasoningEfforts: { low: 'low' } }] } } },
            value: { providers: { yapi: { models: [{ id: 'gpt-5.5', reasoningEfforts: { low: 'low' } }] } } },
          }],
        },
      }),
      mutate: async () => {
        mutated += 1
        return { ok: true, value: {} }
      },
    },
  }
  const pending = { 'gpt-5.5': { next: { high: 'high' }, adaptive: false, base: { efforts: undefined, adaptive: false } } }
  const result = await commitChanges(remote, undefined, 'llm-pi-ai', ['providers', 'yapi'], pending)
  assert.deepEqual(result, { ok: true, count: 0 })
  assert.equal(mutated, 0)
})

await test('panel lists recognized models with recommended chips and stage actions', () => {
  const changes = []
  const opusEfforts = { ...presetFor('claude-opus-4-7').efforts }
  const tree = ReasoningPanel({
    t,
    api: 'openai-completions',
    readOnly: false,
    pending: { 'grok-4.6': { next: { low: 'low', high: 'high' }, adaptive: false, base: { efforts: undefined, adaptive: false } } },
    models: [
      { id: 'gpt-5.5', name: 'GPT 5.5' },
      { id: 'claude-opus-4-7', reasoningEfforts: opusEfforts },
      { id: 'grok-4.6' },
      { id: 'composer-2.5' },
    ],
    onChange: (model, next, options) => changes.push({ id: model.id, next, options }),
    onReset: () => changes.push('reset'),
  })
  const nodes = walk(tree)
  const rows = nodes.filter((node) => node.type === 'li')
  assert.deepEqual(rows.map((row) => row.key), ['gpt-5.5', 'claude-opus-4-7', 'grok-4.6'], 'unrecognized models are not listed')
  assert.deepEqual(tagsOf(tree), ['tag.unset', 'tag.matches', 'tag.pending'])

  // Recommended levels, weakest first; tooltips carry the API values.
  const chips = walk(rows[0]).filter((node) => node.type === 'span' && node.props.className.includes('dre-chip--on'))
  assert.deepEqual(chips.map((chip) => chip.key), ['off', 'low', 'medium', 'high', 'xhigh'])
  assert.equal(chips.find((chip) => chip.key === 'off').props.title, 'chip.wire{"wire":"none"}')
  assert.equal(chips.find((chip) => chip.key === 'low').props.title, 'chip.wire{"wire":"low"}')

  // Per-row Apply stages that model's preset; already matching and staged rows have no such button.
  const applyButtons = buttonsOf(tree, 'apply')
  assert.equal(applyButtons.length, 1)
  assert.equal(applyButtons[0].props['aria-label'], 'button.aria{"model":"GPT 5.5"}')
  applyButtons[0].props.onClick()
  assert.deepEqual(changes.pop(), {
    id: 'gpt-5.5',
    next: { off: 'none', low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh' },
    options: { adaptive: false },
  })

  // Bulk presets cover the recognized rows not already matching or staged.
  const bulk = buttonsOf(tree, 'presets')[0]
  assert.equal(bulk.props.children, 'applyPresets{"count":"1"}')
  bulk.props.onClick()
  assert.deepEqual(changes.splice(0).map((change) => change.id), ['gpt-5.5'])
  buttonsOf(tree, 'undo')[0].props.onClick()
  assert.deepEqual(changes.pop(), 'reset')
})

await test('panel on an anthropic route turns on adaptive thinking for Claude presets', () => {
  const changes = []
  const tree = ReasoningPanel({
    t,
    api: 'anthropic-messages',
    pending: {},
    models: [{ id: 'claude-opus-4-8' }, { id: 'claude-haiku-4-5' }],
    onChange: (model, next, options) => changes.push({ id: model.id, options }),
    onReset: () => {},
  })
  assert.ok(textOf(tree).includes('hint.adaptive'))
  for (const button of buttonsOf(tree, 'apply')) button.props.onClick()
  assert.deepEqual(changes, [
    { id: 'claude-opus-4-8', options: { adaptive: true } },
    { id: 'claude-haiku-4-5', options: { adaptive: false } },
  ])

  // Same levels without the adaptive flag are not yet a match on this protocol.
  const opusEfforts = { ...presetFor('claude-opus-4-8').efforts }
  const panelWith = (compat) => ReasoningPanel({
    t,
    api: 'anthropic-messages',
    pending: {},
    models: [{ id: 'claude-opus-4-8', reasoningEfforts: opusEfforts, ...(compat ? { compat: { forceAdaptiveThinking: true } } : {}) }],
    onChange: () => {},
    onReset: () => {},
  })
  assert.deepEqual(tagsOf(panelWith(false)), ['tag.custom'])
  assert.deepEqual(tagsOf(panelWith(true)), ['tag.matches'])
})

await test('panel stages protocol-fitted presets for a Gemini route', () => {
  const changes = []
  const tree = ReasoningPanel({
    t,
    api: 'google-generative-ai',
    pending: {},
    models: [{ id: 'gemini-2.5-pro' }, { id: 'gemini-4-neon' }, { id: 'gemma-4-31b-it' }],
    onChange: (model, next, options) => changes.push({ id: model.id, next, options }),
    onReset: () => {},
  })
  // Gemini 2.5 may keep Minimal but cannot carry Off under this protocol.
  const rows = walk(tree).filter((node) => node.type === 'li')
  const firstChips = walk(rows[0]).filter((node) => node.type === 'span' && node.props.className.includes('dre-chip--on'))
  assert.deepEqual(firstChips.map((chip) => chip.key), ['minimal', 'low', 'medium', 'high'])
  assert.ok(!textOf(tree).includes('hint.adaptive'))

  for (const button of buttonsOf(tree, 'apply')) button.props.onClick()
  assert.deepEqual(changes, [
    {
      id: 'gemini-2.5-pro',
      next: { minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' },
      options: { adaptive: false },
    },
    {
      id: 'gemini-4-neon',
      next: { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh' },
      options: { adaptive: false },
    },
    {
      id: 'gemma-4-31b-it',
      next: { minimal: 'minimal', high: 'high' },
      options: { adaptive: false },
    },
  ])
  // The catalog-shaped Gemini 2.5 preset (which includes Off) is not a match
  // for this protocol; the fitted preset is.
  const protocolTags = (reasoningEfforts) => tagsOf(ReasoningPanel({
    t,
    api: 'google-generative-ai',
    pending: {},
    models: [{ id: 'gemini-2.5-pro', reasoningEfforts }],
    onChange: () => {},
    onReset: () => {},
  }))
  assert.deepEqual(protocolTags({ off: null, minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' }), ['tag.custom'])
  assert.deepEqual(protocolTags({ minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' }), ['tag.matches'])
})

await test('panel is hidden without recognized models and respects read-only', () => {
  assert.equal(ReasoningPanel({ t, models: [], pending: {} }), null)
  assert.equal(ReasoningPanel({ t, models: [{ id: 'composer-2.5' }], pending: {} }), null)
  const tree = ReasoningPanel({
    t,
    readOnly: true,
    models: [{ id: 'gpt-5.5' }],
    pending: {},
    onChange: () => {},
    onReset: () => {},
  })
  assert.ok(textOf(tree).includes('hint.readOnly'))
  assert.ok(walk(tree).filter((node) => node.type === 'button').every((button) => button.props.disabled === true))
})

await test('panel expands per-model buttons only for rows that still need the preset', () => {
  // A model that already carries the preset gets a tag, not an apply action.
  const tree = ReasoningPanel({
    t,
    models: [{ id: 'grok-4.3', reasoningEfforts: { ...presetFor('grok-4.3').efforts } }],
    pending: {},
    onChange: () => {},
    onReset: () => {},
  })
  assert.deepEqual(tagsOf(tree), ['tag.matches'])
  assert.equal(buttonsOf(tree, 'apply').length, 0)
  assert.equal(buttonsOf(tree, 'presets')[0].props.disabled, true)
})

class FakeEl {
  constructor(tag, classes = []) {
    this.tagName = tag.toUpperCase()
    this.classList = new Set(classes)
    this.children = []
    this.parentElement = null
  }
  appendChild(child) {
    if (child.parentElement) child.remove()
    this.children.push(child)
    child.parentElement = this
    return child
  }
  insertBefore(child, reference) {
    if (!this.children.includes(reference)) throw new Error('reference is not a child')
    if (child.parentElement) child.remove()
    const index = this.children.indexOf(reference)
    this.children.splice(index, 0, child)
    child.parentElement = this
    return child
  }
  remove() {
    const parent = this.parentElement
    if (!parent) return
    const index = parent.children.indexOf(this)
    if (index >= 0) parent.children.splice(index, 1)
    this.parentElement = null
  }
  get nextElementSibling() {
    const parent = this.parentElement
    if (!parent) return null
    const index = parent.children.indexOf(this)
    return parent.children[index + 1] ?? null
  }
}

await test('scopeOf finds the provider card row, or the slot outlet outside a row', () => {
  const row = new FakeEl('li')
  const outlet = new FakeEl('div')
  const anchor = new FakeEl('span')
  row.appendChild(outlet)
  outlet.appendChild(anchor)
  assert.equal(scopeOf(anchor), row)

  const addPanel = new FakeEl('div')
  const addOutlet = new FakeEl('div')
  const addAnchor = new FakeEl('span')
  addPanel.appendChild(addOutlet)
  addOutlet.appendChild(addAnchor)
  assert.equal(scopeOf(addAnchor), addOutlet)
})

await test('placeHost inserts the panel just above the editor footer and appends without one', () => {
  const editor = new FakeEl('div', ['jrmgQW_editor'])
  const header = new FakeEl('div', ['jrmgQW_editorHeader'])
  const field = new FakeEl('div', ['jrmgQW_field'])
  const footer = new FakeEl('div', ['jrmgQW_editorFooter', 'jrmgQW_editorFooterSticky'])
  editor.appendChild(header)
  editor.appendChild(field)
  editor.appendChild(footer)
  const host = new FakeEl('div', ['dre-host'])
  placeHost(editor, host)
  assert.deepEqual(editor.children.map((child) => child === host ? 'host' : child.classList.has('jrmgQW_editorHeader') ? 'header' : child.classList.has('jrmgQW_editorFooter') ? 'footer' : 'field'), ['header', 'field', 'host', 'footer'])
  assert.equal(host.nextElementSibling, footer)
  // Idempotent: syncing again must not move or duplicate the host.
  placeHost(editor, host)
  assert.equal(editor.children.filter((child) => child === host).length, 1)
  assert.equal(host.nextElementSibling, footer)

  const bare = new FakeEl('div', ['jrmgQW_editor'])
  const field2 = new FakeEl('div', ['jrmgQW_field'])
  bare.appendChild(field2)
  const host2 = new FakeEl('div', ['dre-host'])
  placeHost(bare, host2)
  assert.equal(bare.children.at(-1), host2)
})

await test('card renders only an anchor until its editor opens', () => {
  const source = { subscribe: () => () => {}, getSnapshot: () => ({ status: 'ready', view: { writable: true, namespaces: [] } }) }
  const card = ProviderCardReasoning({
    t,
    provider: { provider: 'yapi', settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'yapi'], declared: true },
    settingsSource: source,
    commitReasoning: async () => ({ ok: true, count: 0 }),
  })
  const nodes = walk(card)
  assert.deepEqual(nodes.map((node) => node.type), [Fragment, 'span'])
  assert.equal(nodes[1].props.hidden, true)
  assert.equal(portals.length, 0)

  // A pi-ai provider row keeps its profile at its own namespace root: enabled too.
  const row = ProviderCardReasoning({
    t,
    provider: { provider: 'team-gateway', settingsNs: 'team-gateway', settingsPath: [] },
    settingsSource: source,
    commitReasoning: async () => ({ ok: true, count: 0 }),
  })
  assert.deepEqual(walk(row).map((node) => node.type), [Fragment, 'span'])

  // A card without a usable settings address renders nothing.
  const invalid = ProviderCardReasoning({ t, provider: { settingsNs: '', settingsPath: [] }, settingsSource: source, commitReasoning: async () => ({}) })
  assert.equal(invalid, null)
})

await test('add-provider opt-in renders a checkbox and respects read-only', () => {
  const toggles = []
  const tree = AddProviderReasoningPanel({
    t,
    checked: false,
    disabled: false,
    onToggle: (value) => toggles.push(value),
  })
  const checkbox = walk(tree).find((node) => node.type === 'input')
  assert.equal(checkbox.props.type, 'checkbox')
  assert.equal(checkbox.props.checked, false)
  assert.ok(textOf(tree).includes('add.title'))
  assert.ok(textOf(tree).includes('add.hint'))
  checkbox.props.onChange({ target: { checked: true } })
  assert.deepEqual(toggles, [true])

  const readOnly = AddProviderReasoningPanel({ t, checked: true, disabled: true, onToggle: () => {} })
  const disabled = walk(readOnly).find((node) => node.type === 'input')
  assert.equal(disabled.props.checked, true)
  assert.equal(disabled.props.disabled, true)
  assert.ok(textOf(readOnly).includes('hint.readOnly'))
})

await test('provider-card slot marks unconfigured catalog drafts for the add flow', () => {
  const draft = ProviderCardSlot({
    configured: false,
    provider: { settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'anthropic'] },
  })
  assert.equal(draft.type, AddProviderMarker)
  const marker = AddProviderMarker(draft.props)
  assert.equal(marker.type, 'span')
  assert.equal(marker.props.hidden, true)
  assert.deepEqual(JSON.parse(marker.props['data-dre-add']), {
    settingsNs: 'llm-pi-ai',
    settingsPath: ['providers', 'anthropic'],
  })

  const configured = ProviderCardSlot({
    configured: true,
    provider: { settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'anthropic'] },
  })
  assert.equal(configured.type, ProviderCardReasoning)
})

await test('add-provider DOM helpers resolve catalog and custom drafts', () => {
  const marker = {
    dataset: { dreAdd: JSON.stringify({ settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'anthropic'] }) },
  }
  const catalogEditor = { classList: new Set(['jrmgQW_editor']) }
  const catalogPanel = {
    hidden: false,
    querySelectorAll: () => [catalogEditor],
    querySelector: (selector) => (selector === '[data-dre-add]' ? marker : null),
  }
  const routeInput = { value: 'acme-gateway' }
  const customEditor = {
    classList: new Set(['jrmgQW_editor']),
    querySelector: (selector) => (selector.includes('acme-gateway') ? routeInput : null),
  }
  const customPanel = {
    hidden: false,
    querySelectorAll: () => [customEditor],
    querySelector: () => null,
  }
  const docWith = (catalogPanels, customPanels) => ({
    querySelectorAll: (selector) => (selector.includes('-catalog-panel') ? catalogPanels : customPanels),
  })

  assert.equal(catalogAddTarget({ ...catalogPanel, querySelector: () => null }), null)
  const catalog = addContextOf(docWith([catalogPanel], [customPanel]))
  assert.equal(catalog.kind, 'catalog')
  assert.equal(catalog.editor, catalogEditor)
  assert.equal(catalog.settingsNs, 'llm-pi-ai')
  assert.deepEqual(catalog.settingsPath, ['providers', 'anthropic'])
  assert.equal(addTargetAtClick(catalog), catalog)

  const custom = addContextOf(docWith([{ ...catalogPanel, hidden: true }], [customPanel]))
  assert.equal(custom.kind, 'custom')
  assert.equal(custom.editor, customEditor)
  assert.equal(custom.settingsNs, 'llm-pi-ai')
  assert.deepEqual(custom.settingsPath, ['providers', 'acme-gateway'])
  routeInput.value = 'acme-gateway-2'
  assert.deepEqual(addTargetAtClick(custom).settingsPath, ['providers', 'acme-gateway-2'])
  assert.equal(addContextOf(docWith([], [])), null)
})

await test('recommendedPending targets only dirty recognized models', () => {
  const opusEfforts = { ...presetFor('claude-opus-4-7').efforts }
  const pending = recommendedPending([
    { id: 'gpt-6.2-astra' },
    { id: 'claude-opus-4-7', reasoningEfforts: opusEfforts, compat: { forceAdaptiveThinking: true } },
    { id: 'composer-2.5' },
  ], 'anthropic-messages')
  assert.deepEqual(Object.keys(pending), ['gpt-6.2-astra'])
  assert.deepEqual(pending['gpt-6.2-astra'].next, { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' })
  assert.equal(pending['gpt-6.2-astra'].adaptive, false)
})

await test('commitRecommended writes presets for a newly added custom provider', async () => {
  const path = ['providers', 'acme']
  const calls = []
  const accepted = []
  const remote = {
    settings: {
      describe: async () => ({
        ok: true,
        value: {
          writable: true,
          namespaces: [{
            ns: 'llm-pi-ai',
            revision: 7,
            user: { providers: { acme: { api: 'anthropic-messages', models: [{ id: 'claude-opus-4-7' }, { id: 'gpt-6.2-astra' }, { id: 'composer-2.5' }] } } },
            value: { providers: { acme: { api: 'anthropic-messages', models: [{ id: 'claude-opus-4-7' }, { id: 'gpt-6.2-astra' }, { id: 'composer-2.5' }] } } },
          }],
        },
      }),
      mutate: async (ns, ops, expected) => {
        calls.push({ ns, ops, expected })
        return { ok: true, value: { ns, revision: expected + 1 } }
      },
    },
  }
  const result = await commitRecommended(remote, { acceptView: (view) => accepted.push(view) }, 'llm-pi-ai', path)
  assert.deepEqual(result, { ok: true, count: 2 })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].expected, 7)
  assert.deepEqual(calls[0].ops, [
    { op: 'set', path: ['providers', 'acme', 'models', '0', 'reasoningEfforts'], value: { off: null, low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' } },
    { op: 'set', path: ['providers', 'acme', 'models', '0', 'compat', 'forceAdaptiveThinking'], value: true },
    { op: 'set', path: ['providers', 'acme', 'models', '1', 'reasoningEfforts'], value: { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' } },
  ])
  assert.deepEqual(accepted, [{ ns: 'llm-pi-ai', revision: 8 }])
})

await test('commitRecommended uses base-layer catalog models and retries a conflict', async () => {
  const calls = []
  let revision = 11
  const remote = {
    settings: {
      describe: async () => ({
        ok: true,
        value: {
          writable: true,
          namespaces: [{
            ns: 'llm-pi-ai',
            revision,
            user: {},
            value: { providers: { anthropic: { apiKeyEnv: 'ANTHROPIC_API_KEY' } } },
            base: { providers: { anthropic: { api: 'anthropic-messages', models: [{ id: 'claude-opus-4-7' }, { id: 'composer-2.5' }] } } },
          }],
        },
      }),
      mutate: async (ns, ops, expected) => {
        calls.push({ ops, expected })
        if (calls.length === 1) {
          revision = 12
          return { ok: false, error: { code: 'settings/conflict', message: 'changed' } }
        }
        return { ok: true, value: { ns, revision: expected + 1 } }
      },
    },
  }
  const result = await commitRecommended(remote, undefined, 'llm-pi-ai', ['providers', 'anthropic'])
  assert.deepEqual(result, { ok: true, count: 1 })
  assert.deepEqual(calls.map((call) => call.expected), [11, 12])
  assert.deepEqual(calls[1].ops, [{
    op: 'set',
    path: ['providers', 'anthropic', 'models'],
    value: [
      {
        id: 'claude-opus-4-7',
        reasoningEfforts: { off: null, low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' },
        compat: { forceAdaptiveThinking: true },
      },
      { id: 'composer-2.5' },
    ],
  }])
})

await test('commitRecommended skips already matching providers without mutating', async () => {
  let mutated = 0
  const efforts = { ...presetFor('claude-opus-4-7').efforts }
  const model = { id: 'claude-opus-4-7', reasoningEfforts: efforts, compat: { forceAdaptiveThinking: true } }
  const remote = {
    settings: {
      describe: async () => ({
        ok: true,
        value: {
          writable: true,
          namespaces: [{
            ns: 'llm-pi-ai',
            revision: 2,
            user: { providers: { anthropic: { api: 'anthropic-messages', models: [model] } } },
            value: { providers: { anthropic: { api: 'anthropic-messages', models: [model] } } },
          }],
        },
      }),
      mutate: async () => {
        mutated += 1
        return { ok: true, value: {} }
      },
    },
  }
  const result = await commitRecommended(remote, undefined, 'llm-pi-ai', ['providers', 'anthropic'])
  assert.deepEqual(result, { ok: true, count: 0 })
  assert.equal(mutated, 0)
})

console.log(`\n${passed} tests passed`)
