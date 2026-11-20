// 生成「解法分册」与解法路由。数据来自 17-问题分册（问题清单）与 18-解法分册/条目（子代理产出）。
// 用法：node 18-解法分册/_generator.mjs
// 只读 17 的结构，不改 17。

import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const QDIR = join(HERE, "..", "17-问题分册");
const ENTRY = join(HERE, "条目");

// ---------- 从 17 读取分类与条目 ----------
function loadCats() {
  const cats = [];
  for (const f of readdirSync(QDIR).filter((n) => /^[A-N]\.md$/.test(n)).sort()) {
    const t = readFileSync(join(QDIR, f), "utf8");
    const h = t.match(/^# ([A-N]) · (.+)$/m);
    if (!h) continue;
    const key = h[1];
    const name = h[2].trim();
    const once = (() => {
      const row = t.split("\n").find((l) => l.startsWith("| ") && l.split("|")[1].replace(/[*→]/g, "").trim() === key);
      if (!row) return "";
      const cells = row.split("|").map((x) => x.trim());
      return cells.length >= 5 ? cells[cells.length - 2] : "";
    })();
    const sec = t.slice(t.indexOf("## 二、条目"));
    const items = [];
    for (const m of sec.matchAll(/^\| ([A-N]\d) \| (.+?) \| (.+?) \| (.+?) \|$/gm)) {
      items.push({ id: m[1], symptom: m[2].trim(), mech: m[3].trim() });
    }
    cats.push({ key, name, once: once.trim(), items });
  }
  return cats;
}

const CATS = loadCats();
const TOTAL = CATS.reduce((n, c) => n + c.items.length, 0);

// ---------- 读取一条问题的解法 ----------
function loadEntry(id) {
  const f = join(ENTRY, `${id}.md`);
  if (!existsSync(f)) return null;
  const body = readFileSync(f, "utf8").trim();
  if (!body || body.includes("本轮没找到合格解法")) {
    return body ? { none: true, body, n: 0 } : null;
  }
  const chunks = body.split(/^\d+\.\s+/m).slice(1).filter((s) => s.trim());
  const solutions = chunks.map((s) => {
    const name = (s.match(/^\s*\*\*(.+?)\*\*/m) || [])[1] || "";
    const srcLine = (s.match(/\*\*来源\*\*：(.+)/) || [])[1] || "";
    const stars = (srcLine.match(/([\d,.]+\s*k?\s*★)/i) || [])[0] || "无星标";
    const parts = srcLine.split("·").map((x) => x.trim());
    const lic = parts.length >= 2 ? parts[parts.length - 2] : "";
    const cover = (s.match(/\*\*覆盖程度\*\*：(.+)/) || [])[1] || "";
    const part = (s.match(/\*\*覆盖哪一部分\*\*：(.+)/) || [])[1] || "";
    const starNum = (() => {
      const k = stars.match(/([\d,.]+)\s*k/i);
      if (k) return parseFloat(k[1].replace(/,/g, '')) * 1000;
      const n = stars.match(/([\d,]+)/);
      return n ? parseFloat(n[1].replace(/,/g, "")) : 0;
    })();
    const flags = [];
    if (starNum > 0 && starNum < 1000) flags.push("⚠低星");
    if (/NC|AGPL|GPL|未识别|NOASSERTION|未取到/i.test(lic)) flags.push("⚠许可");
    if (/已停更/.test(srcLine)) flags.push("⚠停更");
    return { name: name.trim(), stars: stars.trim(), starNum, lic, cover: cover.trim(), part: part.trim(), flags, raw: s };
  });
  return { none: false, body, n: solutions.length, solutions };
}

// ---------- 总纲表（与 17 一致） ----------
function outlineTable(currentKey) {
  const head = "| 类 | 名称 | 条目 | 一句话 |\n|---|---|---|---|";
  const rows = CATS.map((c) => {
    const mark = c.key === currentKey ? "**→** " : "";
    return `| ${mark}${c.key} | ${c.name} | ${c.key}1–${c.key}${c.items.length}（${c.items.length} 条） | ${c.once} |`;
  });
  return [head, ...rows].join("\n");
}

function renderCat(c) {
  const rows = [];
  const missing = [];
  const sections = [];
  let totalSol = 0;
  let withFirst = 0;
  let topStars = { name: "", stars: "", value: -1 };
  const parseStars = (s) => {
    const m = s.match(/([\d.]+)\s*k/i);
    if (m) return parseFloat(m[1]) * 1000;
    const n = s.match(/([\d,]+)/);
    return n ? parseFloat(n[1].replace(/,/g, "")) : 0;
  };

  for (const it of c.items) {
    const e = loadEntry(it.id);
    if (!e) {
      rows.push(`| ${it.id} | ${it.symptom} | （未派发） | — | — |`);
      missing.push(`${it.id} · ${it.symptom}（未派发）`);
      continue;
    }
    if (e.none) {
      rows.push(`| ${it.id} | ${it.symptom} | 本轮没找到 | 0 | — |`);
      missing.push(`${it.id} · ${it.symptom}`);
      sections.push(e.body);
      continue;
    }
    totalSol += e.n;
    const first = e.solutions[0];
    if (first) withFirst++;
    if (first && parseStars(first.stars) > topStars.value) {
      topStars = { name: first.name, stars: first.stars, value: parseStars(first.stars) };
    }
    rows.push(`| ${it.id} | ${it.symptom} | ${first ? first.name + (first.flags.length ? " " + first.flags.join(" ") : "") : "—"} | ${first ? first.stars : "—"} | ${Math.max(0, e.n - 1)} |`);
    sections.push(e.body);
  }

  const summary = `这一类共有 ${c.items.length} 条问题，本轮找到 ${totalSol} 个解法，其中 ${withFirst} 条问题有明确的首选${topStars.name ? `；星数最高的首选是 ${topStars.name}（${topStars.stars}）` : ""}。${missing.length ? `有 ${missing.length} 条问题没找到合格解法，已在第三节单列。` : "所有条目都有至少一个候选。"}`;

  return `# ${c.key} · ${c.name}（解法册）

> **本文摘要**　${summary}

## 总纲（全部 ${CATS.length} 类，共 ${TOTAL} 条）

${outlineTable(c.key)}

## 本文覆盖总纲的哪一部分

本文是解法总纲第 **${c.key}** 部分：**${c.name}**，对应问题清单 ${c.key}1–${c.key}${c.items.length} 共 ${c.items.length} 条。问题本身怎么定义、证据在哪，见 [17-问题分册/${c.key}.md](../参考/17-问题分册/${c.key}.md)；本文只回答「有谁在解决它、解决到哪一步」。

---

## 一、解法一览

| 问题 | 首选解法 | 星数 | 备选数 |
|---|---|---|---|
${rows.join("\n")}

## 二、逐条解法

${sections.join("\n\n")}

## 三、没找到合格解法的条目

${missing.length ? missing.map((m) => `- ${m}`).join("\n") : "本类没有空缺，每条问题都至少有一个候选。"}

## 四、判定边界：这些解法真的解决了问题吗

- **「覆盖程度」是搜的人读完文档后的判断，不是实测**：标「全覆盖」意味着那个项目声称并且看起来把整条问题处理掉了，不等于它在你的项目里也有效。
- **「首选」的排序规则**：先看它把这条问题解决到哪一步（全覆盖 > 部分 > 只解决一步），同档再看星数。所以会出现「首选 270★、备选 1.4k★」的情况——备选星数高但只解决检出、不解决机制。表里带 ⚠低星 的就是这类，自己判断要不要换。
- **⚠ 标记的含义**：⚠低星 = 首选不足一千星；⚠许可 = 许可证非宽松（GPL/AGPL/NC）或识别不出；⚠停更 = 归档或超过 18 个月没提交。三个标记都不阻止采用，只是提示你要多看一眼。
- **星数只说明有多少人关注，不说明它对这个问题的效果**：一个 40k★ 的通用框架，可能只在某个角落顺手做了这件事；一个 800★ 的专用工具，可能正中要害。所以每条都要求写「覆盖哪一部分」，看那句话比看星数有用。
- **跨类重复是正常的**：同一个项目可能同时出现在 A、B、F 三份文档里，本轮不去重。判断它到底强在哪一类，看它在那一类里写的「覆盖哪一部分」是否具体。

## 五、本文没解决的

- 没有任何一条做过实测：本轮只读文档与论文，没有把任何项目装起来跑过。
- 「首选」按覆盖面与星数排，不按效果排。真正选型时要看它是否适配本项目的约束（例如是否必须联网、是否绑定某个模型厂商）。
- 有些问题的解法是「换一种做法」而不是「加一个工具」，这类解法在解法册里表现为「没有对应项目」，容易被误读成无人解决。

---

**所属**：[00-总纲与路由](00-总纲与路由.md) ｜ **上一类**：${prevNext(c, -1)} ｜ **下一类**：${prevNext(c, 1)}
`;
}

function prevNext(c, delta) {
  const i = CATS.indexOf(c) + delta;
  if (i < 0 || i >= CATS.length) return "无";
  const o = CATS[i];
  return `[${o.key} · ${o.name}](${o.key}.md)`;
}

function renderRouter() {
  const rows = CATS.map((c) => {
    let sol = 0;
    let firsts = 0;
    let miss = 0;
    for (const it of c.items) {
      const e = loadEntry(it.id);
      if (!e) { miss++; continue; }
      if (e.none) { miss++; continue; }
      sol += e.n;
      if (e.solutions && e.solutions[0]) firsts++;
    }
    return `| [${c.key} · ${c.name}](${c.key}.md) | ${c.items.length} | ${sol} | ${firsts} | ${miss} | ${c.once} |`;
  }).join("\n");

  const detail = CATS.map((c) => {
    const lines = c.items.map((it) => {
      const e = loadEntry(it.id);
      if (!e) return `  - **${it.id}** ${it.symptom} —— 未派发`;
      if (e.none) return `  - **${it.id}** ${it.symptom} —— 本轮没找到合格解法`;
      return `  - **${it.id}** ${it.symptom} —— 首选：${e.solutions[0].name}（${e.solutions[0].stars}，${e.solutions[0].cover || "覆盖程度未标"}）`;
    }).join("\n");
    return `### ${c.key} · ${c.name} → [${c.key}.md](${c.key}.md)\n\n${lines}\n`;
  }).join("\n");

  const totalSol = CATS.reduce((n, c) => n + c.items.reduce((m, it) => {
    const e = loadEntry(it.id);
    return m + (e && !e.none ? e.n : 0);
  }, 0), 0);

  return `# 00 · 解法总纲与路由

> **本文摘要**　这是解法册的入口。${CATS.length} 类 ${TOTAL} 条问题，本轮共登记 ${totalSol} 个解法。它先给一张「哪一类有几条问题、找到几个解法、首选是谁」的总表，再给路由，最后逐条列出每条问题的首选。要判断「这个问题到底有没有人解决」，看这一篇；要看具体覆盖到哪一步，点进对应分册。

## 一、这套文档是什么

[17-问题分册](../参考/17-问题分册/00-总纲与路由.md) 回答「会怎么坏」，本文回答「**有谁在解决它、解决到哪一步**」。两边编号一一对应：A1 在问题册里是一个现象，在解法册里是同一编号下的一组候选。

**来源优先级**（也是排序依据）：
1. 开源项目，星标越高越靠前（万星以上最好，几千星很好，几百星需说明理由）；
2. 顶会或高影响因子期刊论文，且带官方实现；
3. 博客、社交媒体、网红教学——本轮不收。

**证据分档**：「仓库文档」= 读了 README 与文档；「论文全文」= 读了论文正文；「仅 README」= 只看了仓库首页。本轮**没有一条做过实测**，所有「覆盖程度」都是读文档后的判断。

## 二、总表（${CATS.length} 类 / ${TOTAL} 条问题 / ${totalSol} 个解法）

| 类 | 条目数 | 解法数 | 有首选的条目 | 没找到的条目 | 一句话 |
|---|---|---|---|---|---|
${rows}

## 三、路由表

| 文件 | 类 | 讲什么 |
|---|---|---|
| [00-总纲与路由](00-总纲与路由.md) | 全部 | 入口、总表、每条问题的首选解法 |
${CATS.map((c) => `| [${c.key}.md](${c.key}.md) | ${c.key} ${c.name} | ${c.once} |`).join("\n")}

**阅读顺序建议**：先看第二节找到你关心的类，再进分册看「逐条解法」里每条项目的「覆盖哪一部分」——那句话决定它是不是真的解决你的问题，星数只是参考。

## 四、逐条首选一览

${detail}
## 五、这套文档的边界

1. **不是选型报告**：只登记「有人在解决」，没有比较哪个更好用。
2. **没有实测**：全部是文档与论文层面的判断，「tested」为 0。
3. **跨类重复是正常的**：一个项目可能同时出现在多份分册里，本轮按要求不去重。
4. **星数是搜那一刻的快照**：会在字段里写日期，之后会变。

---

**落盘时间**：2026-11-17。**上游**：[17-问题分册](../参考/17-问题分册/00-总纲与路由.md) ｜ **证据**：[16-论文证据包](../16-论文证据包/03-汇总-他们怎么认知这些问题.md)
`;
}

for (const c of CATS) writeFileSync(join(HERE, `${c.key}.md`), renderCat(c), "utf8");
writeFileSync(join(HERE, "00-总纲与路由.md"), renderRouter(), "utf8");
const done = existsSync(ENTRY) ? readdirSync(ENTRY).filter((n) => n.endsWith(".md")).length : 0;
console.log(`生成 ${CATS.length} 份解法分册 + 1 份路由； 问题总数 ${TOTAL}，已有解法条目 ${done} 个`);
