// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"testing"

	"zentro/internal/utils"
)

func TestFeedbackPromptSnoozesOnce(t *testing.T) {
	var prefs utils.Preferences
	s := NewFeedbackService(
		func() utils.Preferences { return prefs },
		func(p utils.Preferences) error { prefs = p; return nil },
		func() string { return "" },
	)
	launchUntilPrompt := func() int {
		for i := 1; i <= 20; i++ {
			s.RecordLaunch()
			if s.ShouldPrompt() {
				return i
			}
		}
		return -1
	}

	if got := launchUntilPrompt(); got != feedbackPromptAfterLaunches {
		t.Fatalf("first prompt after %d launches, want %d", got, feedbackPromptAfterLaunches)
	}
	_ = s.MarkPrompted()
	_ = s.Snooze()
	if got := launchUntilPrompt(); got != feedbackSnoozeLaunches {
		t.Fatalf("prompt returned after %d launches, want %d", got, feedbackSnoozeLaunches)
	}
	_ = s.MarkPrompted()
	_ = s.Snooze()
	if got := launchUntilPrompt(); got != -1 {
		t.Fatalf("prompt returned after a second Not now (launch %d)", got)
	}
}
