// SPDX-License-Identifier: GPL-3.0-only

package db

import "strings"

const whitespace = " \t\r\n"

// orderByStopKeywords end an ORDER BY clause when more of the statement follows.
var orderByStopKeywords = []string{"for", "limit", "offset", "fetch", "union", "intersect", "except"}

// StripTrailingOrderBy returns sql ready to wrap in COUNT(*): a SELECT with its
// own top-level ORDER BY removed. Ordering never changes how many rows there
// are, but it makes the database sort every row first, and SQL Server rejects
// it outright inside a derived table. Anything it cannot analyze comes back
// unchanged (minus a trailing semicolon), so counting stays correct.
func StripTrailingOrderBy(sql string) string {
	trimmed := strings.TrimRight(strings.TrimSpace(sql), ";")

	tokens, err := Tokenize("", trimmed)
	if err != nil {
		return trimmed
	}
	stmts := SplitTokens(tokens)
	if len(stmts) != 1 || FirstKeyword(stmts[0]) != "select" {
		return trimmed
	}
	start, end, ok := topLevelOrderBySpan(stmts[0])
	if !ok {
		return trimmed
	}
	before := strings.TrimRight(trimmed[:start], whitespace)
	after := strings.TrimLeft(trimmed[end:], whitespace)
	return strings.TrimSpace(before + " " + after)
}

// topLevelOrderBySpan returns the byte span of the statement's own ORDER BY
// clause. An ORDER BY inside parentheses (a window's OVER (...), a subquery) is
// not the statement's and is left alone.
func topLevelOrderBySpan(stmt []Token) (start, end int, ok bool) {
	for i := 0; i+1 < len(stmt); i++ {
		t := stmt[i]
		if t.Kind == TokenKeyword && t.Depth == 0 && t.Text == "order" &&
			stmt[i+1].Kind == TokenKeyword && stmt[i+1].Text == "by" {
			return ClauseSpanAfterTopLevel(stmt, "order", orderByStopKeywords...)
		}
	}
	return 0, 0, false
}
