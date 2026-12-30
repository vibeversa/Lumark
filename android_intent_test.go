package main

import "testing"

func TestIsSupportedMarkdownExtension(t *testing.T) {
	tests := []struct {
		name string
		want bool
	}{
		{"README.md", true},
		{"notes.markdown", true},
		{"UPPER.MD", true},
		{"Mixed.MarkDown", true},
		{"my notes (2).md", true},
		{"یادداشت من.md", true},
		{"archive.tar.md", true},
		{"notes.txt", false},
		{"report.pdf", false},
		{"image.png", false},
		{"README", false},
		{"", false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := isSupportedMarkdownExtension(tc.name); got != tc.want {
				t.Errorf("isSupportedMarkdownExtension(%q) = %v, want %v", tc.name, got, tc.want)
			}
		})
	}
}

func TestShouldAcceptAndroidDocument(t *testing.T) {
	tests := []struct {
		name        string
		mimeType    string
		displayName string
		uriPath     string
		want        bool
	}{
		{"text/markdown no ext", "text/markdown", "document", "/document/123", true},
		{"text/markdown charset", "text/markdown; charset=utf-8", "doc", "/doc/1", true},
		{"text/x-markdown", "text/x-markdown", "doc", "/doc/1", true},
		{"text/plain with md name", "text/plain", "notes.md", "/document/456", true},
		{"text/plain with markdown uri", "text/plain", "file", "/storage/emulated/0/Download/a.markdown", true},
		{"text/plain with txt rejected", "text/plain", "notes.txt", "/document/notes.txt", false},
		{"octet-stream with md", "application/octet-stream", "guide.MD", "/doc/9", true},
		{"octet-stream with unicode md", "application/octet-stream", "یادداشت.md", "/doc/10", true},
		{"octet-stream with bin rejected", "application/octet-stream", "data.bin", "/doc/data.bin", false},
		{"empty mime with md", "", "hello world.md", "/hello world.md", true},
		{"empty mime with pdf rejected", "", "book.pdf", "/book.pdf", false},
		{"wildcard mime with markdown", "*/*", "spec.markdown", "/doc/11", true},
		{"image png rejected even with md name", "image/png", "fake.md", "/fake.md", false},
		{"pdf rejected", "application/pdf", "doc.pdf", "/doc.pdf", false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := shouldAcceptAndroidDocument(tc.mimeType, tc.displayName, tc.uriPath)
			if got != tc.want {
				t.Errorf("shouldAcceptAndroidDocument(%q, %q, %q) = %v, want %v",
					tc.mimeType, tc.displayName, tc.uriPath, got, tc.want)
			}
		})
	}
}

func TestSanitizeIntentFilename(t *testing.T) {
	tests := []struct {
		raw  string
		want string
	}{
		{"notes.md", "notes.md"},
		{"my notes (2).markdown", "my notes (2).markdown"},
		{"یادداشت من.md", "یادداشت من.md"},
		{"日本語メモ.md", "日本語メモ.md"},
		{"../../etc/passwd.md", "passwd.md"},
		{`folder\sub\doc.md`, "doc.md"},
		{"/storage/emulated/0/Download/file.md", "file.md"},
		{"bad\x00name.md", "badname.md"},
		{"..", "document.md"},
		{".", "document.md"},
		{"   ", "document.md"},
		{"", "document.md"},
	}
	for _, tc := range tests {
		t.Run(tc.raw, func(t *testing.T) {
			if got := sanitizeIntentFilename(tc.raw); got != tc.want {
				t.Errorf("sanitizeIntentFilename(%q) = %q, want %q", tc.raw, got, tc.want)
			}
		})
	}
}
