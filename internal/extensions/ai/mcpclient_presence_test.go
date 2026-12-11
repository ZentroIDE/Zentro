// SPDX-License-Identifier: GPL-3.0-only

package ai

import (
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func TestClaudeCodeIsConfiguredWhenUserScopeNamesZentro(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	lookPath := func(string) (string, error) { return "claude", nil }
	client := claudeCodeClient{lookPath: lookPath}
	if client.Presence().Configured {
		t.Fatal("configured with no ~/.claude.json")
	}
	body := `{"mcpServers":{"zentro":{"type":"http","url":"http://127.0.0.1:55884/mcp"}}}`
	if err := os.WriteFile(filepath.Join(home, ".claude.json"), []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	if !client.Presence().Configured {
		t.Fatal("an entry in ~/.claude.json was not seen")
	}
}

func TestClaudeDesktopIsFoundBeforeItsConfigFileExists(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("uses %APPDATA%")
	}
	appData := t.TempDir()
	t.Setenv("APPDATA", appData)
	t.Setenv("LOCALAPPDATA", t.TempDir())
	if locateClaudeDesktop().Found {
		t.Fatal("found with no Claude folder")
	}
	if err := os.MkdirAll(filepath.Join(appData, "Claude"), 0o700); err != nil {
		t.Fatal(err)
	}
	if !locateClaudeDesktop().Found {
		t.Fatal("a Claude folder without a config file was not found")
	}
	if _, err := ConfigureClaudeDesktop("http://127.0.0.1:47391/mcp", "tok"); err != nil {
		t.Fatal(err)
	}
	if !ClaudeDesktopConfigured() {
		t.Fatal("the config was not written")
	}
}
