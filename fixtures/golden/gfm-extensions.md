# GitHub Flavored Markdown (GFM) Extensions

Comprehensive golden fixture covering every GFM extension supported by `remark-gfm` in Lumark: tables with alignments and inline formatting, task lists, strikethrough, autolink literals, and footnotes.

---

## 1. Tables and Column Alignment

| Left Aligned | Center Aligned | Right Aligned | Default |
| :--- | :---: | ---: | --- |
| Row 1 Left | Row 1 Center | $100.00 | Normal text |
| Row 2 Left | Row 2 Center | $25.50 | Longer sample description |
| Wide cell content that verifies horizontal scrolling within table wrapper without breaking layout | Centered | $1,250.00 | Data |

### Table with Rich Inline Formatting, Escaped Pipes, and Empty Cells

| Syntax | Rendered Example | Notes |
| :--- | :--- | :--- |
| Bold & Italic | **Bold**, *italic*, ***both*** | Mixed emphasis |
| Inline Code | `a \|\| b` and `foo \| bar` | Escaped pipe `\|` inside cell |
| Strikethrough | ~~Deprecated API~~ | Use v3 instead |
| Link | [Wails](https://v3.wails.io/) | External link |
| Math | $E = mc^2$ | Inline KaTeX |
| Empty Cell | | Intentionally blank |
| Multi-line Break | Line 1<br>Line 2 | HTML `<br>` inside cell |

---

## 2. Task Lists (Checklists)

- [x] Initial design specifications
- [x] Technical feasibility spike
- [x] Core rendering pipeline with **CommonMark** + `remark-gfm`
- [ ] Cross-platform binary packaging
  - [x] Linux Ubuntu package (`.deb` / AppImage)
  - [ ] Windows NSIS installer
  - [ ] macOS app bundle (ARM64)
- [ ] Final release hardening — see [Roadmap](#1-tables-and-column-alignment)

---

## 3. Strikethrough

- Double tilde: ~~obsolete deprecated content~~
- Single tilde: ~legacy option~
- Combined: **~~removed feature~~** and *~~deprecated flag~~*

---

## 4. Autolink Literals

- HTTPS literal: https://github.com/wailsapp/wails
- HTTP literal: http://example.org/docs
- WWW literal: www.example.com
- Email literal: support@example.com
- Angle-bracket links: <https://v3.wails.io/> and <hello@lumark.local>

---

## 5. Footnotes

Lumark parses GFM footnotes[^1] with automatic backlinks and supports named multi-paragraph footnotes[^architecture]. Footnote definitions can also contain inline formatting, code, and links[^details].

> Footnotes work cleanly inside blockquotes too.[^quote-note]

---

## 6. Blockquotes with GFM Elements

> Markdown is designed to be readable as-is.
>
> - [x] Renders **bold**, *italics*, ~~strikethrough~~, and `inline code`
> - [ ] Supports nested checklists inside blockquotes

---

[^1]: Simple single-line footnote reference.
[^architecture]: Named footnote spanning multiple paragraphs.

    Second paragraph inside the footnote with an inline code snippet: `remark-gfm`.
[^details]: Footnote with **bold text**, `code`, and a link to [CommonMark](https://spec.commonmark.org/).
[^quote-note]: Footnote referenced from within a blockquote.
