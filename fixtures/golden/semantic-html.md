# Safe Semantic HTML, Scoped CSS & MathML Fixture

This golden fixture showcases every **safe allowlisted HTML element**, **scoped `<style>` CSS layout**, **ARIA attribute**, and **MathML** construct permitted by Lumark's `SANITY_HTML_SCHEMA` and `rehypeScopedCss` sanitizer.

---

## 1. Inline Semantic Typography Tags

- Highlighted text: <mark>Important highlighted phrase</mark>
- Keyboard shortcut: Press <kbd>Ctrl</kbd>+<kbd>F</kbd> to search, or <kbd>Ctrl</kbd>+<kbd>L</kbd> to toggle the outline.
- Sample output & variable: Command returned <samp>exit code 0</samp> for path <var>filePath</var>.
- Abbreviation with tooltip: <abbr title="Abstract Syntax Tree">AST</abbr> and <abbr title="Right-to-Left">RTL</abbr>.
- Subscript & superscript: H<sub>2</sub>O and x<sup>2</sup> + y<sup>2</sup> = r<sup>2</sup>.
- Small, inserted, deleted, underlined, strikethrough: <small>Fine print</small>, <ins>added clause</ins>, <del>removed clause</del>, <u>underlined</u>, <s>struck</s>.
- Inline quote, citation, and definition: <q>Read-only by design</q> — <cite>Lumark PRD</cite>, defining <dfn>scoped CSS</dfn>.
- Timestamp: Released on <time datetime="2026-12-26">December 26, 2026</time>.
- Ruby annotation: <ruby>漢字<rp>(</rp><rt>かんじ</rt><rp>)</rp></ruby>.

---

## 2. Definition List (`<dl>`, `<dt>`, `<dd>`)

<dl>
  <dt>CommonMark</dt>
  <dd>The strict, unambiguous specification for core Markdown syntax.</dd>
  <dt>GFM (GitHub Flavored Markdown)</dt>
  <dd>Adds tables, task lists, strikethrough, autolink literals, and footnotes.</dd>
  <dt>rehype-sanitize</dt>
  <dd>AST-level HTML sanitizer enforcing an explicit allowlist before rendering.</dd>
</dl>

---

## 3. Collapsible Sections (`<details>` & `<summary>`)

<details open>
  <summary>Expanded by default — Supported Offline Engines</summary>
  <ul>
    <li><strong>Shiki</strong>: 12 bundled grammars with dual light/dark themes.</li>
    <li><strong>Mermaid</strong>: strict-mode offline SVG diagrams.</li>
    <li><strong>KaTeX</strong>: offline LaTeX &amp; MathML rendering.</li>
  </ul>
</details>

<details>
  <summary>Collapsed by default — Click to expand</summary>
  <p>This paragraph is hidden until the user toggles the summary element.</p>
</details>

---

## 4. Figure and Caption (`<figure>` & `<figcaption>`)

<figure>
  <img src="./assets/arch.svg" alt="Lumark Architecture Flow" />
  <figcaption>Figure 1: Local-first rendering pipeline from Markdown source to sanitized DOM.</figcaption>
</figure>

---

## 5. Semantic HTML Table (`<thead>`, `<tbody>`, `<tfoot>`, `colspan`)

<table>
  <thead>
    <tr>
      <th>Layer</th>
      <th>Technology</th>
      <th>Role</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Host</td>
      <td>Go + Wails v3</td>
      <td>File I/O, IPC, Watcher, Settings</td>
    </tr>
    <tr>
      <td>Renderer</td>
      <td>React 18 + Unified</td>
      <td>AST Pipeline, Bidi, Search, TOC</td>
    </tr>
  </tbody>
  <tfoot>
    <tr>
      <td colspan="3">Zero runtime network dependencies across all layers.</td>
    </tr>
  </tfoot>
</table>

---

## 6. Scoped `<style>` Layout (Flexbox, Grid, Badges & Callouts)

<style>
  .demo-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin: 12px 0;
  }
  .demo-card {
    border: 1px solid #475569;
    border-radius: 8px;
    padding: 12px;
    background-color: rgba(148, 163, 184, 0.08);
  }
  .demo-badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 600;
    color: #0f172a;
    background-color: #38bdf8;
  }
  .demo-callout {
    border-left: 4px solid #34d399;
    padding: 10px 14px;
    border-radius: 6px;
    background-color: rgba(52, 211, 153, 0.08);
    margin: 12px 0;
  }
</style>

<div class="demo-grid" role="region" aria-label="Feature summary cards">
  <div class="demo-card">
    <span class="demo-badge">Offline</span>
    <p>No CDN scripts, remote fonts, or telemetry.</p>
  </div>
  <div class="demo-card">
    <span class="demo-badge">Safe</span>
    <p>AST sanitization and scoped CSS rules.</p>
  </div>
  <div class="demo-card">
    <span class="demo-badge">Bidi</span>
    <p>Auto RTL/LTR detection per block.</p>
  </div>
</div>

<div class="demo-callout" dir="rtl">
  <strong>نکتهٔ طراحی:</strong> استایل‌های درون سند به صورت خودکار به کلاس <code>.markdown-content</code> محدود می‌شوند تا با رابط کاربری برنامه تداخل نداشته باشند.
</div>

---

## 7. Inline MathML (Offline Accessible Math)

Euler's identity rendered directly via allowlisted MathML tags:

<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">
  <mrow>
    <msup><mi>e</mi><mrow><mi>i</mi><mi>&#x03C0;</mi></mrow></msup>
    <mo>+</mo>
    <mn>1</mn>
    <mo>=</mo>
    <mn>0</mn>
  </mrow>
</math>
