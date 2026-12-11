// SPDX-License-Identifier: GPL-3.0-only

package utils

import "testing"

func TestFetchBatchRowsDefaultsAndClamps(t *testing.T) {
	cases := []struct {
		name string
		in   int
		want int
	}{
		{"unset (older config)", 0, DefaultFetchBatchSize},
		{"negative", -5, DefaultFetchBatchSize},
		{"below the floor", 1, MinFetchBatchSize},
		{"inside the range", 750, 750},
		{"above the ceiling", 1_000_000, MaxFetchBatchSize},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := (Preferences{FetchBatchSize: tc.in}).FetchBatchRows(); got != tc.want {
				t.Fatalf("FetchBatchRows(%d) = %d, want %d", tc.in, got, tc.want)
			}
		})
	}
}
