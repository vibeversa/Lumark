<p align="center">
  <img src="build/icons-src/appicon.svg" alt="Lumark logo" width="88" height="88">
</p>

# Lumark

**A fast, cross-platform desktop Markdown reader with offline rendering and first-class right-to-left support.**

[![Latest Release](https://img.shields.io/github/v/release/vibeversa/Lumark)](https://github.com/vibeversa/Lumark/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Linux Build](https://github.com/vibeversa/Lumark/actions/workflows/linux-build.yml/badge.svg)](https://github.com/vibeversa/Lumark/actions/workflows/linux-build.yml)
[![macOS Build](https://github.com/vibeversa/Lumark/actions/workflows/macos-build.yml/badge.svg)](https://github.com/vibeversa/Lumark/actions/workflows/macos-build.yml)
[![Windows Build](https://github.com/vibeversa/Lumark/actions/workflows/windows-build.yml/badge.svg)](https://github.com/vibeversa/Lumark/actions/workflows/windows-build.yml)

Lumark is a dedicated desktop application for reading Markdown files as richly formatted documents. It works locally, integrates with the operating system, and is designed to handle mixed left-to-right and right-to-left content without compromising code, formulas, or diagrams.

![Lumark Application Screenshot](docs/screenshots/lumark-main-window.png)

## Highlights

- **Rich Markdown rendering:** CommonMark, GitHub Flavored Markdown, tables, task lists, KaTeX math, Shiki syntax highlighting, and Mermaid diagrams.
- **First-class RTL support:** Automatic text-direction detection for Persian, Arabic, and Hebrew, while code, formulas, and diagrams remain left-to-right.
- **Offline-first and privacy-focused:** Local document rendering with no analytics or telemetry; HTML, CSS, and SVG content is sanitized.
- **Native desktop integration:** `.md` and `.markdown` file associations, command-line file opening, single-instance routing, multi-document tabs with session restore, recent files, and live reload on file changes.
- **Reading tools:** Table of Contents sidebar, in-document search, Light/Dark/System themes, configurable reading width, zoom controls (50%–250%), copy source Markdown button, and print styling.

> **RTL example:** لومارک به‌صورت خودکار جهت متن فارسی و عربی را تشخیص می‌دهد، در حالی که کدهایی مانند `const value = 42;` و فرمول‌های ریاضی همچنان چپ‌به‌راست نمایش داده می‌شوند.

## Download

Download the latest installer or portable package from the [GitHub Releases](https://github.com/vibeversa/Lumark/releases/latest) page.

| Platform | Package | Architecture |
|---|---|---|
| Windows | NSIS installer (`.exe`) — recommended for direct download | x64 |
| Windows | MSIX package (`.msix`) — unsigned Microsoft Store package | x64 |
| macOS | Disk image (`.dmg`) or portable archive (`.zip`) | Universal (Apple Silicon and Intel) |
| Debian / Ubuntu | `.deb` or `.AppImage` | x64 |
| Fedora / RHEL / Rocky Linux* | `.rpm` | x64 |
| Linux (portable) | `.tar.gz` | x64 |

*\*The `.rpm` package metadata declares optional GTK4/WebKitGTK 6.0 or GTK3/WebKit2GTK 4.1 dependencies (`(gtk4 or gtk3)` and `(webkitgtk6.0 or webkit2gtk4.1)`), but runtime compatibility has not yet been verified on Fedora, RHEL, or Rocky Linux.*

### Installation Notes

- **Windows:** Release builds are currently unsigned. Windows SmartScreen may require selecting **More info → Run anyway**.
- **macOS:** Builds are currently unsigned without an Apple Developer ID. Right-click `Lumark.app` in Finder and choose **Open**. If macOS shows an *"app is damaged"* warning, verify the checksum first and then run:
  ```bash
  xattr -dr com.apple.quarantine /Applications/Lumark.app
  ```
- **Linux AppImage (FUSE 2):** On Ubuntu 24.04+, install `libfuse2t64` (`sudo apt install libfuse2t64`). On Ubuntu 22.04 and older, install `libfuse2` (`sudo apt install libfuse2`).
- **Checksum verification:** Download `SHA256SUMS.txt` into the same directory as your package and verify it:
  - **Linux:**
    ```bash
    sha256sum -c SHA256SUMS.txt --ignore-missing
    ```
  - **macOS:**
    ```bash
    shasum -a 256 <file>
    ```
  - **Windows (PowerShell):**
    ```powershell
    Get-FileHash <file> -Algorithm SHA256
    ```

## Usage

Open a Markdown file by double-clicking an associated file, dragging it into Lumark, or using the Open File action.

You can also open files from the command line:

```bash
lumark document.md
lumark docs/intro.md docs/spec.md
```

When Lumark is already running, additional files are routed to the existing instance as new tabs.

### Keyboard Shortcuts

| Action | Windows / Linux | macOS |
|---|---|---|
| Open file / new tab | `Ctrl+O`, `Ctrl+T`, or `Ctrl+N` | `Cmd+O`, `Cmd+T`, or `Cmd+N` |
| Close active tab | `Ctrl+W` | `Cmd+W` |
| Home | `Ctrl+H` | `Cmd+H` |
| Recent files | `Ctrl+R` | `Cmd+R` |
| Settings / Preferences | `Ctrl+,` | `Cmd+,` |
| Find in document | `Ctrl+F` | `Cmd+F` |
| Next / previous search match | `Enter` or `F3` / `Shift+Enter` or `Shift+F3` | `Enter` or `F3` / `Shift+Enter` or `Shift+F3` |
| Toggle Table of Contents | `Ctrl+L` or `Alt+T` | `Cmd+L` or `Alt+T` |
| Zoom in / out / reset | `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | `Cmd+=` / `Cmd+-` / `Cmd+0` |
| Print | `Ctrl+P` | `Cmd+P` |
| Exit focus mode | `Esc` | `Esc` |

## Privacy and Security

Lumark follows a local-first model: document rendering does not require remote services, and the application does not include analytics, telemetry, or crash reporting. Document content is processed through sanitization filters to reduce the risk of unsafe HTML, CSS, and SVG content.

See the [Security and Privacy Specification](docs/security.md) and [Security Policy](SECURITY.md) for details.

## Build from Source

See [CONTRIBUTING.md](CONTRIBUTING.md#development-environment-setup) for prerequisites, development commands, tests, and packaging instructions.

## Project Documentation

- [Architecture Overview](docs/architecture/OVERVIEW.md)
- [Platform Support Matrix](docs/architecture/PLATFORM-SUPPORT.md)
- [Markdown Compatibility Contract](docs/markdown-support.md)
- [Packaging and OS Integration](docs/packaging.md)
- [Security and Privacy Specification](docs/security.md)

## Contributing

Bug reports, suggestions, and contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) before contributing.

## Security Reports

Please use [GitHub Security Advisories](https://github.com/vibeversa/Lumark/security/advisories/new) for private vulnerability reports. See [SECURITY.md](SECURITY.md) for the disclosure policy.

## Code signing policy

Free code signing provided by SignPath.io, certificate by SignPath Foundation

### Team roles

Lumark is currently maintained by a single project maintainer.

- **Authors:** The project maintainer, responsible for source code, development, and release builds.
- **Reviewers:** The project maintainer is responsible for reviewing contributions from non-committers before merging.
- **Approvers:** The project maintainer, responsible for reviewing and manually approving every code-signing request.

All project roles are currently assigned to the sole maintainer.

### Privacy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

See the [Security and Privacy Specification](docs/security.md) for details about Lumark's privacy and security practices.

## License

Distributed under the [MIT License](LICENSE).

## Acknowledgments

Lumark is built with open-source projects including [Wails](https://wails.io/), [React](https://react.dev/), [Vite](https://vitejs.dev/), [KaTeX](https://katex.org/), [Mermaid](https://mermaid.js.org/), and [Shiki](https://shiki.style/).

