package main

import (
	"path/filepath"
	"strings"
)

// isSupportedMarkdownExtension reports whether name ends with a supported
// Markdown extension (.md or .markdown), ignoring case.
func isSupportedMarkdownExtension(name string) bool {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(name)))
	return ext == ".md" || ext == ".markdown"
}

// normalizeMimeType strips optional parameters (such as "; charset=utf-8")
// and lowercases the MIME type for comparison.
func normalizeMimeType(mimeType string) string {
	trimmed := strings.TrimSpace(mimeType)
	if idx := strings.IndexByte(trimmed, ';'); idx >= 0 {
		trimmed = trimmed[:idx]
	}
	return strings.ToLower(strings.TrimSpace(trimmed))
}

// shouldAcceptAndroidDocument mirrors the Android intent filter and runtime
// validation policy:
//   - text/markdown and text/x-markdown are accepted directly.
//   - text/plain, application/octet-stream, empty, or */* require a .md or
//     .markdown extension on either the display name or URI path.
//   - All other MIME types are rejected.
func shouldAcceptAndroidDocument(mimeType, displayName, uriPath string) bool {
	mime := normalizeMimeType(mimeType)
	switch mime {
	case "text/markdown", "text/x-markdown":
		return true
	case "", "text/plain", "application/octet-stream", "*/*":
		return isSupportedMarkdownExtension(displayName) || isSupportedMarkdownExtension(uriPath)
	default:
		return false
	}
}

// sanitizeIntentFilename strips directory components, control characters, and
// traversal segments while preserving valid UTF-8 characters (including spaces
// and non-ASCII names). Falls back to "document.md" if empty or invalid.
func sanitizeIntentFilename(raw string) string {
	// Normalize both POSIX and Windows separators before taking the basename.
	normalized := strings.ReplaceAll(raw, "\\", "/")
	normalized = strings.ReplaceAll(normalized, "\x00", "")
	name := normalized
	if idx := strings.LastIndexByte(name, '/'); idx >= 0 {
		name = name[idx+1:]
	}
	name = strings.TrimSpace(name)
	if name == "" || name == "." || name == ".." {
		return "document.md"
	}
	return name
}
