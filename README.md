# Phrase-Test

词组测试网页：三种题型（语义判断 → 核心词填空 → 选词填空）循序过关，掌握度满 3 才算掌握；若挖空的介词/连词不属于词组本身（形式① 无意义），该词组自动省去形式①，只考 语义判断 → 核心词填空 两关，通过即掌握。

- `data/phrases.tsv`：词组数据（词组 | 含义 | 例句模板 | 中文语义分块 [| 并列正确答案]）。模板用 `{c:核心词}`、`{p:介词}` 或 `{a:冠词 the/a/an}` 标记挖空；第 5 列可选，写斜杠条目的其他正确写法（如 `to / into` 条目填 `into`），形式① 会出成多选。
- `web/`：前端页面（纯静态，无依赖）
- `scripts/build.mjs`：校验数据并生成 `dist/`
- `.github/workflows/deploy.yml`：自动构建并部署到 GitHub Pages

访问地址：https://zlighttt.github.io/Phrase-Test/
