<p align="center">
  <img src="build/icons-src/appicon.svg" alt="Lumark logo" width="88" height="88">
</p>

# Lumark 📖

**A fast, cross-platform desktop Markdown reader with offline rendering and first-class right-to-left support.**

[![Latest Release](https://img.shields.io/github/v/release/YahyaFazeli/Lumark)](https://github.com/YahyaFazeli/Lumark/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Linux Build](https://github.com/YahyaFazeli/Lumark/actions/workflows/linux-build.yml/badge.svg)](https://github.com/YahyaFazeli/Lumark/actions/workflows/linux-build.yml)
[![macOS Build](https://github.com/YahyaFazeli/Lumark/actions/workflows/macos-build.yml/badge.svg)](https://github.com/YahyaFazeli/Lumark/actions/workflows/macos-build.yml)
[![Windows Build](https://github.com/YahyaFazeli/Lumark/actions/workflows/windows-build.yml/badge.svg)](https://github.com/YahyaFazeli/Lumark/actions/workflows/windows-build.yml)

Lumark is a dedicated desktop application for reading Markdown files as richly formatted documents. It works locally, integrates with the operating system, and is designed to handle mixed left-to-right and right-to-left content without compromising code, formulas, or diagrams.

![Lumark Application Screenshot](docs/screenshots/lumark-main-window.png)

## Highlights ✨

- **Rich Markdown rendering:** CommonMark, GitHub Flavored Markdown, tables, task lists, KaTeX math, Shiki syntax highlighting, and Mermaid diagrams.
- **First-class RTL support:** Automatic text-direction detection for Persian, Arabic, and Hebrew, while code, formulas, and diagrams remain left-to-right.
- **Offline-first and privacy-focused:** Local document rendering with no analytics or telemetry; HTML, CSS, and SVG content is sanitized.
- **Native desktop integration:** `.md` and `.markdown` file associations, command-line file opening, single-instance routing, and multi-document tabs.
- **Reading tools:** Table of Contents sidebar, in-document search, zoom controls, and print styling.

> **RTL example:** لومارک به‌صورت خودکار جهت متن فارسی و عربی را تشخیص می‌دهد، در حالی که کدهایی مانند `const value = 42;` و فرمول‌های ریاضی همچنان چپ‌به‌راست نمایش داده می‌شوند.

## Download ⬇️

Download the latest installer or portable package from the [GitHub Releases](https://github.com/YahyaFazeli/Lumark/releases/latest) page.

| Platform | Package | Architecture |
|---|---|---|
| Windows | NSIS installer (`.exe`) | x64 |
| macOS | Disk image (`.dmg`) or portable archive (`.zip`) | Universal (Apple Silicon and Intel) |
| Debian / Ubuntu | `.deb` or `.AppImage` | x64 |
| Fedora / RHEL | `.rpm` | x64 |
| Linux (portable) | `.tar.gz` | x64 |

### Installation Notes ⚠️

- **Windows:** Release builds are currently unsigned. Windows SmartScreen may require selecting **More info → Run anyway**.
- **macOS:** Builds are currently unsigned without an Apple Developer ID. Gatekeeper may require opening the app through Finder's context menu.
- **Ubuntu 24.04+:** AppImage may require `libfuse2t64` (`sudo apt install libfuse2t64`).

Release assets include `SHA256SUMS.txt` for download verification.

## Usage 📖

Open a Markdown file by double-clicking an associated file, dragging it into Lumark, or using the Open File action.

You can also open files from the command line:

```bash
lumark document.md
lumark docs/intro.md docs/spec.md
```

When Lumark is already running, additional files are routed to the existing instance as new tabs.

### Keyboard Shortcuts ⌨️

| Action | Windows / Linux | macOS |
|---|---|---|
| Find in document | `Ctrl+F` | `Cmd+F` |
| Toggle Table of Contents | `Ctrl+L` or `Alt+T` | `Cmd+L` or `Alt+T` |
| Zoom in / out / reset | `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | `Cmd+=` / `Cmd+-` / `Cmd+0` |
| Close active tab | `Ctrl+W` | `Cmd+W` |
| Print | `Ctrl+P` | `Cmd+P` |

## Privacy and Security 🔒

Lumark follows a local-first model: document rendering does not require remote services, and the application does not include analytics, telemetry, or crash reporting. Document content is processed through sanitization filters to reduce the risk of unsafe HTML, CSS, and SVG content.

See the [Security and Privacy Specification](docs/security.md) and [Security Policy](SECURITY.md) for details.

## Build from Source 🛠️

### Prerequisites 📋

- Go `1.26.0+` (toolchain `1.26.10`)
- Node.js 22.x and npm
- Wails v3 CLI (`v3.0.0-beta.34`)
- Task (go-task) 3.x
- Platform-specific build dependencies (GTK/WebKit on Linux, Xcode Command Line Tools on macOS, and C++ build tools plus NSIS on Windows)

### Development and Test Commands 🧪

```bash
# Install frontend dependencies
cd frontend && npm ci && cd ..

# Run the frontend development environment
npm run dev

# Run tests and validation
go test ./...
npm test
npm run test:security
npm run test:fixtures
npm run test:offline
npm run benchmark
```

### Packaging 📦

```bash
# Debian package
npm run build:deb

# AppImage
npm run build:appimage

# macOS package
task darwin:package APP_NAME=Lumark

# Windows build
wails3 build
```

## Project Documentation 📚

- [Architecture Overview](docs/architecture/OVERVIEW.md)
- [Platform Support Matrix](docs/architecture/PLATFORM-SUPPORT.md)
- [Markdown Compatibility Contract](docs/markdown-support.md)
- [Packaging and OS Integration](docs/packaging.md)
- [Security and Privacy Specification](docs/security.md)
- [Release Acceptance Checklist](docs/release-checklist.md)
- [Product Requirements Document](docs/PRD.md)

## Contributing 🤝

Bug reports, suggestions, and contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) before contributing.

## Security Reports 🛡️

Please use [GitHub Security Advisories](https://github.com/YahyaFazeli/Lumark/security/advisories/new) for private vulnerability reports. See [SECURITY.md](SECURITY.md) for the disclosure policy.

## License 📄

Distributed under the [MIT License](LICENSE).

## Acknowledgments 🙏

Lumark is built with open-source projects including [Wails](https://wails.io/), [React](https://react.dev/), [Vite](https://vitejs.dev/), [KaTeX](https://katex.org/), [Mermaid](https://mermaid.js.org/), and [Shiki](https://shiki.style/).
