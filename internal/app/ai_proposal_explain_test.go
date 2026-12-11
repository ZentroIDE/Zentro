// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"encoding/json"
	"strings"
	"testing"

	"zentro/internal/db"
)

func TestAnUpdateWithWhereIsNotReportedAsADrop(t *testing.T) {
	risk := db.AnalyzeSQLRisk("update t set a = $1 where id = $2")
	if got := destructiveDetail(risk); strings.Contains(got, "Drops") {
		t.Fatalf("an UPDATE reads as a drop: %q", got)
	}
	if got := proposalRiskLevel(risk.Statements[0]); got != "caution" {
		t.Fatalf("UPDATE with WHERE is %q, want caution", got)
	}
	if got := proposalRiskLevel(db.AnalyzeSQLRisk("update t set a = 1").Statements[0]); got != "danger" {
		t.Fatalf("UPDATE with no WHERE is %q, want danger", got)
	}
}

func TestProposalParamsMustBeRealAndComplete(t *testing.T) {
	const sql = "update t set a = $1 where id = $2"
	tokens, err := db.Tokenize("", sql)
	if err != nil {
		t.Fatal(err)
	}
	raw := func(values ...string) []json.RawMessage {
		out := make([]json.RawMessage, len(values))
		for i, v := range values {
			out[i] = json.RawMessage(v)
		}
		return out
	}
	if err := checkProposalParams(sql, tokens, raw(`"x"`, `7`)); err != nil {
		t.Fatalf("complete params refused: %v", err)
	}
	for name, params := range map[string][]json.RawMessage{
		"missing": nil, "short": raw(`"x"`), "null": raw(`"x"`, `null`),
	} {
		if err := checkProposalParams(sql, tokens, params); err == nil {
			t.Fatalf("%s params were accepted", name)
		}
	}
}

func TestOnlyRealProposalStatesAreAccepted(t *testing.T) {
	if isProposalState("all") || isProposalState("done") || !isProposalState("expired") {
		t.Fatal("state names are wrong")
	}
}
