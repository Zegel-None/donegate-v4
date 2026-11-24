# 约束

## 常驻

必须 子进程直读退出码，不经包管理器包装。
不许 用 `|| true`、`continue-on-error` 或只打 warn 的写法让判据变绿。
不许 改判据、测试、`设计/` 或 `参考/` 来凑绿。
必须 适配器只产声明不产状态，不出现 verdict / score / ratio 这类键。
必须 提交前跑 `node skill/check-escapes.mjs --self-check` 且全绿。
不许 向 `main` 主线之外的远端长期分支推送正式合入改动（多代理改动须先在基于 `main` 的隔离工作树验收全绿）。

## 临时

必须 每接一个工具同时登记 `adapters.registry.json`、`ledger.json`、`batches.jsonl` 三处。
