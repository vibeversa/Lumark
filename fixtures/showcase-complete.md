# Lumark Complete Showcase — All Supported Content Types

A single, end-to-end sample document demonstrating **every Markdown, GFM, code, math, diagram, HTML/CSS, asset, link, and multilingual RTL/LTR feature** supported by Lumark.

> **Offline & Safe by Default:** Everything in this document renders completely offline using locally bundled assets, Shiki grammars, KaTeX, Mermaid (`securityLevel: 'strict'`), AST-based HTML sanitization, and scoped CSS.

---

## 1. Headings, TOC & Unicode Anchors

Lumark generates deterministic anchor IDs for headings `h1`–`h6`, disambiguates duplicates, and preserves Unicode characters for Table of Contents scrollspy navigation.

### Heading Level 3
#### Heading Level 4
##### Heading Level 5
###### Heading Level 6

### Duplicate Heading Example
First occurrence (`#duplicate-heading-example`).

### Duplicate Heading Example
Second occurrence (`#duplicate-heading-example-1`).

### راهنمای کاربری (Persian Unicode Heading)
Jump links work across scripts: [Go to Persian Heading](#راهنمای-کاربری-persian-unicode-heading) • [Go to Diagrams](#6-mermaid-diagrams) • [Go to Math](#7-katex-math-formulas)

---

## 2. CommonMark Typography, Breaks, Escapes & Entities

Standard emphasis: *italic*, _also italic_, **bold**, __also bold__, ***bold italic***, and inline code `const ready = true;` (including nested backticks: `` `inner` ``).

Hard line break with trailing two spaces:  
Second line right underneath.

Hard line break with backslash:\
Third line right underneath.

Backslash escapes: \*literal\*, \# not a heading, \[not a link\], \`not code\`.

HTML entities: &copy; 2026 &mdash; &larr; &rarr; &le; &ge; &plusmn; &#x2605; &#x2713;.

> Single-level blockquote with **bold** and `code`.
>
> > Nested blockquote level 2.

---

## 3. Lists & GFM Task Lists

### Nested Ordered & Unordered Lists
1. Parse Markdown with `remark-gfm` and `remark-math`.
   - Preserve currency amounts (`$10`, `$100`).
   - Annotate block directions (`auto`, `ltr`, `rtl`).
2. Sanitize AST with `rehype-sanitize` and `rehypeScopedCss`.
3. Render locally with zero network access.

### Task Checklist
- [x] CommonMark baseline & GFM extensions
- [x] Shiki offline syntax highlighting (12 languages)
- [x] Mermaid diagrams (strict mode) & KaTeX math
- [x] Automatic RTL/LTR bidi engine
- [ ] Open another document from `fixtures/golden/` to inspect edge cases

---

## 4. GFM Tables, Footnotes & Autolinks

| Feature | Engine | Alignment | Status |
| :--- | :--- | :---: | ---: |
| Core Markdown | `react-markdown` | Center | Ready |
| Tables & Footnotes[^1] | `remark-gfm` | Center | ~~Draft~~ **Done** |
| Syntax Highlighting | `shiki` (12 langs) | Center | Ready |
| Math & Equations | `rehype-katex` | Center | Ready |
| Diagrams | `mermaid` v11 | Center | Ready |
| Escaped Pipe | `a \|\| b` | Center | Ready |

Autolinks: https://v3.wails.io • www.example.com • support@example.com

Footnotes work seamlessly inline[^1] and with rich definitions[^meta].

---

## 5. Code Blocks (All 12 Shiki Languages + Fallbacks)

```go
package main

import "fmt"

func main() {
	fmt.Println("سلام دنیا — Hello from Go!")
}
```

```typescript
export interface ViewerConfig {
  theme: 'light' | 'dark' | 'system';
  direction: 'auto' | 'ltr' | 'rtl';
}
```

```javascript
const summary = ['go', 'ts', 'js', 'py', 'rs', 'html', 'css', 'json', 'yaml', 'bash', 'sql', 'md'];
console.log(`${summary.length} Shiki languages bundled offline`);
```

```python
# تابع نمونه برای محاسبه تعداد واژگان
def count_words(text: str) -> int:
    return len(text.strip().split())
```

```rust
fn main() {
    let offline = true;
    println!("Lumark offline={offline}");
}
```

```html
<section class="preview" dir="auto">
  <p>Sanitized semantic HTML</p>
</section>
```

```css
.markdown-content .pill {
  border-radius: 999px;
  padding: 2px 10px;
}
```

```json
{
  "app": "Lumark",
  "offline": true,
  "readOnly": true
}
```

```yaml
security:
  allowRemoteImages: false
  mermaidSecurityLevel: strict
```

```bash
npm --prefix frontend run test:unit
```

```sql
SELECT filename, direction FROM documents WHERE read_only = TRUE ORDER BY filename;
```

````markdown
### Nested Markdown Fence
- Supports **bold**, *italic*, and `code`
````

Plain fallback (no language):

```
2026-12-26 15:30:00 [INFO] Showcase document loaded offline
```

---

## 6. Mermaid Diagrams

```mermaid
flowchart LR
  MD[Markdown File] --> AST[Unified AST]
  AST --> SEC[HTML/CSS Sanitizer]
  SEC --> OUT[Sanitized View]
```

```mermaid
sequenceDiagram
  autonumber
  actor Reader
  participant Host as Go Host
  participant UI as React Viewer
  Reader->>Host: Open .md file
  Host-->>UI: Send document content
  UI-->>Reader: Render offline view
```

```mermaid
pie showData
  title Supported Content Mix
  "Prose & Bidi" : 30
  "Code Blocks" : 25
  "Diagrams & Math" : 25
  "Semantic HTML & Assets" : 20
```

```mermaid
flowchart LR
  A[باز کردن فایل] --> B{بررسی امنیت}
  B -->|تأیید| C[نمایش سند]
```

---

## 7. KaTeX Math Formulas

Inline math: Einstein's $E = mc^2$, Pythagorean $a^2 + b^2 = c^2$, and set notation $\forall x \in \mathbb{R},\; x^2 \ge 0$.

Currency coexistence (must stay plain text): The plan costs $10 and $20, or $100/seat for teams, and escaped \$HOME stays literal.

Display math with `aligned` and matrix:

$$
\begin{aligned}
f(x) &= \int_{-\infty}^{\infty} \hat{f}(\xi)\,e^{2\pi i \xi x}\,d\xi \\
\det \begin{vmatrix} a & b \\ c & d \end{vmatrix} &= ad - bc
\end{aligned}
$$

Graceful error fallback (keeps rendering surrounding prose): $\frac{1}{$

---

## 8. Safe Semantic HTML, Scoped CSS & MathML

Inline semantics: <mark>highlighted</mark>, <kbd>Ctrl</kbd>+<kbd>F</kbd>, <abbr title="Table of Contents">TOC</abbr>, H<sub>2</sub>O, 2<sup>10</sup>, <small>note</small>, <ins>inserted</ins>, <u>underlined</u>, <time datetime="2026-12-26">2026-12-26</time>, and <ruby>漢<rp>(</rp><rt>かん</rt><rp>)</rp></ruby>.

<dl>
  <dt>Local-First</dt>
  <dd>All rendering runs locally with no outbound network requests.</dd>
</dl>

<details open>
  <summary>Scoped CSS Card Grid (click to collapse)</summary>
  <style>
    .showcase-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin-top: 8px;
    }
    .showcase-card {
      border: 1px solid #475569;
      border-radius: 8px;
      padding: 10px 12px;
      background-color: rgba(56, 189, 248, 0.08);
    }
  </style>
  <div class="showcase-grid">
    <div class="showcase-card"><strong>CSS Isolation</strong><br>Rules are scoped to <code>.markdown-content</code>.</div>
    <div class="showcase-card"><strong>Zero XSS</strong><br>Scripts, event handlers &amp; <code>@import</code> are stripped.</div>
  </div>
</details>

<figure>
  <img src="./assets/lumark-architecture.svg" alt="Lumark Architecture Pipeline" />
  <figcaption>Figure 1: Local SVG asset resolved relative to this document.</figcaption>
</figure>

Native MathML:

<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">
  <mrow>
    <msup><mi>e</mi><mrow><mi>i</mi><mi>&#x03C0;</mi></mrow></msup>
    <mo>+</mo><mn>1</mn><mo>=</mo><mn>0</mn>
  </mrow>
</math>

---

## 9. Links & Local Assets

- Local SVG image (bundled): ![Lumark Architecture](./assets/lumark-architecture.svg "Lumark Architecture")
- Missing local asset placeholder: ![Missing Example](./assets/does-not-exist.png)
- Relative Markdown link: [Explore Golden Fixtures](./golden/gfm-extensions.md)
- External link: [Wails v3 Documentation](https://v3.wails.io/)
- Email link: [Contact](mailto:support@lumark.local)
- In-document anchor: [Back to Top](#lumark-complete-showcase--all-supported-content-types)

---

## 10. Multilingual & Bidirectional (RTL / LTR) Content

### فارسی (Persian RTL)

لومارک یک نمایشگر آفلاین مارک‌داون است که از متون فارسی راست‌به‌چپ، نیم‌فاصله (مانند «می‌شود» و «کتاب‌ها»)، اعداد فارسی (۱۲۳۴۵۶۷۸۹۰) و ترکیب طبیعی اصطلاحات فنی انگلیسی نظیر `MarkdownViewer` و `Wails v3` پشتیبانی می‌کند.

فرمول هم‌ارزی جرم و انرژی در دل متن فارسی به صورت چپ‌به‌راست باقی می‌ماند: $E = mc^2$.

### العربية (Arabic RTL مع التشكيل)

يَدْعَمُ النِّظامُ النُّصوصَ العَرَبِيَّةَ مَعَ الحَرَكاتِ وَالتَّنْوِينِ وَعَلاماتِ التَّرْقِيمِ العَرَبِيَّةِ (،؛؟) بِوُضُوحٍ تامٍّ مَعَ عَزْلِ المَقاطِعِ البَرْمَجِيَّةِ مِثْلَ `rehype-sanitize` بِاتِّجاهٍ مِنَ اليَسارِ إِلى اليَمِينِ.

### Explicit `dir` Attribute Overrides

<p dir="rtl">This English paragraph is explicitly forced to <code>dir="rtl"</code>.</p>

<p dir="ltr">این پاراگراف فارسی صریحاً با ویژگی <code>dir="ltr"</code> به چپ تراز شده است.</p>

---

[^1]: GFM footnote reference rendered with automatic backlink.
[^meta]: Named footnote with **formatting**, `inline code`, and a [link to CommonMark](https://spec.commonmark.org/).
