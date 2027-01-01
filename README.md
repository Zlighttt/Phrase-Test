# Phrase-Test

词组测试网页：三种题型（语义判断 → 核心词填空 → 介词选择）循序过关，掌握度满 3 才算掌握。

- `data/phrases.tsv`：词组数据（词组 | 含义 | 例句模板 | 中文语义分块）
- `web/`：前端页面（纯静态，无依赖）
- `scripts/build.mjs`：校验数据并生成 `dist/`
- `.github/workflows/deploy.yml`：自动构建并部署到 GitHub Pages

访问地址：https://zlighttt.github.io/Phrase-Test/
