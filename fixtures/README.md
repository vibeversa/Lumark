# Lumark Sample & Test Fixtures

This directory contains golden sample Markdown files, local assets, and adversarial security fixtures covering every content type supported by Lumark.

For a single all-in-one visual walkthrough, open **[`showcase-complete.md`](./showcase-complete.md)** in Lumark.

## Directory Overview

### Top-Level
| Path | Purpose |
| :--- | :--- |
| [`showcase-complete.md`](./showcase-complete.md) | Master sample combining every supported content type (headings, CommonMark, GFM, all 12 Shiki languages, Mermaid, KaTeX, safe HTML/CSS/MathML, local assets, links, RTL/LTR bidi). |
| [`assets/lumark-architecture.svg`](./assets/lumark-architecture.svg) | Local SVG diagram referenced by `showcase-complete.md`. |

### `golden/` — Feature Golden Fixtures
| File | Covers | Referenced by Tests |
| :--- | :--- | :--- |
| [`golden/commonmark-spec.md`](./golden/commonmark-spec.md) | ATX & Setext headings, soft/hard breaks, emphasis, backtick code spans, backslash escapes, HTML entities, blockquotes, tight/loose/mixed/nested lists, indented code, thematic breaks, reference links & images. | Manual / QA |
| [`golden/gfm-extensions.md`](./golden/gfm-extensions.md) | Tables (alignments, inline formatting, escaped pipes, empty cells, `<br>`), nested task lists, strikethrough (`~`/`~~`), autolink literals, and GFM footnotes. | Manual / QA |
| [`golden/headings-and-anchors.md`](./golden/headings-and-anchors.md) | Levels `h1`–`h6`, duplicate disambiguation, inline formatting in headings, Unicode slugs (Persian, German, Japanese), anchor links. | `scripts/test-association-matrix.sh` |
| [`golden/code-blocks.md`](./golden/code-blocks.md) | All 12 bundled Shiki languages (`go`, `typescript`, `javascript`, `python`, `rust`, `html`, `css`, `json`, `yaml`, `bash`, `sql`, `markdown`), aliases, tilde/4-backtick fences, XSS escaping, unknown/plain fallbacks, horizontal scrolling. | Manual / QA |
| [`golden/diagrams-mermaid.md`](./golden/diagrams-mermaid.md) | Flowchart (with subgraph), sequence, class, state, ER, Gantt, pie, gitGraph, user journey, mindmap, timeline, Persian/RTL labels, and syntax-error fallback. | Manual / QA |
| [`golden/math-katex.md`](./golden/math-katex.md) | Inline & display KaTeX, matrices, currency coexistence, escaped `\$`, code-block dollar safety, wide scrollable equations, `aligned`/`cases`/`lim`/`det`, Persian + math, error fallback. | `frontend/src/features/rendering/math.test.tsx` |
| [`golden/semantic-html.md`](./golden/semantic-html.md) | All safe allowlisted HTML tags (`<mark>`, `<kbd>`, `<samp>`, `<var>`, `<abbr>`, `<sub>`, `<sup>`, `<small>`, `<ins>`, `<u>`, `<s>`, `<q>`, `<cite>`, `<dfn>`, `<time>`, `<ruby>`, `<dl>`, `<details>`, `<figure>`, semantic `<table>`), scoped `<style>` grid/cards/callouts, ARIA, and native MathML. | Manual / QA |
| [`golden/links-and-assets.md`](./golden/links-and-assets.md) | Local SVG assets (normal, spaces, Persian Unicode), linked/reference images, missing placeholders, blocked remote images, anchors, relative `.md`/`.markdown`/`.mdown`/`.mkd` links, external/mailto links, blocked dangerous schemes & path traversal. | Manual / QA |
| [`golden/html-css-sanitization.md`](./golden/html-css-sanitization.md) | Safe HTML/dir/style allowlist, stripped executables (`<script>`, `<iframe>`, `<form>`), event handlers, CSS scoping, `position: fixed` neutralization, `@import` stripping, malformed HTML/CSS resilience. | `frontend/src/features/rendering/security/sanitization.test.tsx` |
| [`golden/persian-prose.md`](./golden/persian-prose.md) | Pure Persian RTL prose, ZWNJ, Persian punctuation and numerals. | `bidi-golden-fixtures.test.tsx`, `bidi-alignment-precedence.test.tsx` |
| [`golden/arabic-prose.md`](./golden/arabic-prose.md) | Pure Arabic RTL prose with Tashkeel diacritics and punctuation. | `bidi-golden-fixtures.test.tsx`, `bidi-alignment-precedence.test.tsx` |
| [`golden/mixed-bidi-tech.md`](./golden/mixed-bidi-tech.md) | Mixed Persian/English technical doc with LTR code, KaTeX, and Mermaid isolation. | `bidi-golden-fixtures.test.tsx`, `bidi-alignment-precedence.test.tsx` |
| [`golden/nested-bidi-lists.md`](./golden/nested-bidi-lists.md) | Nested RTL/LTR lists, task lists, and blockquotes. | `bidi-golden-fixtures.test.tsx`, `bidi-alignment-precedence.test.tsx` |
| [`golden/bidi-tables.md`](./golden/bidi-tables.md) | Bilingual GFM tables with directional cells and code tokens. | `bidi-golden-fixtures.test.tsx`, `bidi-alignment-precedence.test.tsx` |
| [`golden/explicit-dir-styling.md`](./golden/explicit-dir-styling.md) | Explicit HTML `dir`, scoped CSS direction classes, container cascading. | `bidi-golden-fixtures.test.tsx`, `bidi-alignment-precedence.test.tsx` |
| [`golden/نمونه سند.md`](./golden/نمونه%20سند.md) | Unicode filename with space for CLI/IPC path handling. | Manual / IPC checks |

Local assets used by `golden/` fixtures live in `golden/assets/`:
- `arch.svg`
- `spaces in name.svg`
- `تصویر فارسی.svg`

### `security/` — Adversarial Security Corpus
Used by `frontend/src/features/rendering/security/adversarial-corpus.test.tsx` and `pathological-dos.test.tsx`:
- `xss-scripts.md`
- `event-handlers.md`
- `protocols.md`
- `css-overlays.md`
- `mermaid-injection.md`
- `deep-nesting-dos.md`

### `spike/` — Historical Feasibility Spike Fixture
- `spike/monolithic-fixture.md` and `spike/assets/test.png` (preserved from the initial spike).
