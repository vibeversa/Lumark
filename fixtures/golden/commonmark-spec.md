# CommonMark Baseline Specification Fixture

Comprehensive golden fixture covering core CommonMark syntax elements supported by Lumark: ATX & Setext headings, paragraphs, soft/hard line breaks, emphasis, inline code, backslash escapes, HTML entities, indented & fenced code blocks, blockquotes, lists (tight, loose, mixed, nested), horizontal rules, links, reference links, and images.

---

## 1. Headings (ATX and Setext)

ATX headings use 1 to 6 `#` characters:

### Level 3 Heading (ATX)
#### Level 4 Heading (ATX)
##### Level 5 Heading (ATX)
###### Level 6 Heading (ATX)

Setext Level 1 Example
======================

Setext Level 2 Example
----------------------

---

## 2. Typography, Line Breaks, and Emphasis

Paragraphs in CommonMark are separated by one or more blank lines. Consecutive lines
within a paragraph are treated as soft line breaks unless ended by two spaces or a backslash.

Hard line break with two trailing spaces:  
This line begins immediately below the previous line.

Hard line break with trailing backslash:\
This line also begins immediately below the previous line.

Emphasis variants: *italic with asterisks*, _italic with underscores_, **bold with double asterisks**, __bold with double underscores__, and ***bold italic combined***.

Inline code spans: `code snippets` retain literal characters. Code spans containing backticks use double backticks: `` `nested backtick` ``.

---

## 3. Backslash Escapes and HTML Entities

Escaped ASCII punctuation renders literally: \*not italic\*, \_not italic\_, \# not a heading, \[not a link\](https://example.com), \`not code\`, \\ backslash.

Named and numeric HTML entities:
- Copyright & trademark: &copy; 2026 Lumark &trade; &reg;
- Dashes & ellipsis: en&ndash;dash, em&mdash;dash, ellipsis&hellip;
- Arrows & math symbols: &larr; &rarr; &harr; &le; &ge; &ne; &times; &divide; &plusmn;
- Numeric decimal & hex: &#169; &#x2605; &#x2713; &#8364;

---

## 4. Blockquotes

> Single-level blockquote with **bold**, *italic*, and `inline code`.
>
> Second paragraph inside the same outer blockquote.
>
> > Nested blockquote level 2.
> >
> > > Nested blockquote level 3.
>
> Returning to the outer blockquote with a [link to Section 2](#2-typography-line-breaks-and-emphasis).

---

## 5. Ordered, Unordered, Mixed, and Loose Lists

### Unordered (Tight)
* Item Alpha
* Item Beta
  * Sub-item Beta-1
  * Sub-item Beta-2
    * Deep item Beta-2a
* Item Gamma with a [Local Reference](#2-typography-line-breaks-and-emphasis)

### Ordered (Tight, Custom Start Number)
1. First step: Initialize workspace.
2. Second step: Load Markdown document into AST.
3. Third step: Render sanitized DOM components.
   1. Sub-step A: Attach unique anchor IDs.
   2. Sub-step B: Highlight fenced code blocks.

5. Continued list starting at 5.
6. Sixth item.

### Loose List (Multi-Paragraph Items with Nested Blocks)

- First loose item with an introductory paragraph.

  Second paragraph inside the first item, plus an embedded blockquote:

  > Embedded note inside a list item.

- Second loose item containing an indented code snippet:

      indented code block inside list item

### Mixed Ordered Inside Unordered
- Prepare environment
  1. Check Go version
  2. Check Node version
- Run tests

---

## 6. Indented Code Block

Four leading spaces create an indented code block:

    package main

    func hello() string {
        return "Hello from an indented code block"
    }

---

## 7. Horizontal Rules

Three or more hyphens, asterisks, or underscores on a line create a thematic break:

---

***

___

---

## 8. Links, Reference Links, and Images

- Inline link with title: [CommonMark Official Specification](https://spec.commonmark.org/ "CommonMark Spec")
- Internal anchor link: [Jump to Blockquotes](#4-blockquotes)
- Angle-bracket autolink: <https://commonmark.org/>
- Reference-style link: [Wails v3 Docs][wails-docs]
- Collapsed reference link: [Lumark][]
- Local image with alt and title: ![Local Architecture](./assets/arch.svg "Lumark Architecture Diagram")
- Reference-style image: ![Architecture Diagram][arch-img]

[wails-docs]: https://v3.wails.io/ "Wails v3 Official Documentation"
[Lumark]: #commonmark-baseline-specification-fixture
[arch-img]: ./assets/arch.svg "Reference Architecture Asset"
