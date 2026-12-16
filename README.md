# <img src="icon.svg" width="32" height="32" alt="" align="top"> dsh-desktop-ui-reasoning-effort

从 DSH **0.3.0** 起，「设置 → 模型」已经原生支持逐模型配置推理等级：展开某个模型行的 **模型选项 → 推理等级**，就能增删档位、填写 API 参数值。DSH 内置模型的思考强度也已经自动可用，不再需要补一个编辑器。

这个插件做的是原生编辑器没有的事：**按模型名给出推荐预设，一键套用**。它认识 GPT、Claude、Gemini（含 Gemma 4、Deep Research）、Grok、GLM、Kimi、MiniMax、MiMo、Qwen（阿里云百炼）等常见模型，按 pi-ai 1.9.0 的内置模型目录（Qwen 按阿里云百炼的 `reasoning_effort` 文档）补上推荐档位（含 API 参数值，以及 Anthropic 协议下的自适应思考），并按接口协议过滤出该协议能接受的档位。

> **兼容范围**：插件 **0.2.0** 起要求 DSH **^0.3.0-rc.3**（0.3.0 正式版和 0.3.x 都可以）。0.2.x 上的旧版面板已移除；需要旧行为请留在插件 0.1.x。**0.2.1** 补齐了新版 Gemini、GPT、Claude 以及 MiniMax、Kimi 的预设（Grok、GLM 也按 1.9.0 目录核对过）；**0.2.2** 补上 Qwen（阿里云百炼）的思考强度预设。

## 目录

- [它做什么](#what-it-does)
- [安装](#install)
- [怎么用](#use-it)
- [推荐预设](#presets)
- [常见问题](#troubleshooting)
- [卸载](#uninstall)
- [维护者备注](#for-maintainers)
- [许可证](#license)

-----

<a id="what-it-does"></a>
## 它做什么

点开一个 pi-ai 服务商（自定义 API，或内置目录里的第三方服务商）的 **编辑** 卡片，在编辑器底部 **应用 / 取消** 按钮的上方会多出一块 **思考强度预设** 面板：

- 只列出认得出的模型，每个模型显示它的推荐档位（Off / Low / High…）；
- 每个模型可以单独 **套用**，也可以点右上角的 **套用推荐预设（N）** 批量套用；
- 已经符合推荐的模型标 **已符合**，套用但还没保存的标 **已暂存**，不匹配的标 **未设置** 或 **当前自定义**；
- 套用只是暂存。点卡片底部的 **应用** 保存（原生编辑器自己的改动保存成功后，插件再写入推荐档位）；点 **取消** 则全部放弃。

插件不改模型列表，也不替代原生的逐档自定义。想微调某个模型的档位，用原生编辑器；插件只负责把推荐值快速填好。

<a id="install"></a>
## 安装

用 DSH 自带的命令行安装，`dsh.cmd` 在 DSH 安装目录的 `resources\runtime\cli\bin\` 下。

**从 npm 安装**：

```bat
dsh.cmd plugin --profile desktop add dsh-desktop-ui-reasoning-effort
```

**从 GitHub 安装**：拿到 main 分支上的最新代码。

```bat
dsh.cmd plugin --profile desktop add github:YIYuNCU/DSH-Reasoning-Effort
```

**从本机目录安装**：适合自己检出了一份代码，或者没法联网的情况。

```bat
git clone https://github.com/YIYuNCU/DSH-Reasoning-Effort.git
dsh.cmd plugin --profile desktop add link:<克隆下来的目录>
```

装完 **重启一次 DSH**。也可以把本机目录或 npm 包当作本地 bundle，通过 DSH 的插件管理安装；它会把包同时登记进 profile 的 bundle 列表。

升级同理：npm / GitHub 安装的重跑一次 `add`，本机目录安装的 `git pull` 后重启。DSH 0.2.x 会以 `incompatible-version` 拒绝本插件 0.2.x，这是预期行为。

<a id="use-it"></a>
## 怎么用

1. 打开 **设置 → 模型**，在要配置的服务商那一行点 **编辑**。
2. 在卡片底部、**应用** 按钮上方找到 **思考强度预设**。面板只列已经保存且认得出的模型。
3. 点某个模型的 **套用**，或点 **套用推荐预设** 一次套用全部。行会标上 **已暂存**。
4. 点卡片底部的 **应用**。卡片收起后，那一行下面会提示「已保存 N 个模型的思考强度」。
5. 回到对话，在模型选择器里选中这个模型，就能看到思考强度选项。如果没有立刻出现，刷新一下页面。

想逐个档位自定义（比如中转站不认 XHigh / Max / Minimal），用 DSH 原生的 **模型选项 → 推理等级** 编辑；想撤掉推荐值，也在原生编辑器里清空或改成自己的档位。

> 面板读的是已保存的配置，不读编辑器里还没应用的草稿。所以刚加的模型要先点一次 **应用** 保存，重新打开编辑卡片后才会出现在预设列表里。

<a id="presets"></a>
## 推荐预设

预设大体跟 DSH 0.3.0 内置的 pi-ai 1.9.0 第一方模型目录保持一致（OpenAI、Anthropic、Google、MiniMax、Moonshot、xAI、Z.AI、Xiaomi，以及对应的 CN / Vertex / coding 入口）；Qwen 按阿里云百炼文档补充，并参考 pi-ai 的 Qwen Token Plan 目录。模型名带 `-thinking`、`-openai-compact`、日期后缀，或者带 `openai/`、`anthropic/`、`google/`、`MiniMax/`、`moonshotai/`、`qwen/`、`alibaba/` 这类前缀时，也能认出来。比目录更新的版本，按同系列最新一档处理。

`gpt-6.3-astra` 尚未收录在本地 pi-ai 1.9.0 目录中，但 OpenAI 已于 2026-12-11 发布它（[模型页](https://developers.openai.com/api/docs/models/gpt-6.3-astra)、[发布说明](https://openai.com/index/introducing-gpt-6-3-astra/)）；[Vercel 的模型说明](https://vercel.com/i/build-with-gpt-6-3-astra)与 [LLMTR 网关文档](https://llmtr.com/docs/en/gateway/openai-gpt-6-3/)都确认它只有 `low / medium / high / xhigh / max` 五档，不接受 `none` / `minimal`。插件按 6.2 astra 形状推断出的 **Low–Max** 与官方一致。其余不在本地目录中的新版本仍按同系列最新形状推断，实际是否支持以服务商为准。

Qwen 的档位来自阿里云百炼的 [OpenAI 兼容 Chat Completions 文档](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions)和 [OpenAI Responses 文档](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-responses)中的 `reasoning_effort` / `reasoning.effort` 表。百炼会把多个发送值归并成较少的实际档位，插件直接推荐归并后的档位：Qwen4 的 `minimal / low → Low`、`medium / high → High`、`xhigh / max → XHigh`；Qwen3.8 系列与 `qwen3.6-flash` 为 `minimal / low → Low`、`medium → Medium`、`high / xhigh / max → XHigh`。`none` 作为 Off 发送。`qwen3.8-2.4t-a95b` 在百炼[深度思考文档](https://help.aliyun.com/zh/model-studio/deep-thinking)里是仅思考模式，所以不含 Off。`qwen3.7-max`、`qwen3.7-plus`、`qwen3.6-plus` 的档位沿用 pi-ai 1.9.0 Token Plan 目录（百炼文档没有列出它们的 effort 映射）。

| 系列 | 档位 |
|---|---|
| GPT | gpt-5：Minimal–High<br>gpt-5.1：Off–High<br>gpt-5.2 ～ 5.5：Off–XHigh<br>gpt-5.6（luna / sol / terra）：Off–Max；gpt-5.6-cyber：Low–Max<br>gpt-6：luna / sol 为 Off–Max；astra、astra-healthcare、cyber 为 Low–Max<br>gpt-6.1：terra 为 Off–Max；sol、sol-healthcare 为 Low–Max<br>gpt-6.2：astra、astra-healthcare、sol、sol-healthcare 均为 Low–Max<br>chat-latest：Off–High（含 Minimal）<br>gpt-daybreak-blue-latest / gpt-daybreak-red-latest：Off–Max<br>`-pro` 系列：Medium–XHigh<br>o1 / o3 / o4、gpt-oss：Low–High |
| Claude | 4.5：Off–High<br>4.6：Off–High，外加 Max<br>4.7、4.8、Sonnet 5、Opus 5.0：Off–Max<br>Haiku 5.5：Off–Max<br>Fable 5 / 5.1 / 5.2、Opus 5.5 及以上、Sonnet 5.5 及以上：Low–Max |
| Gemini / Google | gemini-2.5：Off–High（含 Minimal）<br>gemini-3：3-flash-preview、3.1-flash-lite、3.5-flash / flash-lite、3.6-flash 为 Minimal–High；3.1-pro*（含 customtools）、3.7-flash、3.8-flash 为 Low–High<br>gemini-4：carbon、argon 为 Low–High；hydrogen、neon 为 Low–XHigh<br>gemini-flash-latest、gemini-flash-lite-latest、gemini-robotics-er-2-preview：Minimal–High；gemini-pro-latest：Low–High<br>deep-research-*：Off–High（含 Minimal）<br>Gemma 4：仅 Minimal / High（目录发送值为 `MINIMAL` / `HIGH`） |
| Grok | 4.1 / 4.2：Low–Medium–High；Fast / Reasoning / Mini 变体：Low / High<br>4.3：Off–XHigh<br>4.5：Low–XHigh<br>4.6 及以上：Low–XHigh<br>grok-3-mini：Low / High |
| GLM | 4.5 ～ 5.1：Off–High<br>5.2：Off / High / Max<br>5.3、5.4 及以上：Low / High / Max |
| Kimi | kimi-k2.6 及更早：Off–High（含 Minimal）<br>kimi-k2.7-code（含 highspeed）：Minimal–High（无 Off）<br>kimi-k3、kimi-k3.1-pro、kimi-k3.1-pro-highspeed：Low / High / Max<br>编码计划别名 k3*：同 K3 档位；kimi-for-coding：Low / High / Max；kimi-for-coding-highspeed：Minimal–High |
| MiniMax | MiniMax-M2.7 / M3：Off–High（含 Minimal）<br>MiniMax-M3.1-Flash、MiniMax-M4：Low / Medium / High / XHigh / Max<br>MiniMax-M3.1-Flash 与 M4 在 Anthropic Messages 协议下开启自适应思考 |
| MiMo | v2.5：Off–High<br>v2.6 及以上：Off / High |
| Qwen（阿里云百炼） | qwen4-max、qwen4-35b-a3b：Off / Low / High / XHigh（Off 发送 `none`）<br>qwen3.8-max（含 `-0902` 快照）、qwen3.8-flash、qwen3.8-27b、qwen3.8-omni-flash、qwen3.6-flash：Off / Low / Medium / XHigh（Off 发送 `none`）<br>qwen3.8-2.4t-a95b：Low / Medium / XHigh（仅思考）<br>qwen3.7-max / plus、qwen3.6-plus：Off–High（含 Minimal，沿用 Token Plan 目录） |

几点说明：

- **Off 分两种**：预设里的 Off 值是 `null` 时，不发送思考参数，由服务端按默认行为处理；值是字符串（如 `none`，或 MiMo 2.6 的 `off`）时，会明确把该值告诉服务端。
- Claude 的预设不含 Minimal，因为 Anthropic 自己没有这一档；pi-ai 会把 Minimal 映射到 Low。
- 接口协议是 Anthropic Messages 时，Claude 新模型和 MiniMax M3.1 / M4 的预设会同时开启 **自适应思考**（`compat.forceAdaptiveThinking`），做法和 DSH 内置目录一致；其它协议不会写这个字段。
- 接口协议是 `google-generative-ai`（Gemini）时，DSH 只接受 Minimal / Low / Medium / High / XHigh 这五档，而且每个值必须等于档位名。插件会给这类路由去掉 Off / Max，并把 Gemma 的 `MINIMAL` / `HIGH` 改写为 `minimal` / `high`；其它协议仍按目录原值发送。
- Qwen 预设只在 `openai-completions` 和 `openai-responses` 路由上显示，对应百炼文档里有 `reasoning_effort` / `reasoning.effort` 表的 OpenAI 兼容接口。百炼的 Anthropic 兼容接口另有 `output_config.effort`，但 pi-ai 的 Anthropic 路径只有在开启自适应思考时才发送 effort，而百炼的 Anthropic 接口不接受 `adaptive` 思考类型，所以这里不提供预设，避免给出不生效的档位。
- Qwen3.5 及更早、`qwen-plus` / `qwen-flash` / `qwen-max` 等只有思考开关（`enable_thinking`）或 `thinking_budget`，百炼文档没有给出 `reasoning_effort` 档位，因此不提供预设。
- 预设大多按各系列的**第一方目录**给出，Qwen 按百炼文档。中转站或聚合目录可能只开放其中的子集（比如把 MiniMax-M4 接到 OpenAI 协议的网关）；与推荐不一致的现有配置会显示「当前自定义」，点「套用」前请确认网关支持这些档位。
- 图像模型、gpt-4 系列、非思考版本，以及认不出的模型，都不提供预设；这些模型请在原生编辑器里按需配置。

<a id="troubleshooting"></a>
## 常见问题

**编辑卡片里没有「思考强度预设」。** 先确认 DSH 是 0.3.0-rc.3 或更新的 0.3.x，插件版本是 0.2.2 且在插件列表里已启用。面板只出现在 pi-ai 服务商（自定义 API、内置目录里的第三方服务商、以独立 provider row 声明的 pi-ai 路由）的编辑卡片里；DeepSeek 官方服务商不走这一页，也不会显示。卡片里保存的模型全都认不出（或还没有模型）时，面板会直接隐藏。

**面板列出的模型不全。** 只列名字能识别出系列的模型；普通自定义模型请用原生的「推理等级」配置。另外，面板只列已经保存的模型：先在卡片里添加并 **应用**，重新打开后才会出现。

**点「套用」后原生编辑器里没变化。** 推荐档位是暂存值，不会实时改写原生表单。看「已暂存」标记和底部提示即可，点 **应用** 后保存。保存后原生编辑器再打开就会显示新档位。

**我另外手动改了同一个模型的推理等级。** 如果暂存推荐之后又在原生表单里改了它，保存时以你后来的原生改动为准，插件会跳过这个模型。想用推荐值，就别再手动改它；想自定义，就别点「套用」。

**保存后模型选择器里还是没有思考强度。** 刷新页面。如果还是没有，回到编辑卡片看看原生「推理等级」是不是被关闭了，或者模型选择器有没有选到这个模型。保存失败时卡片上会显示失败原因。

**对话时报错，提示参数不支持或不认识某个档位。** 有些中转站只认一部分档位（比如不认 XHigh、Max 或 Minimal）。用原生编辑器删掉对方不认的档位再应用。插件的推荐只是一个起点。

**提示「配置在别处被修改了」。** 点「应用」保存原生改动后，插件会重新读取配置再写推荐档位，遇到 revision 冲突会自动重试（最多两次）。仍然冲突，说明配置在这期间被别的页面或命令改了：重新打开编辑卡片，再套用一次。

**从 0.1.x 升级后看不到旧面板了。** 这个插件的 0.1.x 是给 DSH 0.2.x 补逐模型编辑用的，那套界面已经被 DSH 0.3.0 的原生能力取代。0.2.0 起只提供推荐预设；原生编辑器已经能完成逐档自定义。

其他问题欢迎到 [Issues](https://github.com/YIYuNCU/DSH-Reasoning-Effort/issues) 反馈。反馈时请附上 DSH 版本、插件版本、服务商的接口协议，以及出问题的模型名。

<a id="uninstall"></a>
## 卸载

用 DSH 的插件管理禁用或卸载本插件，或者从 profile 的依赖和 `dsh.profile.bundles` 里去掉 `dsh-desktop-ui-reasoning-effort`，重启 DSH。

已经保存的思考强度留在模型配置里，卸载后照样生效；想清掉就在卸载前用原生编辑器删掉档位。

-----

<a id="for-maintainers"></a>
## 维护者备注

<details>
<summary>实现与测试，点击展开</summary>

### 目录结构

```
lib/client.js    页面半边：推荐预设面板、预设表、配置写入（手写 bundle，不需要构建）
lib/index.js     宿主半边：空实现，只让 DSH 提供页面 bundle
cordis.patch.yml bundle 挂载声明
scripts/         enable-bundle.mjs，旧版 profile 的 bundle 列表兜底
test/            离线测试，附带 pi-ai 1.9.0 目录快照
```

### 工作方式

- **写入位置**：服务商 profile 下的 `models[i].reasoningEfforts`。用 `provider.settingsNs` 找命名空间、用 `provider.settingsPath` 定位 profile：
  - 传统 pi-ai 路由在 `llm-pi-ai` 命名空间的 `providers.<route>` 下（`settingsPath` 非空）；
  - DSH 0.3.0 的 pi-ai provider row（`@deepseek-ai/dsh-llm-pi-ai/provider`）以自己的命名空间为根（`settingsPath` 为 `[]`）。
- **写入方式**：`remote.settings.mutate(settingsNs, ops, revision)`，按模型 id 找到下标。user 层没有 `models` 列表时，退化为写入完整的 effective 列表。Anthropic 协议下带自适应标记的推荐（Claude 新模型、MiniMax M3.1+）还会写 `compat.forceAdaptiveThinking`。
- **面板位置**：注册到带 key 的 `settings.models.provider-card` 插槽（key 为适配器家族命名空间 `llm-pi-ai`）。DSH 0.3.0 的编辑器结构里 `customizedBody` / `modelCatalog` 已不存在；现在用 `scopeOf` 找到行卡片，再用 `placeHost` 把 portal host 插到打开编辑器的 `.editor` 底部、`.editorFooter` 前面。类名靠 CSS module 后缀匹配（0.3.0 实际是 `jrmgQW_editor` / `jrmgQW_editorFooter`）。找不到编辑器时面板不出现，不影响原生编辑器。
- **保存时机**：改动先按模型 id 暂存，连同当时的值快照（`base`）。用户点了编辑器 `editorActions` 里的 `primaryButton`，并且编辑器在 30 秒内关闭时，才调用 `commitReasoning(settingsNs, settingsPath, pending)`；点「取消」或其它按钮会清掉 armed 标记，暂存丢弃。
- **提交前核对**：`commitChanges` 每次都重新 `describe` 取最新 revision 和最新模型列表，用 `settlePending` 丢掉已不存在、已经符合、或在暂存后被原生编辑改过的条目；这样编辑器的「应用」先写完模型列表，插件只补仍然需要写的推荐档位。冲突时重试，成功后 `acceptView` 更新镜像。
- **原生编辑**：插件不渲染原生推理等级控件，也不读编辑器草稿；面板里的模型列表来自 `configForms.describe()` 的镜像，所以草稿里的改动要应用后才会反映。
- **预设来源**：`test/fixtures/pi-ai-1.9.0-reasoning.json` 从 `@earendil-works/pi-ai` 1.9.0 的 `dist/providers/data/{openai,anthropic,google,google-vertex,google-ai-ultra,minimax,minimax-cn,moonshotai,moonshotai-cn,kimi-coding,xai,zai,zai-coding-cn,xiaomi}.json` 提取（只取 `type: "chat"`，共 145 条）。对 reasoning 模型，按 pi-ai 的 `getSupportedThinkingLevels` 规则从 `thinkingLevelMap` 得到档位和线上值：`xhigh`/`max` 只有显式映射才可选，显式 `null` 表示不支持，缺省的 `off` 记为 `null`（不发送参数）。Qwen 的档位来自阿里云百炼 Chat Completions / Responses 文档的 `reasoning_effort` 表（2026-12 查阅）：Qwen4 为 `off=none, low, high, xhigh`，Qwen3.8 系列和 `qwen3.6-flash` 为 `off=none, low, medium, xhigh`（`qwen3.8-2.4t-a95b` 是仅思考，不含 Off）；`qwen3.7-max/plus`、`qwen3.6-plus` 沿用 pi-ai Qwen Token Plan 目录的五档。Qwen3.5 及更早、`qwen-plus/flash/max` 没有文档化的 effort 档位，返回 `null`。
- **协议适配**：`presetFor(id)` 返回目录里的原始推荐；`recommendFor(id, api)` 再按 DSH 0.3.0 的协议规则收窄：只有 `anthropic-messages` 打开 `adaptive`，`google-generative-ai` 只保留 `minimal, low, medium, high, xhigh` 且把发送值改写为档位名；Qwen 只在 `openai-completions` / `openai-responses` 上返回推荐。面板和暂存逻辑都用后者。

### 测试

```bat
node test/client.test.mjs
```

测试不依赖 DSH。它用一个假的 `window.__ModuleLoader__` 拆开 bundle，然后检查：

- 每个 `require` 都在平台种子表里；
- 插槽注册的形状（key、locale、注入）；
- 预设和 pi-ai 1.9.0 目录逐条一致（14 个服务商目录、145 条），以及 1.9.0 新增/变更的档位；
- Qwen 按百炼文档的档位表断言（含归并档位、Token Plan 旧档位、Qwen3.5 等不提供预设、协议限制）；
- Gemini 协议的档位过滤 / 发送值改写、MiniMax 自适应标记等协议适配；
- 模型名变体和新版本号能正确识别；
- `settlePending` 会跳过后改、已符合和已删除的模型；
- 写入操作、命名空间泛化（含 `settingsPath: []`）和冲突重试；
- 面板的渲染、暂存动作、只读状态；
- `scopeOf` / `placeHost` 对 0.3.0 DOM 结构的处理。

有 DSH 0.3.0 的真实环境时，还应在「设置 → 模型」里打开一个带可识别模型的 pi-ai 服务商，确认真实 DOM 下面板出现、套用后点「应用」能保存、刷新后模型选择器出现档位；以及一个 `settingsPath` 为空的 provider row 能正确写入它自己的命名空间。离线测试覆盖不到真实页面上的排版和跨插件交互。

### 发布

推送到 main 或提 PR 时，[CI](.github/workflows/ci.yml) 会在 Node 20 / 22 上跑测试，并检查打包内容。

发版本时推一个 `v*` 标签，[Publish](.github/workflows/publish.yml) 会跑测试、发布到 npm（带 provenance），再创建 GitHub Release：

```bat
npm version minor
git push --follow-tags
```

- 标签必须和 `package.json` 的 version 一致，否则发布失败。
- 版本号带 `-`（如 `0.2.0-rc.1`）时发到 npm 的 `next` 标签，不覆盖 `latest`。
- 这个版本已经在 npm 上时，跳过发布。
- 认证走 npm Trusted Publishing，不需要 token：在 npm 包设置的 Trusted Publisher 里登记仓库 `YIYuNCU/DSH-Reasoning-Effort` 和 workflow 文件 `publish.yml`。
- 插件版本号跟 DSH 版本无关：这里 0.2.x 支持 DSH 0.3.0，靠 `engines.dsh` 声明要求。

</details>

<a id="license"></a>
## 许可证

MIT，见 [LICENSE](LICENSE)。
