# dsh-egm 本地补丁（2026-11-20）

**为什么有这份**：`dsh-egm@0.3.1` 的 `egm_reviewer` 在 DSH `0.2.2-rc.5` 上不可用，报 `ctx.subagents.list is not a function`。这是插件的 `adapters/dsh/reviewer-host.js` 按旧版 DSH API 写的。**重装插件会丢补丁**，所以把三处改动记在这里，重装后照抄。

**补丁位置**：`C:\Users\Zegel\.dsh\profiles\web\node_modules\dsh-egm\adapters\dsh\reviewer-host.js`
**原文件备份**：同目录 `reviewer-host.js.bak-20261120`

**生效方式**：模块在宿主启动时缓存，改完必须重载 —— `plugin_manager` `set_bundle dsh-egm false` → `true`（不要重启整个宿主）。

---

## 三处改动（按 DSH 0.2.2-rc.5 的实际 API）

### ① `subagents.list()` 已不存在 → 用 `getProvider(name)`
```js
// 旧
if (!ctx.subagents.list().includes('spawn')) {
// 新
if (ctx.subagents.getProvider('spawn') === undefined) {
```
依据：`@deepseek-ai/dsh-subagent` 的公开成员是 `getProvider(name)` / `registerProvider(...)`，没有 `list()`。

### ② `agentPresets.list()` 会抛 `reading 'id'` → 包 try/catch，失败就跳过这段「友好检查」
```js
let activation
try {
  const declared = (await ctx.get('agentPresets').list()) || []
  const preset = declared.filter(Boolean).find((item) => item && item.id === REVIEWER_PRESET)
  if (preset !== undefined && preset.broken !== undefined) {
    throw new Error(`egm_reviewer unavailable: the reviewer preset is broken: ${String(preset.broken)}`)
  }
} catch (error) {
  if (String(error && error.message).includes('is broken')) throw error
  // list() 本身不可用：不当成致命，继续往下走 startActivation
}
```
依据：`list()` 返回的数组里可能有 `undefined` 元素（某个 preset 行装载失败），`.find(p => p.id ...)` 会读到 `undefined.id`。preset 是否存在只是友好检查，真正能不能启动由 `startActivation` 报错更准。

### ③ **`parent` / `agentPreset` / `prompt` / `maxDepth` 从 `request` 嵌套改成 spec 顶层**
```js
// 旧（DSH 旧 API）
await ctx.subagents.startActivation({
  provider: 'spawn', label,
  request: { prompt: [...], parent, agentPreset: REVIEWER_PRESET, maxDepth: 1 },
  signal: exec.signal, delivery: 'parent',
})
// 新（0.2.2-rc.5）
await ctx.subagents.startActivation({
  provider: 'spawn', label,
  prompt: [...], parent, agentPreset: REVIEWER_PRESET, maxDepth: 1,
  signal: exec.signal, delivery: 'parent',
})
```
依据：`SubagentActivationSpec extends Omit<SubagentStartRequest, 'label'｜'signal'>`，而 `SubagentStartRequest` 的 `parent`、`prompt`、`agentPreset`、`maxDepth`、`cwd` **全在顶层**；`startActivation` 第 3024 行直接读 `spec.parent.id`，读不到就抛 `Cannot read properties of undefined (reading 'id')`。

---

## 验收（已实测）
```
egm_reviewer(description, prompt)  →  started read-only EGM reviewer <uuid>
```
一只金鱼回「reviewer 通道已通」；随后两只正式评审（`implementation_readiness` / `design_critic`）均正常产出。

## 升级 DSH 或重装 dsh-egm 之后
1. 先检查这三处是否已被上游修好（`grep -n "subagents.list\|request: {" reviewer-host.js`）；
2. 若仍是旧写法，照抄上面三处；
3. 重载 bundle，跑一次探针评审。
