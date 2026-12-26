# Golden Fixture: Links and Local Assets

This document serves as the golden integration fixture for validating local asset resolution, missing image fallbacks, external link delegation, reference links, and security boundaries (PRD FR-ASSET-001..004, FR-LINK-001, Section 8.1).

## 1. Relative Local Images (FR-ASSET-001)

Real local SVG assets bundled in `fixtures/golden/assets/` so they render cleanly offline when opened in Lumark:

- Standard local image: ![Architecture Diagram](./assets/arch.svg "Architecture")
- Path with spaces: ![Asset With Spaces](<./assets/spaces in name.svg> "Spaces in Path")
- Path with Persian Unicode characters: ![نمودار معماری](<./assets/تصویر فارسی.svg> "Persian Image")
- Linked image (image wrapped in link): [![Architecture Diagram](./assets/arch.svg)](https://v3.wails.io/)
- Reference-style image: ![Architecture Diagram][ref-arch]

## 2. Missing Assets & Error Placeholders (AC 2)

- Missing relative image: ![Missing Diagram](./images/missing-diagram.png "Missing Item")
- Missing deep asset: ![Nonexistent](./does-not-exist.jpg)

## 3. Remote Assets Blocked by Default (FR-ASSET-004)

- Remote HTTPS image: ![Remote CDN](https://cdn.example.com/analytics.png)
- Remote HTTP image: ![Insecure HTTP](http://insecure.org/tracker.gif)
- Protocol-relative image: ![Protocol Relative](//cdn.example.com/asset.png)

## 4. In-Document Anchor Links

- Jump to top: [Top Heading](#golden-fixture-links-and-local-assets)
- Jump to local images: [Relative Local Images](#1-relative-local-images-fr-asset-001)
- Jump to security guards: [Dangerous Links & Path Traversal Guards](#7-dangerous-links--path-traversal-guards-prd-section-81-ac-3-ac-6)

## 5. Local Markdown Document Links (FR-ASSET-002, AC 4)

- Link to sibling document: [CommonMark Fixture](./commonmark-spec.md)
- Link to parent showcase: [Complete Showcase](../showcase-complete.md)
- Link with anchor fragment: [GFM Footnotes](./gfm-extensions.md#5-footnotes)
- Link with `.markdown` extension: [Guide](./guide.markdown#summary)
- Link with `.mdown` extension: [Quick Reference](./reference.mdown)
- Link with `.mkd` extension: [Specification](./spec.mkd)

## 6. External Web Hyperlinks (FR-LINK-001, AC 5)

- External HTTPS website: [Wails Project](https://v3.wails.io)
- External HTTP website: [Legacy Site](http://example.org)
- External Email Link: [Contact Support](mailto:support@markdown-viewer.local)
- Reference-style external link: [CommonMark Spec][ref-cm]

## 7. Dangerous Links & Path Traversal Guards (PRD Section 8.1, AC 3, AC 6)

- XSS JavaScript scheme: [Execute Script](javascript:alert(document.cookie))
- Data URI scheme: [Data Payload](data:text/html,<script>alert(1)</script>)
- VBScript scheme: [VBScript Payload](vbscript:msgbox(1))
- Direct local filesystem scheme: [System Passwd](file:///etc/passwd)
- Unknown custom protocol: [Custom App](customapp://launch)
- Path traversal image: ![Secret Trap](../../../../etc/shadow)
- Absolute Unix image path: ![Absolute Path](/etc/passwd)

[ref-arch]: ./assets/arch.svg "Referenced Architecture SVG"
[ref-cm]: https://spec.commonmark.org/ "CommonMark Specification"
