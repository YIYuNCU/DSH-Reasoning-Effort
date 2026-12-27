/**
 * dsh-desktop-ui-reasoning-effort, browser half.
 *
 * Since DSH 0.3.0 the Models settings page edits reasoning levels per model
 * natively (模型选项 → 推理等级). This plugin adds what the native editor does
 * not: one-click recommended levels for the models it recognizes, taken from
 * the pi-ai 1.11.0 catalog, including the wire values and Claude's adaptive
 * thinking flag. It writes `reasoningEfforts` under a provider profile, in the
 * namespace that owns the profile (`llm-pi-ai`, or a pi-ai provider row's own
 * namespace at its root).
 *
 * Placement: the page exposes no slot inside the provider editor, so the plugin
 * registers into the keyed `settings.models.provider-card` slot (keyed by the
 * serving adapter namespace, `llm-pi-ai`) and portals its panel into the open
 * editor, just above the editor footer. Edits are held as a draft and written
 * right after the editor's own 「应用」 succeeds (the editor closes), so they
 * never race the editor's revision; 「取消」 discards them. A second registration
 * on `settings.models.footer` watches both add-provider drafts (catalog and
 * custom) and offers an opt-in post-save apply of the recommended presets.
 *
 * Hand-written bundle: it only requires platform baseline modules, so it needs
 * no build step.
 */
window.__ModuleLoader__.load({
	id: "dsh-desktop-ui-reasoning-effort",
	factory: (require) => {
		var module = { exports: {} }
		var exports = module.exports
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" })

		const react = require("react")
		const react_dom = require("react-dom")
		const react_jsx_runtime = require("react/jsx-runtime")
		const jsx = react_jsx_runtime.jsx
		const jsxs = react_jsx_runtime.jsxs

		const PLUGIN = "dsh-desktop-ui-reasoning-effort"
		/** Dictionary namespace owned by this plugin. */
		const NS = "desktopUiReasoningEffort"
		/** The pi-ai adapter family namespace: the provider-card slot key for every pi-ai route. */
		const SETTINGS_NS = "llm-pi-ai"
		/** pi-ai thinking levels, weakest first. */
		const LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"]
		/** How long after a click on the editor's 「应用」 its closing still counts as "applied". */
		const ARM_WINDOW_MS = 30000
		const EMPTY = Object.freeze({})

		//#region dictionaries

		const zh = {
			title: "思考强度预设",
			intro: "按模型名套用 pi-ai 1.11.0 目录里的推荐档位。改动先暂存，点下方「应用」写入；点「取消」放弃。DSH 0.3.0 起也可以在每个模型行的「模型选项 → 推理等级」里逐档自定义。",
			applyPresets: "套用推荐预设（{count}）",
			undo: "撤销暂存",
			"button.apply": "套用",
			"button.aria": "为 {model} 套用推荐预设",
			"tag.matches": "已符合",
			"tag.pending": "已暂存",
			"tag.unset": "未设置",
			"tag.custom": "当前自定义",
			"tag.disabled": "当前已关闭",
			"chip.wire": "发送值：{wire}",
			"chip.silent": "不发送思考参数",
			"chip.group": "{model} 的推荐档位",
			"hint.pending": "{count} 个模型已暂存，点击下方「应用」后保存。",
			"hint.adaptive": "Anthropic 协议下带自适应思考的预设（Claude 新模型、MiniMax M3.1+）还会同时开启 compat.forceAdaptiveThinking。",
			"hint.readOnly": "当前配置只读。",
			"status.saved": "已保存 {count} 个模型的思考强度。如果模型选择器里没有立即出现，刷新页面即可。",
			"status.addNone": "渠道已保存，但没有可套用的推荐档位。",
			"status.failed": "思考强度保存失败：{message}",
			"status.conflict": "配置在别处被修改了，请重新打开编辑后再试。",
			"add.title": "添加时套用思考强度",
			"add.hint": "保存渠道后，按 pi-ai 1.11.0 目录为已保存模型列表里能认出的模型套用推荐档位；取消不会写入。",
		}

		const en = {
			title: "Reasoning effort presets",
			intro: "Apply the pi-ai 1.11.0 catalog's recommended levels by model name. Changes are staged, written when you click Apply below, and discarded on Cancel. Since DSH 0.3.0 you can also edit levels per model under Model options → Reasoning levels.",
			applyPresets: "Apply recommended presets ({count})",
			undo: "Undo staged",
			"button.apply": "Apply",
			"button.aria": "Apply the recommended preset to {model}",
			"tag.matches": "Matches",
			"tag.pending": "Staged",
			"tag.unset": "Not set",
			"tag.custom": "Custom",
			"tag.disabled": "Reasoning off",
			"chip.wire": "Sends: {wire}",
			"chip.silent": "Sends no reasoning parameter",
			"chip.group": "Recommended levels of {model}",
			"hint.pending": "{count} model(s) staged. Click Apply below to save.",
			"hint.adaptive": "Presets that use adaptive thinking (recent Claude models, MiniMax M3.1+) also turn on compat.forceAdaptiveThinking on the Anthropic protocol.",
			"hint.readOnly": "The configuration is read-only.",
			"status.saved": "Saved reasoning effort for {count} model(s). Refresh the page if the model picker does not show it yet.",
			"status.addNone": "Provider saved, but there were no recommended presets to apply.",
			"status.failed": "Could not save reasoning effort: {message}",
			"status.conflict": "The configuration changed elsewhere. Reopen the editor and try again.",
			"add.title": "Apply reasoning effort while adding",
			"add.hint": "After saving the provider, apply the pi-ai 1.11.0 recommended levels to recognized models in its saved model list. Cancel writes nothing.",
		}

		//#endregion

		//#region presets

		/**
		 * Parse a compact effort spec: `"off=none,low,high"` declares `off` sending
		 * "none" and `low`/`high` sending their own names. A bare `off` sends nothing.
		 */
		function effortsOf(spec) {
			const out = {}
			for (const part of spec.split(",")) {
				const [level, wire] = part.split("=")
				out[level] = wire !== undefined ? wire : level === "off" ? null : level
			}
			return out
		}

		function preset(family, spec, adaptive) {
			return { family, efforts: effortsOf(spec), adaptive: adaptive === true }
		}

		/** `[major, minor]` is at least `[a, b]`. */
		function atLeast(major, minor, a, b) {
			return major > a || (major === a && minor >= b)
		}

		/**
		 * Reduce a provider-specific model id to its standard form: drop a vendor
		 * prefix (`openai/`), routing tags (`:thinking`, `@date`), proxy variant
		 * suffixes (`-thinking`, `-openai-compact`) and date stamps, and spell
		 * Claude versions with dashes (`claude-opus-4.7` → `claude-opus-4-7`).
		 */
		function normalizeModelId(id) {
			let s = String(id).trim().toLowerCase()
			s = s.slice(s.lastIndexOf("/") + 1)
			s = s.replace(/[:@].*$/, "")
			let previous
			do {
				previous = s
				s = s.replace(/-(?:thinking|nothinking|openai-compact|compact|preview|exp|\d{8}|\d{4}-\d{2}-\d{2})$/, "")
			} while (s !== previous)
			s = s.replace(/^claude-(opus|sonnet|haiku|fable)-(\d+)\.(\d+)/, "claude-$1-$2-$3")
			s = s.replace(/^(grok|glm)-(\d+)-(\d+)(?=-|$)/, "$1-$2.$3")
			s = s.replace(/^qwen-?(\d+)-(\d+)(?=-|$)/, "qwen$1.$2")
			s = s.replace(/^claude-3\.7-/, "claude-3-7-")
			return s
		}

		/**
		 * The recommended effort levels of a standard GPT, Claude, Gemini (with
		 * Gemma and Deep Research), Grok, GLM, Kimi, MiniMax, MiMo or Qwen model,
		 * mirroring the pi-ai 1.11.0 catalogs (Qwen follows Alibaba Cloud's
		 * Model Studio effort docs). Claude drops `minimal`, which Anthropic's
		 * effort scale does not have (pi-ai maps it to `low`).
		 * @returns `{ family, efforts, adaptive }`, or null for an unrecognized or
		 * non-reasoning model.
		 */
		function presetFor(id) {
			const n = normalizeModelId(id)
			let m

			if (n === "chat-latest") return preset("GPT", "off,minimal,low,medium,high")
			// GPT's "daybreak" releases are not matched by the numeric gpt-<version> pattern.
			if (/^gpt-daybreak-(?:blue|red)-latest$/.test(n)) return preset("GPT", "off=none,low,medium,high,xhigh,max")

			if ((m = /^gpt-(\d+)(?:\.(\d+))?(.*)$/.exec(n)) !== null) {
				const major = Number(m[1])
				const minor = m[2] === undefined ? 0 : Number(m[2])
				const rest = m[3]
				const at = (a, b) => atLeast(major, minor, a, b)
				if (!at(5, 0)) return null
				if (/^-chat(?:-|$)/.test(rest)) return major === 5 && minor === 2 ? preset("GPT", "medium,xhigh") : null
				if (/-pro(?:-|$)/.test(rest)) return preset("GPT", at(5, 2) ? "medium,high,xhigh" : "high")
				if (/-codex-spark(?:-|$)/.test(rest)) return preset("GPT", "low,medium,high,xhigh")
				// 1.9.0: some 6.x variants can no longer turn reasoning off (astra,
				// cyber, and 6.1+ "sol"), while 6.1 "terra" and the 6.2 "astra" still can.
				if (at(6, 0)) {
					const noOff = /-(?:astra|cyber)(?:-|$)/.test(rest) || (at(6, 1) && /-sol(?:-|$)/.test(rest))
					return preset("GPT", noOff ? "low,medium,high,xhigh,max" : "off=none,low,medium,high,xhigh,max")
				}
				if (at(5, 6)) {
					return preset("GPT", /-cyber(?:-|$)/.test(rest) ? "low,medium,high,xhigh,max" : "off=none,low,medium,high,xhigh,max")
				}
				if (at(5, 2)) return preset("GPT", "off=none,low,medium,high,xhigh")
				if (at(5, 1)) return preset("GPT", "off=none,low,medium,high")
				return preset("GPT", "minimal,low,medium,high")
			}

			if (/^gpt-oss(?:-|$)/.test(n)) return preset("GPT", "low,medium,high")
			if (/^o[134](?:-|$)/.test(n)) return preset("OpenAI o", "low,medium,high")

			if ((m = /^claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2}))?(?:-|$)/.exec(n)) !== null) {
				const tier = m[1]
				const major = Number(m[2])
				const minor = m[3] === undefined ? 0 : Number(m[3])
				const at = (a, b) => atLeast(major, minor, a, b)
				if (tier === "fable") return preset("Claude", "low,medium,high,xhigh,max", true)
				// 1.9.0: Opus 5.0 still offers Off, while Opus 5.5, Sonnet 5.5 and
				// the Fable line start at Low.
				if (tier === "opus" && at(5, 0)) {
					return preset("Claude", major === 5 && minor === 0 ? "off,low,medium,high,xhigh,max" : "low,medium,high,xhigh,max", true)
				}
				if (tier === "sonnet" && at(5, 5)) return preset("Claude", "low,medium,high,xhigh,max", true)
				if (at(4, 7)) return preset("Claude", "off,low,medium,high,xhigh,max", true)
				if (at(4, 6)) return preset("Claude", "off,low,medium,high,max", true)
				if (at(4, 0) && (tier !== "haiku" || at(4, 5))) return preset("Claude", "off,low,medium,high")
				return null
			}
			if (/^claude-3-7-sonnet(?:-|$)/.test(n)) return preset("Claude", "off,low,medium,high")

			// Google: Gemini 2.5 through 4, the latest aliases, and the Gemma /
			// Deep Research models shipped in the same catalog. `xhigh` appears
			// only on Gemini 4 hydrogen and neon; 3.7+ and 3.1 Pro have no Minimal.
			if ((m = /^gemini-(\d+)(?:\.(\d+))?(.*)$/.exec(n)) !== null) {
				const major = Number(m[1])
				const minor = m[2] === undefined ? 0 : Number(m[2])
				const rest = m[3]
				const at = (a, b) => atLeast(major, minor, a, b)
				if (major < 2) return null
				if (major === 2) return at(2, 5) ? preset("Gemini", "off,minimal,low,medium,high") : null
				if (major === 3) {
					if (/-pro(?:-|$)/.test(rest)) return preset("Gemini", at(3, 1) ? "low,medium,high" : "minimal,low,medium,high")
					return at(3, 7) ? preset("Gemini", "low,medium,high") : preset("Gemini", "minimal,low,medium,high")
				}
				if (major === 4) {
					return preset("Gemini", /-(?:hydrogen|neon)(?:-|$)/.test(rest) ? "low,medium,high,xhigh" : "low,medium,high")
				}
				return null
			}
			// 1.11.0: Gemini Helium joins the aliases, while gemini-flash-latest
			// drops Minimal (gemini-flash-lite-latest keeps it).
			if (/^gemini-helium(?:-|$)/.test(n)) return preset("Gemini", "minimal,low,medium,high,xhigh")
			if (/^gemini-flash-latest$/.test(n)) return preset("Gemini", "low,medium,high")
			if (/^gemini-flash-lite-latest$/.test(n)) return preset("Gemini", "minimal,low,medium,high")
			if (n === "gemini-pro-latest") return preset("Gemini", "low,medium,high")
			if (/^gemini-robotics-er-\d+(?:-|$)/.test(n)) return preset("Gemini", "minimal,low,medium,high")
			if (/^deep-research(?:-|$)/.test(n)) return preset("Gemini", "off,minimal,low,medium,high")
			if (/^gemma-?4(?:-|$)/.test(n)) return preset("Gemma", "minimal=MINIMAL,high=HIGH")

			if ((m = /^grok-(\d+)(?:\.(\d+))?(.*)$/.exec(n)) !== null) {
				const major = Number(m[1])
				const minor = m[2] === undefined ? 0 : Number(m[2])
				const rest = m[3]
				const at = (a, b) => atLeast(major, minor, a, b)
				// Grok 4.1/4.2 Fast Reasoning and Mini expose only low/high.
				if ((at(4, 1) && !at(4, 3)) && /(?:fast|mini|reasoning)/.test(rest)) return preset("Grok", "low,high")
				if (at(4, 6)) return preset("Grok", "low,medium,high,xhigh")
				if (at(4, 5)) return preset("Grok", "low,medium,high,xhigh")
				if (at(4, 3)) return preset("Grok", "off=none,low,medium,high,xhigh")
				if (at(4, 1)) return preset("Grok", "low,medium,high")
				if (major === 3 && /mini/.test(rest)) return preset("Grok", "low,high")
				return null
			}

			if ((m = /^glm-(\d+)(?:\.(\d+))?/.exec(n)) !== null) {
				const major = Number(m[1])
				const minor = m[2] === undefined ? 0 : Number(m[2])
				const at = (a, b) => atLeast(major, minor, a, b)
				if (at(5, 3)) return preset("GLM", "low,high,max")
				if (at(5, 2)) return preset("GLM", "off=none,high,max")
				if (at(4, 5)) return preset("GLM", "off,minimal,low,medium,high")
				return null
			}

			// Kimi / Moonshot: K2.6 and older include Minimal; the K2.7 coding line
			// drops Off; K3 keeps only Low, High and Max. The coding-plan aliases
			// (k3*, kimi-for-coding*) carry the same shapes.
			if (/^kimi-k3(?:\.\d+)?(?:-|$)/.test(n) || /^k3(?:\.\d+)?(?:-|$)/.test(n)) return preset("Kimi", "low,high,max")
			if (/^kimi-k2\.7(?:-|$)/.test(n)) return preset("Kimi", "minimal,low,medium,high")
			if (/^kimi-k2(?:\.\d+)?(?:-|$)/.test(n)) return preset("Kimi", "off,minimal,low,medium,high")
			if (/^kimi-for-coding(?:-|$)/.test(n)) {
				return /highspeed/.test(n) ? preset("Kimi", "minimal,low,medium,high") : preset("Kimi", "low,high,max")
			}

			// Qwen / Alibaba Cloud Model Studio. The docs map several wire
			// spellings onto fewer real effort tiers, so the preset offers the
			// merged tiers only:
			//   qwen4-* : minimal/low -> low, medium/high -> high,
			//             xhigh/max -> xhigh, none -> Off
			//   qwen3.8-*, qwen3.6-flash : minimal/low -> low, medium -> medium,
			//             high/xhigh/max -> xhigh, none -> Off
			// The older Token Plan entries (qwen3.6-plus, qwen3.7-max/plus) use
			// the five-level shape from pi-ai's token-plan catalogs.
			// Other Qwen generations only document on/off or thinking_budget.
			if ((m = /^qwen-?(\d+)(?:\.(\d+))?(.*)$/.exec(n)) !== null) {
				const major = Number(m[1])
				const minor = m[2] === undefined ? 0 : Number(m[2])
				const rest = m[3]
				const at = (a, b) => atLeast(major, minor, a, b)
				if (at(4, 0)) return preset("Qwen", "off=none,low,high,xhigh")
				if (at(3, 8)) {
					// The 2.4T open model is documented as thinking-only.
					if (/^-2\.4t-a95b(?:-|$)/.test(rest)) return preset("Qwen", "low,medium,xhigh")
					return preset("Qwen", "off=none,low,medium,xhigh")
				}
				if (at(3, 7)) return /^-(?:max|plus)(?:-|$)/.test(rest) ? preset("Qwen", "off,minimal,low,medium,high") : null
				if (at(3, 6)) {
					if (/^-flash(?:-|$)/.test(rest)) return preset("Qwen", "off=none,low,medium,xhigh")
					if (/^-plus(?:-|$)/.test(rest)) return preset("Qwen", "off,minimal,low,medium,high")
				}
			}

			// MiniMax: M2.x and M3 include Off and Minimal; M3.1+ (M3.1-Flash,
			// M4 including Highspeed) starts at Low, adds XHigh/Max and turns on
			// adaptive thinking under Anthropic Messages. The MiniMax catalog's
			// DeepSeek-Flash entry uses Low / High / Max with the same flag.
			if (/^deepseek-flash(?:-|$)/.test(n)) return preset("MiniMax", "low,high,max", true)
			if ((m = /^minimax-m(\d+)(?:\.(\d+))?/.exec(n)) !== null) {
				const major = Number(m[1])
				const minor = m[2] === undefined ? 0 : Number(m[2])
				if (major < 2) return null
				if (atLeast(major, minor, 3, 1)) return preset("MiniMax", "low,medium,high,xhigh,max", true)
				return preset("MiniMax", "off,minimal,low,medium,high")
			}

			if ((m = /^(?:xiaomi-)?mimo-v(\d+)(?:\.(\d+))?/.exec(n)) !== null) {
				const major = Number(m[1])
				const minor = m[2] === undefined ? 0 : Number(m[2])
				// 1.9.0: MiMo 2.6 sends the literal "off" and only accepts High besides it.
				if (atLeast(major, minor, 2, 6)) return preset("MiMo", "off=off,high")
				return atLeast(major, minor, 2, 5) ? preset("MiMo", "off,minimal,low,medium,high") : null
			}

			return null
		}

		/** Levels the Gemini protocol accepts, in escalation order (mirrors DSH 0.4.0-rc.1). */
		const GEMINI_LEVELS = ["minimal", "low", "medium", "high", "xhigh"]

		/**
		 * A preset fitted to the provider's wire protocol, or null when it has
		 * nothing to offer that protocol. Only Anthropic Messages gets the
		 * adaptive-thinking flag. The Gemini protocol accepts only its five fixed
		 * levels, each sent under its own name: Off/Max go away, and a catalog
		 * mapping such as Gemma's `MINIMAL` is rewritten to the level name. Qwen
		 * presets are offered only on the OpenAI-compatible endpoints whose
		 * `reasoning_effort` tables the Bailian docs describe (Chat Completions
		 * and Responses); other protocols do not have a documented effort bridge.
		 * @returns `{ family, efforts, adaptive }`.
		 */
		function recommendFor(id, api) {
			const base = presetFor(id)
			if (base === null) return null
			if (base.family === "Qwen" && api !== "openai-completions" && api !== "openai-responses") return null
			if (api === "google-generative-ai") {
				const efforts = {}
				for (const level of GEMINI_LEVELS) if (Object.prototype.hasOwnProperty.call(base.efforts, level)) efforts[level] = level
				if (Object.keys(efforts).length === 0) return null
				return { family: base.family, efforts, adaptive: false }
			}
			return { family: base.family, efforts: base.efforts, adaptive: base.adaptive && api === "anthropic-messages" }
		}

		//#endregion

		//#region effort values

		const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key)
		const isEfforts = (value) => typeof value === "object" && value !== null && !Array.isArray(value)

		/** Same declared value: both absent, both `false`, or the same levels with the same wire values. */
		function effortsEqual(a, b) {
			if (!isEfforts(a) || !isEfforts(b)) return a === b
			for (const level of LEVELS) {
				if (hasOwn(a, level) !== hasOwn(b, level)) return false
				if (hasOwn(a, level) && a[level] !== b[level]) return false
			}
			return true
		}

		/** Copy an efforts dict, keyed weakest level first (keeps the YAML readable). */
		function orderEfforts(value) {
			const out = {}
			for (const level of LEVELS) if (hasOwn(value, level)) out[level] = value[level]
			return out
		}

		/** Display state of one model's declared value. */
		function classify(value, recommended) {
			if (value === undefined) return "unset"
			if (value === false) return "disabled"
			if (recommended !== null && effortsEqual(value, recommended.efforts)) return "preset"
			return "custom"
		}

		/** Whether a draft entry differs from what the model stores. */
		function isDirty(entry, model) {
			if (entry === undefined) return false
			if (!effortsEqual(entry.next, model.reasoningEfforts)) return true
			return entry.adaptive === true && model.compat?.forceAdaptiveThinking !== true
		}

		/** Whether a model's reasoning fields still equal the values captured when an entry was staged. */
		function unchangedSince(base, model) {
			return effortsEqual(base.efforts, model.reasoningEfforts)
				&& base.adaptive === (model.compat?.forceAdaptiveThinking === true)
		}

		/**
		 * Resolve staged entries against the models as they are now. An entry is
		 * dropped when its model is gone, already matches, or was edited natively
		 * after the entry was staged (the later native edit wins).
		 * @param pending - entries keyed by model id: `{ next, adaptive, base }`.
		 * @param models - current model entries of the provider section.
		 * @returns write-ready changes: `{ id, next, adaptive }`.
		 */
		function settlePending(pending, models) {
			const changes = []
			for (const model of models) {
				const entry = hasOwn(pending, model.id) ? pending[model.id] : undefined
				if (entry === undefined || !isDirty(entry, model)) continue
				if (entry.base !== undefined && !unchangedSince(entry.base, model)) continue
				changes.push({ id: model.id, next: entry.next, adaptive: entry.adaptive === true })
			}
			return changes
		}

		/** Model entries a provider section effectively declares. */
		function modelsOf(section) {
			return Array.isArray(section?.models)
				? section.models.filter((entry) => entry !== null && typeof entry === "object" && typeof entry.id === "string")
				: []
		}

		//#endregion

		//#region settings writes

		function getPath(value, path) {
			let current = value
			for (const key of path) {
				if (current === null || typeof current !== "object") return undefined
				current = current[key]
			}
			return current
		}

		const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)))

		/**
		 * Path ops applying `changes` (`{ id, next, adaptive }`) to one provider
		 * section. Each model is addressed by its index in the stored (user) list;
		 * when the user layer has no list holding every model, the whole effective
		 * list is written instead. Models no longer present are skipped.
		 */
		function computeOps(userSection, effectiveSection, settingsPath, changes) {
			const userModels = getPath(userSection, ["models"])
			const effectiveModels = getPath(effectiveSection, ["models"])
			const indexIn = (list, id) => (Array.isArray(list) ? list.findIndex((entry) => entry !== null && typeof entry === "object" && entry.id === id) : -1)
			const live = changes.filter((change) => indexIn(userModels, change.id) >= 0 || indexIn(effectiveModels, change.id) >= 0)
			const ops = []
			if (live.length === 0) return ops

			if (Array.isArray(userModels) && live.every((change) => indexIn(userModels, change.id) >= 0)) {
				for (const change of live) {
					const index = indexIn(userModels, change.id)
					const entry = userModels[index]
					const base = [...settingsPath, "models", String(index)]
					if (change.next === undefined) {
						if (entry.reasoningEfforts !== undefined) ops.push({ op: "unset", path: [...base, "reasoningEfforts"] })
					} else if (!effortsEqual(entry.reasoningEfforts, change.next)) {
						ops.push({ op: "set", path: [...base, "reasoningEfforts"], value: clone(change.next) })
					}
					if (change.adaptive === true && entry.compat?.forceAdaptiveThinking !== true) {
						ops.push({ op: "set", path: [...base, "compat", "forceAdaptiveThinking"], value: true })
					}
				}
				return ops
			}

			if (!Array.isArray(effectiveModels)) return ops
			const next = effectiveModels.map((entry) => {
				const change = live.find((candidate) => entry !== null && typeof entry === "object" && candidate.id === entry.id)
				const copy = clone(entry)
				if (change === undefined) return copy
				if (change.next === undefined) delete copy.reasoningEfforts
				else copy.reasoningEfforts = clone(change.next)
				if (change.adaptive === true) copy.compat = { ...(copy.compat ?? {}), forceAdaptiveThinking: true }
				return copy
			})
			ops.push({ op: "set", path: [...settingsPath, "models"], value: next })
			return ops
		}

		/**
		 * Resolve staged `pending` against a fresh read of the namespace and write
		 * the resulting changes, retrying a revision conflict twice (the editor
		 * may have written just before).
		 * @returns `{ ok: true, count }` or `{ ok: false, code, message }`.
		 */
		async function commitChanges(remote, mirror, settingsNs, settingsPath, pending) {
			for (let attempt = 0; attempt < 3; attempt += 1) {
				const described = await remote.settings.describe()
				if (!described.ok) return { ok: false, code: described.error.code, message: described.error.message }
				const view = described.value.namespaces.find((row) => row.ns === settingsNs)
				if (view === undefined) return { ok: false, code: "unavailable", message: `${settingsNs} is not served` }
				// Resolve against the fresh models: an editor Apply just before this
				// may have changed or removed models, and that later edit wins.
				const changes = settlePending(pending, modelsOf(getPath(view.value, settingsPath)))
				const ops = computeOps(getPath(view.user, settingsPath), getPath(view.value, settingsPath), settingsPath, changes)
				if (ops.length === 0) return { ok: true, count: 0 }
				const written = await remote.settings.mutate(settingsNs, ops, view.revision)
				if (written.ok) {
					try {
						mirror?.acceptView?.(written.value)
					} catch {
						/* the mirror re-reads on the document-updated event anyway */
					}
					return { ok: true, count: changes.length }
				}
				if (written.error.code !== "settings/conflict") return { ok: false, code: written.error.code, message: written.error.message }
			}
			return { ok: false, code: "settings/conflict", message: "conflict" }
		}

		/**
		 * Build fresh staged entries for every recognized model in `models`, so
		 * an add-provider save can apply recommendations without a separate
		 * preview pass. Already matching models stay out of the draft.
		 */
		function recommendedPending(models, api) {
			const pending = {}
			for (const model of models) {
				const recommended = recommendFor(model.id, api)
				if (recommended === null) continue
				const entry = {
					next: orderEfforts(recommended.efforts),
					adaptive: recommended.adaptive === true,
					base: {
						efforts: model.reasoningEfforts,
						adaptive: model.compat?.forceAdaptiveThinking === true,
					},
				}
				if (isDirty(entry, model)) pending[model.id] = entry
			}
			return pending
		}

		/**
		 * Apply recommended presets to every recognized model of a newly saved
		 * provider. A catalog provider's resolved models may only be present in
		 * the namespace's base layer, so use that layer when the effective
		 * profile has no explicit `models` array. Retries a revision conflict
		 * twice, matching {@link commitChanges}.
		 * @returns `{ ok: true, count }` or `{ ok: false, code, message }`.
		 */
		async function commitRecommended(remote, mirror, settingsNs, settingsPath) {
			for (let attempt = 0; attempt < 3; attempt += 1) {
				const described = await remote.settings.describe()
				if (!described.ok) return { ok: false, code: described.error.code, message: described.error.message }
				const view = described.value.namespaces.find((row) => row.ns === settingsNs)
				if (view === undefined) return { ok: false, code: "unavailable", message: `${settingsNs} is not served` }
				const userSection = getPath(view.user, settingsPath)
				const valueSection = getPath(view.value, settingsPath)
				const baseSection = getPath(view.base, settingsPath)
				let effectiveSection = valueSection
				let models = modelsOf(valueSection)
				if (!Array.isArray(valueSection?.models)) {
					const baseModels = modelsOf(baseSection)
					if (baseModels.length > 0) {
						models = baseModels
						effectiveSection = { ...(isEfforts(valueSection) ? valueSection : {}), models: baseModels }
					}
				}
				const api = typeof valueSection?.api === "string"
					? valueSection.api
					: typeof baseSection?.api === "string" ? baseSection.api : undefined
				const changes = settlePending(recommendedPending(models, api), models)
				const ops = computeOps(userSection, effectiveSection, settingsPath, changes)
				if (ops.length === 0) return { ok: true, count: 0 }
				const written = await remote.settings.mutate(settingsNs, ops, view.revision)
				if (written.ok) {
					try {
						mirror?.acceptView?.(written.value)
					} catch {
						/* the mirror re-reads on the document-updated event anyway */
					}
					return { ok: true, count: changes.length }
				}
				if (written.error.code !== "settings/conflict") return { ok: false, code: written.error.code, message: written.error.message }
			}
			return { ok: false, code: "settings/conflict", message: "conflict" }
		}

		//#endregion

		//#region DOM placement

		/** Whether an element carries a CSS-module class `name` (hashed as `_<hash>_name`). */
		function hasModuleClass(element, name) {
			if (element === null || element === undefined || element.classList === undefined) return false
			for (const value of element.classList) if (value === name || value.endsWith(`_${name}`)) return true
			return false
		}

		function findModuleClass(root, name) {
			for (const element of root.querySelectorAll(`[class*="${name}"]`)) if (hasModuleClass(element, name)) return element
			return null
		}

		/** The page's hashed class for `name` inside `root`, or "" when absent. */
		function moduleClassName(root, name) {
			const element = findModuleClass(root, name)
			if (element === null) return ""
			for (const value of element.classList) if (value === name || value.endsWith(`_${name}`)) return value
			return ""
		}

		/** The provider card around the slot occurrence: its row `li`, else the direct parent (the slot outlet). */
		function scopeOf(anchor) {
			let element = anchor.parentElement
			for (let depth = 0; depth < 3 && element !== null; depth += 1) {
				if (element.tagName === "LI") return element
				element = element.parentElement
			}
			return anchor.parentElement
		}

		/** Keep the host inside the editor, just above its footer (after every field). */
		function placeHost(editor, host) {
			let footer = null
			for (const child of editor.children) {
				if (child === host) continue
				if (hasModuleClass(child, "editorFooter")) {
					footer = child
					break
				}
			}
			if (footer !== null) {
				if (host.parentElement !== editor || host.nextElementSibling !== footer) editor.insertBefore(host, footer)
			} else if (host.parentElement !== editor) {
				editor.appendChild(host)
			}
		}

		const CUSTOM_ROUTE_SELECTOR = 'input[placeholder="acme-gateway"]'

		/** First visible add-provider panel with the generated id suffix. */
		function activeAddPanel(doc, suffix) {
			for (const panel of doc.querySelectorAll(`[id$="${suffix}"]`)) {
				if (panel.hidden !== true) return panel
			}
			return null
		}

		/**
		 * Catalog add drafts render the pi-ai provider-card slot, whose hidden
		 * marker carries the settings address the save will write. Other
		 * catalogs have no marker and are left to the native page.
		 */
		function catalogAddTarget(panel) {
			const marker = panel.querySelector("[data-dre-add]")
			if (marker === null) return null
			let parsed
			try {
				parsed = JSON.parse(marker.dataset.dreAdd)
			} catch {
				return null
			}
			if (typeof parsed?.settingsNs !== "string" || parsed.settingsNs.length === 0
				|| !Array.isArray(parsed.settingsPath) || !parsed.settingsPath.every((part) => typeof part === "string")) return null
			const editor = findModuleClass(panel, "editor")
			if (editor === null) return null
			return {
				kind: "catalog",
				editor,
				settingsNs: parsed.settingsNs,
				settingsPath: parsed.settingsPath,
				key: `catalog:${parsed.settingsNs}:${parsed.settingsPath.join("/")}`,
			}
		}

		/** Custom add drafts always write this provider under `llm-pi-ai`. */
		function customAddTarget(panel) {
			const editor = findModuleClass(panel, "editor")
			if (editor === null) return null
			const route = editor.querySelector(CUSTOM_ROUTE_SELECTOR)
			const routeId = route !== null && typeof route.value === "string" ? route.value : ""
			return {
				kind: "custom",
				editor,
				settingsNs: SETTINGS_NS,
				settingsPath: ["providers", routeId],
				key: "custom",
			}
		}

		/** The active add-provider draft, catalog taking precedence when visible. */
		function addContextOf(doc) {
			const catalog = activeAddPanel(doc, "-catalog-panel")
			if (catalog !== null) return catalogAddTarget(catalog)
			const custom = activeAddPanel(doc, "-custom-panel")
			return custom === null ? null : customAddTarget(custom)
		}

		/** Re-read the custom route id at click time; the user may have typed since sync. */
		function addTargetAtClick(context) {
			if (context.kind !== "custom") return context
			const route = context.editor.querySelector(CUSTOM_ROUTE_SELECTOR)
			const routeId = route !== null && typeof route.value === "string" ? route.value : ""
			return { ...context, settingsPath: ["providers", routeId] }
		}

		function classesFrom(editor) {
			return { label: moduleClassName(editor, "fieldLabel") }
		}

		const NO_CLASSES = Object.freeze({ label: "" })
		const cx = (...names) => names.filter(Boolean).join(" ")

		//#endregion

		//#region components

		const levelName = (level) => level.charAt(0).toUpperCase() + level.slice(1)

		/**
		 * One recognized model's state in the preset panel: the recommendation,
		 * the staged entry that still differs from the model, whether the model
		 * already matches, and the row's display tag.
		 */
		function rowStateOf(model, pending, api) {
			const recommended = recommendFor(model.id, api)
			if (recommended === null) return null
			const adaptive = recommended.adaptive === true
			const entry = hasOwn(pending, model.id) ? pending[model.id] : undefined
			const staged = entry !== undefined && isDirty(entry, model) ? entry : undefined
			const matches = !isDirty({ next: recommended.efforts, adaptive }, model)
			const tag = staged !== undefined
				? "pending"
				: matches
					? "matches"
					: model.reasoningEfforts === undefined
						? "unset"
						: model.reasoningEfforts === false ? "disabled" : "custom"
			return { model, recommended, adaptive, staged, matches, tag }
		}

		const TAG_CLASS = { pending: "dre-tag--pending", matches: "dre-tag--ok" }

		/**
		 * The preset panel body: one row per recognized model with the recommended
		 * levels and a stage button, plus a stage-all action. Stateless; the owner
		 * holds the staged entries.
		 */
		function ReasoningPanel(props) {
			const { t, models, api, pending, readOnly } = props
			const classes = props.classes ?? NO_CLASSES
			const rows = []
			for (const model of models) {
				const row = rowStateOf(model, pending, api)
				if (row !== null) rows.push(row)
			}
			if (rows.length === 0) return null

			const label = jsx("span", { className: cx("dre-label", classes.label), children: t("title") }, "label")
			const hint = (text, key) => jsx("p", { className: "dre-hint", children: text }, key)
			const stagedCount = rows.filter((row) => row.staged !== undefined).length
			const todo = rows.filter((row) => row.staged === undefined && !row.matches)
			const stage = (row) => {
				props.onChange(row.model, orderEfforts(row.recommended.efforts), { adaptive: row.adaptive })
			}
			const chipTitle = (wire) => (typeof wire === "string" ? t("chip.wire", { wire }) : t("chip.silent"))

			const renderRow = (row) => {
				const { model, recommended } = row
				const name = typeof model.name === "string" && model.name.length > 0 ? model.name : model.id
				const levels = LEVELS.filter((level) => hasOwn(recommended.efforts, level))
				return jsxs(
					"li",
					{
						className: "dre-row",
						children: [
							jsxs("div", {
								className: "dre-top",
								children: [
									jsxs("span", {
										className: "dre-model",
										children: [
											jsx("span", { className: "dre-name", title: model.id, children: name }),
											name !== model.id ? jsx("span", { className: "dre-id", children: model.id }) : null,
											jsx("span", { className: cx("dre-tag", TAG_CLASS[row.tag]), children: t(`tag.${row.tag}`) }),
										],
									}),
									row.tag === "pending" || row.tag === "matches"
										? null
										: jsx("button", {
												type: "button",
												className: "dre-link",
												disabled: readOnly,
												"aria-label": t("button.aria", { model: name }),
												onClick: () => stage(row),
												children: t("button.apply"),
											}, "apply"),
								],
							}),
							jsx("div", {
								className: "dre-chips",
								role: "group",
								"aria-label": t("chip.group", { model: name }),
								children: levels.map((level) =>
									jsx("span", {
										className: "dre-chip dre-chip--on",
										title: chipTitle(recommended.efforts[level]),
										children: levelName(level),
									}, level)),
							}),
						],
					},
					model.id,
				)
			}

			const children = [
				jsxs(
					"div",
					{
						className: "dre-head",
						children: [
							label,
							jsxs("span", {
								className: "dre-actions",
								children: [
									stagedCount > 0
										? jsx("button", { type: "button", className: "dre-link", disabled: readOnly, onClick: props.onReset, children: t("undo") }, "undo")
										: null,
									jsx(
										"button",
										{
											type: "button",
											className: "dre-link",
											disabled: readOnly || todo.length === 0,
											onClick: () => {
												for (const row of todo) stage(row)
											},
											children: t("applyPresets", { count: String(todo.length) }),
										},
										"presets",
									),
								],
							}),
						],
					},
					"head",
				),
				hint(readOnly ? t("hint.readOnly") : t("intro"), "intro"),
				jsx("ul", { className: "dre-rows", children: rows.map(renderRow) }, "rows"),
			]
			if (rows.some((row) => row.recommended.adaptive)) children.push(hint(t("hint.adaptive"), "adaptive"))
			if (stagedCount > 0) children.push(jsx("p", { className: "dre-hint dre-hint--pending", children: t("hint.pending", { count: String(stagedCount) }) }, "pending"))
			return jsx("div", { className: "dre-panel", children })
		}

		function statusMessageOf(status, t) {
			if (status === null || status === undefined) return null
			if (status.kind === "saved") return t("status.saved", { count: String(status.count) })
			if (status.kind === "add-none") return t("status.addNone")
			if (status.code === "settings/conflict") return t("status.conflict")
			return t("status.failed", { message: status.message })
		}

		/**
		 * Marker for an unconfigured catalog provider in the add-provider draft.
		 * The footer-level add handler reads its settings address before saving.
		 */
		function AddProviderMarker(props) {
			const provider = props.provider
			const settingsNs = typeof provider?.settingsNs === "string" ? provider.settingsNs : ""
			const settingsPath = Array.isArray(provider?.settingsPath) ? provider.settingsPath : []
			return jsx("span", {
				hidden: true,
				className: "dre-anchor",
				"data-dre-add": JSON.stringify({ settingsNs, settingsPath }),
			}, "add-marker")
		}

		/**
		 * Keyed provider-card slot occurrence. Configured cards get the editing
		 * panel; add-provider drafts leave only a marker for the footer handler.
		 */
		function ProviderCardSlot(props) {
			return props?.configured === false
				? jsx(AddProviderMarker, props)
				: jsx(ProviderCardReasoning, props)
		}

		/**
		 * One provider card's occurrence of the keyed provider-card slot. Renders a
		 * hidden anchor (and the last save status) in the slot position, and the
		 * panel through a portal while this card's provider editor is open.
		 *
		 * The slot is keyed by the serving adapter (`llm-pi-ai`), so a route's
		 * profile may live in the adapter's own namespace (settingsPath names the
		 * provider) or, for a pi-ai provider row, in a namespace of its own with
		 * the profile at the root (settingsPath is empty). Both are handled.
		 */
		function ProviderCardReasoning(props) {
			const { provider, t, settingsSource, commitReasoning } = props
			const settingsNs = typeof provider?.settingsNs === "string" && provider.settingsNs.length > 0 ? provider.settingsNs : null
			const settingsPath = Array.isArray(provider?.settingsPath) ? provider.settingsPath : null
			// The slot is keyed by the serving adapter, so every occurrence here is a
			// pi-ai route; only its settings address has to be well formed.
			const enabled = settingsNs !== null && settingsPath !== null

			const snapshot = react.useSyncExternalStore(settingsSource.subscribe, settingsSource.getSnapshot)
			const anchorRef = react.useRef(null)
			const hostRef = react.useRef(null)
			const armedRef = react.useRef(0)
			const mountedRef = react.useRef(true)
			const [host, setHost] = react.useState(null)
			const [classes, setClasses] = react.useState(NO_CLASSES)
			const [pending, setPending] = react.useState(EMPTY)
			const [status, setStatus] = react.useState(null)

			const view = snapshot?.view?.namespaces?.find((row) => row.ns === settingsNs)
			const section = enabled && view !== undefined ? getPath(view.value, settingsPath) : undefined
			const models = modelsOf(section)
			const api = typeof section?.api === "string" ? section.api : undefined

			// The latest render's facts, read by the editor-closed handler.
			const latest = react.useRef(null)
			latest.current = { pending, models, settingsNs, settingsPath, commitReasoning }

			react.useEffect(() => {
				mountedRef.current = true
				return () => {
					mountedRef.current = false
				}
			}, [])

			react.useEffect(() => {
				if (status?.kind !== "saved") return undefined
				const timer = setTimeout(() => {
					if (mountedRef.current) setStatus(null)
				}, 8000)
				return () => clearTimeout(timer)
			}, [status])

			react.useEffect(() => {
				const anchor = anchorRef.current
				if (!enabled || anchor === null || typeof MutationObserver === "undefined") return undefined
				const scope = scopeOf(anchor)
				if (scope === null) return undefined

				/** The editor closed: commit staged presets if its 「应用」 closed it, else drop the draft. */
				const finish = () => {
					const armedAt = armedRef.current
					armedRef.current = 0
					const facts = latest.current
					const staged = facts.pending
					const hasStaged = Object.keys(staged).length > 0
					if (mountedRef.current) setPending(EMPTY)
					latest.current = { ...facts, pending: EMPTY }
					if (!hasStaged || armedAt === 0 || Date.now() - armedAt > ARM_WINDOW_MS) return
					facts.commitReasoning(facts.settingsNs, facts.settingsPath, staged).then(
						(result) => {
							if (!mountedRef.current) return
							if (result.ok) setStatus(result.count > 0 ? { kind: "saved", count: result.count } : null)
							else setStatus({ kind: "error", code: result.code, message: result.message })
						},
						(error) => {
							if (mountedRef.current) setStatus({ kind: "error", message: String(error?.message ?? error) })
						},
					)
				}

				const release = () => {
					const current = hostRef.current
					if (current === null) return
					hostRef.current = null
					current.remove()
					setHost(null)
					finish()
				}

				const sync = () => {
					const editor = findModuleClass(scope, "editor")
					if (editor === null) {
						release()
						return
					}
					// When the editor remounts, placeHost moves the host along and the draft survives.
					let current = hostRef.current
					if (current === null) {
						current = document.createElement("div")
						current.className = "dre-host"
						current.dataset.plugin = PLUGIN
						hostRef.current = current
						setClasses(classesFrom(editor))
						setStatus(null)
						setHost(current)
					}
					placeHost(editor, current)
				}

				const onClick = (event) => {
					const target = event.target
					const button = target !== null && typeof target.closest === "function" ? target.closest("button") : null
					if (button === null || !hasModuleClass(button.parentElement, "editorActions")) return
					armedRef.current = hasModuleClass(button, "primaryButton") ? Date.now() : 0
				}

				const observer = new MutationObserver(sync)
				observer.observe(scope, { childList: true, subtree: true })
				scope.addEventListener("click", onClick, true)
				sync()
				return () => {
					observer.disconnect()
					scope.removeEventListener("click", onClick, true)
					const current = hostRef.current
					if (current !== null) {
						hostRef.current = null
						current.remove()
						finish()
					}
				}
			}, [enabled])

			if (!enabled) return null

			const onChange = (model, next, options) => {
				setPending((previous) => {
					const copy = { ...previous }
					const base = {
						efforts: model.reasoningEfforts,
						adaptive: model.compat?.forceAdaptiveThinking === true,
					}
					const entry = { next, adaptive: options.adaptive === true, base }
					if (!isDirty(entry, model)) delete copy[model.id]
					else copy[model.id] = entry
					return copy
				})
			}

			const statusText = statusMessageOf(status, t)

			const panel =
				host === null
					? null
					: react_dom.createPortal(
							jsx(ReasoningPanel, {
								t,
								models,
								api,
								pending,
								readOnly: snapshot?.view?.writable === false,
								classes,
								onChange,
								onReset: () => setPending(EMPTY),
							}),
							host,
						)

			return jsxs(react_jsx_runtime.Fragment, {
				children: [
					jsx("span", { ref: anchorRef, hidden: true, className: "dre-anchor" }, "anchor"),
					host === null && statusText !== null
						? jsx(
								"p",
								{ className: cx("dre-status", status.kind === "error" && "dre-status--error"), role: status.kind === "error" ? "alert" : "status", children: statusText },
								"status",
							)
						: null,
					panel,
				],
			})
		}

		/**
		 * Add-provider opt-in: the saved provider exists only after the native
		 * card closes, so this is a single choice instead of per-model staging.
		 */
		function AddProviderReasoningPanel(props) {
			const { t, checked, disabled, onToggle } = props
			return jsx("div", {
				className: "dre-panel dre-add-panel",
				children: jsx("label", {
					className: "dre-add-option",
					children: [
						jsx("input", {
							type: "checkbox",
							checked: checked === true,
							disabled: disabled === true,
							onChange: (event) => onToggle?.(event.target.checked),
						}, "add-checkbox"),
						jsxs("span", {
							className: "dre-add-copy",
							children: [
								jsx("span", { className: "dre-add-title", children: t("add.title") }, "add-title"),
								jsx("span", {
									className: "dre-hint",
									children: t(disabled === true ? "hint.readOnly" : "add.hint"),
								}, "add-hint"),
							],
						}, "add-copy"),
					],
				}, "add-label"),
			})
		}

		/**
		 * Footer-level handler for both add-provider drafts. It mounts the opt-in
		 * panel into whichever add editor is active, remembers the clicked primary
		 * action, and after that editor closes and disconnects commits the saved
		 * provider's recommendations. Cancel, failed saves, tab switches, and
		 * editor unmounts discard the pending choice without writing.
		 */
		function AddProviderReasoning(props) {
			const { t, settingsSource, commitRecommended } = props
			const snapshot = react.useSyncExternalStore(settingsSource.subscribe, settingsSource.getSnapshot)
			const readOnly = snapshot?.view?.writable === false
			const [host, setHost] = react.useState(null)
			const [checked, setChecked] = react.useState(false)
			const [status, setStatus] = react.useState(null)
			const hostRef = react.useRef(null)
			const editorRef = react.useRef(null)
			const contextKeyRef = react.useRef(null)
			const armedRef = react.useRef(null)
			const mountedRef = react.useRef(true)
			const checkedRef = react.useRef(false)
			const showChecked = (value) => {
				checkedRef.current = value
				setChecked(value)
			}

			react.useEffect(() => {
				if (status?.kind !== "saved" && status?.kind !== "add-none") return undefined
				const timer = setTimeout(() => {
					if (mountedRef.current) setStatus(null)
				}, 8000)
				return () => clearTimeout(timer)
			}, [status])

			react.useEffect(() => {
				mountedRef.current = true
				if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
					return () => { mountedRef.current = false }
				}

				const finish = (allowCommit) => {
					const pending = armedRef.current
					armedRef.current = null
					const oldEditor = editorRef.current
					editorRef.current = null
					contextKeyRef.current = null
					const current = hostRef.current
					if (current !== null) {
						hostRef.current = null
						current.remove()
						if (mountedRef.current) setHost(null)
					}
					checkedRef.current = false
					if (mountedRef.current) setChecked(false)
					if (!allowCommit || pending === null) return
					if (oldEditor === null || oldEditor.isConnected !== false) return
					if (Date.now() - pending.at > ARM_WINDOW_MS) return
					Promise.resolve(commitRecommended(pending.settingsNs, pending.settingsPath)).then(
						(result) => {
							if (!mountedRef.current) return
							if (result.ok) setStatus({ kind: result.count > 0 ? "saved" : "add-none", count: result.count })
							else setStatus({ kind: "error", code: result.code, message: result.message })
						},
						(error) => {
							if (mountedRef.current) setStatus({ kind: "error", message: String(error?.message ?? error) })
						},
					)
				}

				const sync = () => {
					const context = addContextOf(document)
					if (context === null) {
						if (editorRef.current !== null || hostRef.current !== null) finish(true)
						return
					}
					if (editorRef.current !== context.editor) {
						// A different draft replaced the old one: discard its pending click.
						finish(false)
						const nextHost = document.createElement("div")
						nextHost.className = "dre-host"
						nextHost.dataset.plugin = PLUGIN
						hostRef.current = nextHost
						editorRef.current = context.editor
						contextKeyRef.current = context.key
						setStatus(null)
						setHost(nextHost)
					} else if (contextKeyRef.current !== context.key) {
						contextKeyRef.current = context.key
						armedRef.current = null
						showChecked(false)
						setStatus(null)
					}
					placeHost(context.editor, hostRef.current)
				}

				const onClick = (event) => {
					const target = event.target
					const button = target !== null && typeof target.closest === "function" ? target.closest("button") : null
					if (button === null || !hasModuleClass(button.parentElement, "editorActions")) return
					const context = addContextOf(document)
					if (context === null || !context.editor.contains(button)) return
					if (!hasModuleClass(button, "primaryButton") || !checkedRef.current) {
						armedRef.current = null
						return
					}
					const clicked = addTargetAtClick(context)
					armedRef.current = {
						at: Date.now(),
						settingsNs: clicked.settingsNs,
						settingsPath: clicked.settingsPath,
					}
				}

				const observer = new MutationObserver(sync)
				observer.observe(document.body, {
					childList: true,
					subtree: true,
					attributes: true,
					attributeFilter: ["hidden", "data-dre-add"],
				})
				document.addEventListener("click", onClick, true)
				sync()
				return () => {
					mountedRef.current = false
					observer.disconnect()
					document.removeEventListener("click", onClick, true)
					const current = hostRef.current
					if (current !== null) {
						hostRef.current = null
						current.remove()
					}
				}
			}, [commitRecommended])

			const statusText = statusMessageOf(status, t)
			const panel = host === null
				? null
				: react_dom.createPortal(
					jsx(AddProviderReasoningPanel, {
						t,
						checked,
						disabled: readOnly,
						onToggle: showChecked,
					}),
					host,
				)

			return jsxs(react_jsx_runtime.Fragment, {
				children: [
					jsx("span", { hidden: true, className: "dre-anchor", "data-dre-add-root": "true" }, "add-root"),
					statusText === null
						? null
						: jsx(
							"p",
							{
								className: cx("dre-status", "dre-add-status", status.kind === "error" && "dre-status--error"),
								role: status.kind === "error" ? "alert" : "status",
								children: statusText,
							},
							"add-status",
						),
					panel,
				],
			})
		}

		//#endregion

		//#region styles

		const CSS = `
.dre-host{display:flex;flex-direction:column}
.dre-anchor{display:none}
.dre-panel{display:flex;flex-direction:column;gap:6px}
.dre-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dre-label{color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;line-height:18px}
.dre-actions{display:inline-flex;align-items:center;gap:12px}
.dre-link{background:none;border:none;padding:0;font:inherit;font-size:12px;line-height:18px;color:var(--dsw-alias-brand-primary,#4d6bfe);cursor:pointer}
.dre-link:disabled{opacity:.45;cursor:default}
.dre-hint{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.dre-hint--pending{color:var(--dsw-alias-state-warn-label,#b26b00)}
.dre-rows{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;max-height:420px;overflow:auto;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md,8px)}
.dre-row{display:flex;flex-direction:column;gap:6px;padding:8px 10px}
.dre-row+.dre-row{border-top:.5px solid var(--dsw-alias-border-l3)}
.dre-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dre-model{display:flex;align-items:baseline;gap:6px;min-width:0;flex-wrap:wrap}
.dre-name{color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dre-id{color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dre-tag{flex:none;border:.5px solid currentColor;border-radius:4px;padding:0 5px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.dre-tag--pending{color:var(--dsw-alias-state-warn-label,#b26b00)}
.dre-tag--ok{color:var(--dsw-alias-state-success-primary)}
.dre-chips{display:flex;flex-wrap:wrap;gap:4px}
.dre-chip{font:inherit;font-size:11px;line-height:16px;padding:1px 8px;border-radius:999px;border:.5px solid var(--dsw-alias-border-l3);background:transparent;color:var(--dsw-alias-label-tertiary)}
.dre-chip--on{background:var(--dsw-alias-fill-l2,rgba(127,127,127,.14));border-color:var(--dsw-alias-border-l4);color:var(--dsw-alias-label-primary)}
.dre-status{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-success-primary)}
.dre-status--error{color:var(--dsw-alias-state-error-primary,#d33)}
.dre-add-panel{padding:0}
.dre-add-option{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md,8px);cursor:pointer}
.dre-add-option:has(input:disabled){cursor:default;opacity:.6}
.dre-add-option input{flex:none;margin:3px 0 0;accent-color:var(--dsw-alias-brand-primary,#4d6bfe)}
.dre-add-copy{display:flex;flex-direction:column;gap:2px;min-width:0}
.dre-add-title{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:500;line-height:18px}
.dre-add-status{margin-top:4px}
`

		const STYLE_TAG_ID = "dsh-desktop-ui-reasoning-effort/styles.css"

		function installStyles() {
			if (typeof document === "undefined") return
			const existing = document.querySelector(`style[data-plugin-css="${STYLE_TAG_ID}"]`)
			if (existing !== null) {
				existing.textContent = CSS
				return
			}
			const tag = document.createElement("style")
			tag.dataset.plugin = PLUGIN
			tag.dataset.pluginCss = STYLE_TAG_ID
			tag.textContent = CSS
			document.head.appendChild(tag)
		}

		//#endregion

		/** Client services this plugin needs. */
		const inject = ["slots", "locale", "remote", "remote:settings", "configForms"]

		function apply(ctx) {
			installStyles()
			ctx.effect(() => ctx.locale.register(NS, { zh, en }), `${PLUGIN}: dictionaries`)

			const mirror = ctx.configForms.describe()
			mirror.ensure()
			// Stable identities: useSyncExternalStore resubscribes when `subscribe` changes.
			const settingsSource = {
				subscribe: (listener) => mirror.subscribe(listener),
				getSnapshot: () => mirror.getSnapshot(),
			}
			const commitReasoning = (settingsNs, settingsPath, pending) => commitChanges(ctx.remote, mirror, settingsNs, settingsPath, pending)
			const commitRecommendedPresets = (settingsNs, settingsPath) => commitRecommended(ctx.remote, mirror, settingsNs, settingsPath)
			const injected = () => ({ settingsSource, commitReasoning, commitRecommended: commitRecommendedPresets })

			ctx.slots.inject("settings.models.provider-card", function* () {
				yield ctx.slots.register(
					{ name: "settings.models.provider-card", key: SETTINGS_NS, locale: NS, inject: injected },
					ProviderCardSlot,
				)
			})
			ctx.slots.inject("settings.models.footer", function* () {
				yield ctx.slots.register(
					{ name: "settings.models.footer", id: `${PLUGIN}:add`, locale: NS, inject: injected },
					AddProviderReasoning,
				)
			})
		}

		exports.name = PLUGIN
		exports.apply = apply
		exports.inject = inject
		/** Pure helpers, exposed for the bundle's tests. */
		exports.__test = {
			LEVELS,
			normalizeModelId,
			presetFor,
			recommendFor,
			effortsEqual,
			classify,
			isDirty,
			settlePending,
			computeOps,
			commitChanges,
			recommendedPending,
			commitRecommended,
			ReasoningPanel,
			AddProviderReasoningPanel,
			AddProviderMarker,
			ProviderCardSlot,
			AddProviderReasoning,
			addContextOf,
			catalogAddTarget,
			customAddTarget,
			addTargetAtClick,
			ProviderCardReasoning,
			placeHost,
			scopeOf,
		}
		return module.exports
	},
})
