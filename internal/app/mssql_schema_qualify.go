// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"context"
	"sort"
	"strconv"
	"strings"

	dbpkg "zentro/internal/db"
)

// SQL Server has no session-level default schema (see MSSQLDriver.SupportsSessionSchema),
// so a schema picked in the editor cannot be applied with a SET. Instead the
// statement is rewritten: an unqualified table after FROM/JOIN/UPDATE/INTO is
// given the picked schema, but only when that table exists there, so temp
// tables, CTEs and dbo objects keep resolving exactly as the server would.

// mssqlObjectLookup returns the subset of names that exist in schema.
type mssqlObjectLookup func(schema string, names []string) (map[string]bool, error)

// qualifyMSSQLTables returns text with qualifiable table names prefixed by
// schema, or text unchanged when nothing qualifies or the lookup fails.
func qualifyMSSQLTables(text, schema string, lookup mssqlObjectLookup) string {
	tokens, err := dbpkg.Tokenize("mssql", text)
	if err != nil || schema == "" {
		return text
	}
	type candidate struct{ start, end int }
	var found []candidate
	cteNames := map[string]bool{}
	for i, tok := range tokens {
		if isMSSQLIdentifier(tok) && i+2 < len(tokens) && tokens[i+1].Text == "as" && tokens[i+2].Text == "(" {
			cteNames[mssqlIdentifierName(text, tok)] = true
		}
		if i == 0 || !isMSSQLIdentifier(tok) {
			continue
		}
		prev := tokens[i-1]
		if prev.Kind != dbpkg.TokenKeyword && prev.Kind != dbpkg.TokenIdentifier {
			continue
		}
		afterTable := prev.Text == "table" && i >= 2 && tokens[i-2].Text == "truncate"
		if !(afterTable || prev.Text == "from" || prev.Text == "join" || prev.Text == "update" || prev.Text == "into") {
			continue
		}
		if i+1 < len(tokens) {
			next := tokens[i+1].Text
			if next == "." || (next == "(" && prev.Text != "into") {
				continue
			}
		}
		found = append(found, candidate{tok.Start, tok.End})
	}
	if len(found) == 0 {
		return text
	}

	names := map[string]string{}
	for _, c := range found {
		raw := mssqlIdentifierName(text, dbpkg.Token{Start: c.start, End: c.end, Kind: classifyBracket(text[c.start:c.end])})
		if !cteNames[raw] {
			names[strings.ToLower(raw)] = raw
		}
	}
	if len(names) == 0 {
		return text
	}
	list := make([]string, 0, len(names))
	for _, raw := range names {
		list = append(list, raw)
	}
	sort.Strings(list)
	existing, err := lookup(schema, list)
	if err != nil || len(existing) == 0 {
		return text
	}

	prefix := "[" + strings.ReplaceAll(schema, "]", "]]") + "]."
	var b strings.Builder
	last := 0
	for _, c := range found {
		raw := mssqlIdentifierName(text, dbpkg.Token{Start: c.start, End: c.end, Kind: classifyBracket(text[c.start:c.end])})
		if cteNames[raw] || !existing[strings.ToLower(raw)] {
			continue
		}
		b.WriteString(text[last:c.start])
		b.WriteString(prefix)
		last = c.start
	}
	b.WriteString(text[last:])
	return b.String()
}

func classifyBracket(s string) dbpkg.TokenKind {
	if strings.HasPrefix(s, "[") || strings.HasPrefix(s, `"`) {
		return dbpkg.TokenQuotedIdentifier
	}
	return dbpkg.TokenIdentifier
}

func isMSSQLIdentifier(tok dbpkg.Token) bool {
	if tok.Kind == dbpkg.TokenQuotedIdentifier {
		return true
	}
	// Unquoted names the tokenizer files under keywords (e.g. a table called "Orders")
	// are still names here; the caller has already checked the preceding keyword.
	return tok.Kind == dbpkg.TokenIdentifier || tok.Kind == dbpkg.TokenKeyword && !isMSSQLClauseKeyword(tok.Text)
}

func isMSSQLClauseKeyword(word string) bool {
	switch word {
	case "select", "where", "set", "values", "with", "as", "on", "inner", "left", "right", "full",
		"cross", "outer", "group", "order", "having", "union", "top", "distinct", "lateral", "only":
		return true
	}
	return false
}

// mssqlIdentifierName is the name a token spells, without [] or "" quoting.
func mssqlIdentifierName(text string, tok dbpkg.Token) string {
	raw := text[tok.Start:tok.End]
	if tok.Kind != dbpkg.TokenQuotedIdentifier || len(raw) < 2 {
		return raw
	}
	inner := raw[1 : len(raw)-1]
	if raw[0] == '[' {
		return strings.ReplaceAll(inner, "]]", "]")
	}
	return strings.ReplaceAll(inner, `""`, `"`)
}

// lookupMSSQLObjects asks the server which of names exist in schema.
func lookupMSSQLObjects(ctx context.Context, executor sqlExecutor) mssqlObjectLookup {
	return func(schema string, names []string) (map[string]bool, error) {
		args := []any{schema}
		marks := make([]string, len(names))
		for i, name := range names {
			args = append(args, name)
			marks[i] = "@p" + strconv.Itoa(i+2)
		}
		rows, err := executor.QueryContext(ctx,
			"SELECT name FROM sys.objects WHERE schema_id = SCHEMA_ID(@p1) AND type IN ('U','V','SN','IF','TF') AND name IN ("+strings.Join(marks, ",")+")",
			args...)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := map[string]bool{}
		for rows.Next() {
			var name string
			if err := rows.Scan(&name); err != nil {
				return nil, err
			}
			out[strings.ToLower(name)] = true
		}
		return out, rows.Err()
	}
}
