# Changelog

All notable user-visible changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.1.0] - 2026-12-26

Initial public release of Lumark, an offline-first, cross-platform desktop Markdown reader with first-class bidirectional (RTL/LTR) support.

### Added
- **Desktop Application & File Integration:**
  - Native Windows, macOS, and Linux desktop application built with Go and Wails v3.
  - Multi-document tabs with session restoration on startup and duplicate-file focusing.
  - Single-instance window routing for files opened from the OS or command line.
  - System file picker dialog, drag-and-drop opening, and `.md`/`.markdown` file associations.
  - Recent files menu and list (up to 20 files), system tray icon, and global keyboard shortcuts (`Ctrl/Cmd+O`, `T`, `N`, `W`, `H`, `R`, `,`, `F`, `L`, `P`, `=`, `-`, `0`, `F3`, `Esc`).
  - Live document reload when files change on disk.
- **Markdown Rendering:**
  - CommonMark and GitHub Flavored Markdown (tables, strikethrough, task lists, autolinks).
  - Syntax-highlighted code blocks via Shiki with light/dark themes and a copy button.
  - Offline LaTeX math rendering via KaTeX with bundled local WOFF2 fonts and per-unit currency handling.
  - Mermaid diagram rendering with isolated error fallbacks.
  - Scoped local image loading relative to the open document, with missing-image fallbacks.
  - Stable heading anchor links and copy source Markdown button in the viewer toolbar.
  - Sanitization of HTML, CSS, and SVG content for safe local rendering with no external network requests or telemetry.
- **Bidirectional (RTL/LTR) Support:**
  - Automatic block-level direction detection for Persian, Arabic, and Hebrew, including dominance-based detection for mixed-language paragraphs.
  - Respect for explicit HTML `dir` attributes, scoped CSS direction rules, and user direction preferences.
  - Table column alignment and `<bdi>` isolation for mixed-direction table cells.
  - Non-prose LTR isolation so code blocks, math formulas, and diagrams remain left-to-right.
  - RTL-aware search bar layout and input direction.
- **Reading Experience & Preferences:**
  - Interactive Table of Contents sidebar with active heading tracking.
  - In-document search with cross-node matching, match counter, case sensitivity toggle, and CSS Custom Highlight API highlighting.
  - Viewport zoom controls (50%–250%) and print styling.
  - Light, Dark, and System themes.
  - Wider responsive reading column with a configurable reading width preference.
  - Persistent local settings (`settings.json`) with atomic writes and schema recovery.
- **Packaging & Distribution:**
  - Lowercase release asset naming (e.g. `lumark_0.1.0_windows_amd64_setup.exe`).
  - Windows NSIS installer (`.exe`) with file association icons and registry integration.
  - macOS Universal disk image (`.dmg`) and portable `.zip` bundle.
  - Linux `.deb`, `.AppImage`, `.rpm`, and portable `.tar.gz` packages with `SHA256SUMS.txt` checksums.

[0.1.0]: https://github.com/vibeversa/Lumark/releases/tag/v0.1.0
