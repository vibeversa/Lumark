package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestResolveAndroidConfigDir(t *testing.T) {
	t.Run("creates private markdown-viewer directory", func(t *testing.T) {
		base := t.TempDir()
		got, err := resolveAndroidConfigDir(base)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		want := filepath.Join(base, "markdown-viewer")
		if got != want {
			t.Fatalf("got %q, want %q", got, want)
		}
		info, statErr := os.Stat(got)
		if statErr != nil {
			t.Fatalf("expected directory to exist: %v", statErr)
		}
		if !info.IsDir() {
			t.Fatalf("expected %q to be a directory", got)
		}
	})

	t.Run("rejects empty or whitespace storage path", func(t *testing.T) {
		for _, input := range []string{"", "   \t\n"} {
			if _, err := resolveAndroidConfigDir(input); err == nil {
				t.Fatalf("expected error for input %q, got nil", input)
			}
		}
	})

	t.Run("fails when base path is an existing file", func(t *testing.T) {
		baseFile := filepath.Join(t.TempDir(), "not-a-dir")
		if err := os.WriteFile(baseFile, []byte("x"), 0600); err != nil {
			t.Fatalf("failed to create file: %v", err)
		}
		if _, err := resolveAndroidConfigDir(baseFile); err == nil {
			t.Fatalf("expected error when base path is a file, got nil")
		}
	})
}

func TestInitConfigServices(t *testing.T) {
	t.Run("android initializes both services under provided storage path", func(t *testing.T) {
		base := t.TempDir()
		settingsSvc, recentsSvc := initConfigServices("android", base)
		if settingsSvc == nil {
			t.Fatalf("expected non-nil settings service")
		}
		if recentsSvc == nil {
			t.Fatalf("expected non-nil recents service")
		}

		wantSettings := filepath.Join(base, "markdown-viewer", "settings.json")
		if got := settingsSvc.GetFilePath(); got != wantSettings {
			t.Fatalf("settings path = %q, want %q", got, wantSettings)
		}
		wantRecents := filepath.Join(base, "markdown-viewer", "recent-files.json")
		if got := recentsSvc.GetFilePath(); got != wantRecents {
			t.Fatalf("recents path = %q, want %q", got, wantRecents)
		}

		// Verify settings and recents files were actually persisted
		if _, err := os.Stat(wantSettings); err != nil {
			t.Fatalf("expected settings file to exist: %v", err)
		}
		if _, err := os.Stat(wantRecents); err != nil {
			t.Fatalf("expected recents file to exist: %v", err)
		}
	})

	t.Run("android with empty storage path falls back gracefully without panicking", func(t *testing.T) {
		t.Setenv("XDG_CONFIG_HOME", "")
		t.Setenv("HOME", "")
		settingsSvc, recentsSvc := initConfigServices("android", "")
		if settingsSvc != nil || recentsSvc != nil {
			t.Fatalf("expected nil services when both storage path and UserConfigDir are unavailable")
		}
	})
}
