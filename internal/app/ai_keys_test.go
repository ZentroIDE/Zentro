// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"testing"

	"github.com/zalando/go-keyring"

	"zentro/internal/extensions/ai"
)

func TestAIKeyIsSharedUnlessProjectKeepsItsOwn(t *testing.T) {
	keyring.MockInit()
	const host = "api.deepseek.com"
	shared := ProjectAISettings{}
	own := ProjectAISettings{OwnKey: true}

	if err := saveKeyForTest(aiKeyScope(shared, "a"), host, "shared-key"); err != nil {
		t.Fatal(err)
	}
	for _, project := range []string{"a", "b"} {
		if got, _ := loadAIKey(shared, project, host); got != "shared-key" {
			t.Fatalf("project %s: got %q, want the shared key", project, got)
		}
	}
	if got, _ := loadAIKey(own, "b", host); got != "" {
		t.Fatalf("own-key project must not see the shared key, got %q", got)
	}

	if err := saveKeyForTest(aiKeyScope(own, "b"), host, "b-key"); err != nil {
		t.Fatal(err)
	}
	if got, _ := loadAIKey(own, "b", host); got != "b-key" {
		t.Fatalf("got %q, want b-key", got)
	}
	if got, _ := loadAIKey(shared, "a", host); got != "shared-key" {
		t.Fatalf("other projects keep the shared key, got %q", got)
	}

	if err := deleteAIKey(shared, "a", host); err != nil {
		t.Fatal(err)
	}
	if got, _ := loadAIKey(shared, "c", host); got != "" {
		t.Fatalf("shared key should be gone, got %q", got)
	}
	if got, _ := loadAIKey(own, "b", host); got != "b-key" {
		t.Fatalf("own key survives clearing the shared one, got %q", got)
	}
}

func TestNewProjectStartsFromTheSharedProvider(t *testing.T) {
	file := aiSettingsFile{Projects: map[string]ProjectAISettings{}}
	file.setProject("a", ProjectAISettings{
		Enabled: true, AutoApprove: true, BaseURL: "https://api.deepseek.com", Model: "m1", AllowCloud: true,
	})
	got := file.effective("b")
	if got.BaseURL != "https://api.deepseek.com" || got.Model != "m1" || !got.AllowCloud {
		t.Fatalf("provider not shared: %+v", got)
	}
	if got.Enabled || got.AutoApprove {
		t.Fatalf("safety switches must not be shared: %+v", got)
	}
}

func saveKeyForTest(scope, host, secret string) error {
	return ai.SaveProviderKey(scope, host, secret)
}
