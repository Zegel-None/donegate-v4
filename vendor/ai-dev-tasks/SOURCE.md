# 来源与许可（vendor/ai-dev-tasks）

本目录是第三方项目的**原样纳入**，**未改动任何一个字**，只作为「开发前澄清话术」的参考资料。

| 项 | 内容 |
|---|---|
| 上游仓库 | https://github.com/snarktank/ai-dev-tasks |
| 许可 | **Apache-2.0** —— 上游 `LICENSE` 原件已随目录纳入（`vendor\ai-dev-tasks\LICENSE`，11,558 B），未改一字 |
| 拉取方式 | `git clone --depth 1 https://github.com/snarktank/ai-dev-tasks vendor/ai-dev-tasks`（克隆后删掉 `.git/`，不建子模块、不保留上游历史） |
| 拉取日期 | **2026-11-20** |
| 纳入时的上游状态 | 最后推送 2025-11-05（据 `参考/26` 调研记录，**近一年未更新**） |
| 纳入原因 | `skill\15-砖头接入策略.md` 表 1 第 9 行：其 `create-prd.md` 的「先问 3–5 个带选项的澄清问题」话术，是规划期第 ① 步要用的东西 |
| 我们怎么用 | **只读它的提示词与任务表格式**；不安装、不执行、不 import。真正的流程落在 `skill\14-开发前规划.md` 的第 ①② 步 |

## 为什么原样放进来，而不是把话术抄进我们的卡

`skill\15` §一：业主定的政策是「**不拆解、不抄代码**，像插件一样完整接入；只有得不偿失才自己写」。这个项目的本体就是几个 markdown 提示词文件，所以「完整接入」＝原样纳入。**改写它就等于抄代码 + 改了人家的东西**，两头都违反政策。

## 升版怎么办

上游更新时**整目录替换**，不要逐个文件改：

```powershell
Remove-Item -Recurse -Force vendor\ai-dev-tasks
git clone --depth 1 https://github.com/snarktank/ai-dev-tasks vendor/ai-dev-tasks
Remove-Item -Recurse -Force vendor\ai-dev-tasks\.git
```

替换后更新本文件的「拉取日期」与「纳入时的上游状态」两行，并在 `skill\16-开工交底.md` 的环境表里改版本日期。
