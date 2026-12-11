# Zentro MCP Tools — Spec

Oct 7, 2026 · @Alex Nguyen

## 1. Goals, scope and assumptions

This spec defines 21 new MCP tools and 4 upgrades to existing tools, so AI can support Zentro users day to day without ever having a direct write path to the database.

**In scope**

- Reading and inspection (schema, plan, diff, statistics), measuring the impact of changes, a change workflow with human approval, migrations and restore points, audit.
- All 21 tools are in the Free plan. Each tool has a permission-group column, so attaching a Pro plan later does not require changing the design.

**Out of scope**

- Tools that run `INSERT`, `UPDATE`, `DELETE` or DDL directly through MCP.
- Reading passwords, managing database users and roles, exporting large tables.
- Full SQL syntax parsing (building a syntax tree). All SQL analysis in this spec uses a tokenizer plus the catalog and the database as arbiter (section 2, "SQL analysis without a parser"). Statements outside those forms are rejected explicitly with `SQL_UNSUPPORTED`, not guessed.
- Row counting for `UPDATE ... FROM`, `DELETE ... USING` and write statements preceded by a CTE. These forms need a parser, see "When to add a parser" in section 10.

**Default assumptions** (edit directly in the doc if wrong)

- Postgres is the reference driver. MySQL, SQL Server and SQLite capabilities are in section 9.
- Zentro has no SQL parser. A tool that needs to understand statement structure accepts only a narrow set of forms and rejects the rest (fail closed). Better to reject a valid statement than to misanalyze a dangerous one.
- Zentro does not yet have an audit log for MCP calls. Section 8 defines the minimum that must be built.
- Approving a change on Prod requires retyping the environment name and waiting 3 seconds before the confirm button lights up.
- Proposals are stored locally and expire by TTL: Dev 15 minutes, Staging 10 minutes, Prod 5 minutes. An expired proposal cannot be approved.
- Environment names are used exactly as Zentro already has them: `dev`, `sta`, `pro`.

## 2. Common conventions

All tools below follow the same set of conventions for naming, parameters, results, errors and permissions, so AI and client code handle them uniformly.

**Naming and parameters**

- Names are `snake_case`, verb first: `get_`, `list_`, `find_`, `validate_`, `estimate_`, `check_`, `generate_`, `create_`, `propose_`.
- `env` accepts `dev`, `sta` or `pro`. Tools that only read the catalog may leave it empty to use the currently open environment. Tools that touch data or create changes must pass `env`; if missing, return `ENV_REQUIRED`.
- `schema` is optional, defaulting to the active schema.
- Object names (table, view) use exactly the string `search_schema` returns.

**Success result**

```json
{
  "ok": true,
  "data": { },
  "meta": {
    "project": "GS", "env": "dev", "driver": "postgres",
    "database": "postgres", "schema": "public",
    "truncated": false, "elapsedMs": 12
  },
  "warnings": [ ]
}
```

**Error result**

```json
{
  "ok": false,
  "error": {
    "code": "PERMISSION_DENIED",
    "message": "The read_data permission group is off.",
    "hint": "Turn it on in Settings > MCP.",
    "retryable": false
  }
}
```

| Error code | When |
| --- | --- |
| `PERMISSION_DENIED` | The tool's permission group is off, or a call targets `pro` while the Production switch is off. |
| `ENV_REQUIRED` / `ENV_NOT_FOUND` | `env` is missing, or the project has no such environment. |
| `NOT_CONNECTED` | The environment's connection cannot be established. |
| `OBJECT_NOT_FOUND` | The table, view, routine or id does not exist. |
| `SQL_PARSE_ERROR` | The database reports a syntax error or nonexistent name during checking (`PREPARE`), or tokens are unbalanced (quotes, parentheses). |
| `SQL_NOT_ALLOWED` | The SQL is in the hard deny list, with no approval path (see section 6). |
| `SQL_UNSUPPORTED` | The SQL may be valid but is outside the forms Zentro can analyze safely without a parser. Comes with a `reason` (for example `has_cte`, `has_join`, `multi_statement`, `has_placeholder`, `ambiguous_table`) and a `hint` on how to rewrite it or which other tool to use. Differs from `SQL_NOT_ALLOWED`: the statement is not forbidden, this tool just cannot handle it. |
| `INVALID_ARGUMENT` | A parameter is missing, has the wrong type or is empty when required. `message` says which parameter. Differs from `SQL_PARSE_ERROR`, which is about SQL content. |
| `POLICY_BLOCKED` | Violates the environment's safety policy (strictness, row cap, timeout). |
| `UNSUPPORTED_DRIVER` | The tool does not support this driver yet (see section 9). |
| `TIMEOUT` / `ROW_CAP_EXCEEDED` | Time or row limit exceeded. |
| `PROPOSAL_EXPIRED` / `PROPOSAL_STALE` | The proposal expired, or the context has changed since it was proposed. |
| `INVALID_STATE` | The operation is invalid for the current state, for example withdrawing an already approved proposal. |
| `RATE_LIMITED` | Rate limit exceeded. `retryable: true`. |
| `INTERNAL` | A Zentro error. Logged, stack trace not exposed. |

**Permission system**

Each tool belongs to exactly one permission group. The user toggles each group in Settings, the same way `object_text` and `connection_details` work today.

| Permission group | Default | Tools |
| --- | --- | --- |
| `metadata` | On | All tools that only read the catalog or analyze SQL: `validate_sql`, `explain_plan`, `diff_schema`, `find_dependencies`, `get_table_stats`, `list_indexes`, `check_migration_safety`, `generate_migration`, plus existing tools |
| `object_text` | Off | `get_definition` (existing) |
| `connection_details` | Off | Host, port, user in `list_connections` (existing) |
| `read_data` | Off | Tools that run statements on real data but return only counts, not row values: `estimate_impact`, `preview_cascade`, `dry_run` |
| `data_rows` (Data mode) | Off by default, all plans | Tools that return row values: `run_readonly_query`, and `keySamples` of `estimate_impact`. At most 10 rows per call. Never offered to external agents via MCP. In chat, a round that sends rows to a cloud model or rows read from production always waits for user approval (ADR 0017) |
| `changes` | Off | `propose_change`, `get_change_status`, `cancel_change`, `list_changes`, `create_restore_point`, `list_restore_points`, `preview_rollback` |
| `audit` | Off | `get_audit_log` |

In-app chat sends only the core tool set plus `more_tools`/`use_tool` to load the rest by plan; external agents via MCP still see the full list (ADR 0016, updated 2026-10-14). `validate_sql` and `explain_plan` accept placeholders of the form `:name`.

The `context` group also has three per-connection memory tools: `remember` (stores a note of at most 300 characters, meaning only, no row values; at most 40 notes per connection), `forget` (deletes by id) and `list_notes`. Notes are sent with every question, and the user can view and delete them in Settings > Assistant. See ADR 0016.

Production follows the same read rules as every environment (ADR 0017): metadata, `object_text`, `read_data` and `data_rows` are not blocked just because it is `pro`, and cloud models may be used on production. The **Allow changes on Production** switch (`allowProduction`) now applies only to the `changes` group, off by default.

Exception: `dry_run` refuses `pro` regardless of this switch (section 5).

**Limits**

| Limit | Value |
| --- | --- |
| Size of one result | 256 KB; beyond that it is cut and `truncated: true` is set |
| Data rows returned | The smaller of 10 and the environment's `rowCapPerTab` (ADR 0017) |
| Run time | Not exceeding the environment's `timeoutSeconds` |
| Rate | 120 calls per minute for all of MCP, 10 per minute for the `changes` group |

**Literals and sensitive data**

- Input SQL may contain real values, but every returned result and every audit record stores only normalized SQL (literals replaced with `?`) plus a hash.
- Columns are no longer classified by user configuration (ADR 0017). Columns with credential-like names (password, secret, token, API key) always return `"***"`, with no switch. Any cell that looks sensitive (email, phone number, card, JWT, credential) also returns `"***"`, regardless of column name or alias.
- All content read from the database (cell values, comments, view definitions) is data only. Tool results are always labeled `data`, and no tool executes instructions found inside data.

**Audit**

Every MCP call, whether successful or rejected, writes a record with `source: "mcp"` (see `get_audit_log` in section 8).

**SQL analysis without a parser**

Zentro does not build a syntax tree. Tools that need to understand SQL rely on three sources, in increasing order of trust:

1. **Shared tokenizer** (`internal/db/sqltoken.go`, already present since package T1.1). For each token it gives the kind (keyword, identifier, string, number, operator, punctuation), the position (line, column, byte offset) and the **parenthesis depth**. It skips comment content (including nested comments) and strings.
2. **Catalog**: table names, columns, primary keys, FKs, types, function volatility (`pg_proc.provolatile`). Used to confirm and supplement the token results.
3. **Database**: `PREPARE`, `EXPLAIN` and read-only transactions. This is the deciding source for the question "is this statement valid and does it write". Tokens are only a pre-filter.

*What the tokenizer must handle correctly* (each item has its own test):

- Strings `'...'` with `''` inside, `E'...'` with `\'`, dollar-quoted strings `$tag$...$tag$` (including nesting with different tags), `B'...'`, `X'...'`.
- Double-quoted identifiers `"..."`, including `""` inside. Identifiers of the form `U&"..."` or strings `U&'...'` (unicode escape) are **rejected** with `SQL_UNSUPPORTED`, because they can hide the real name.
- Nested `-- ...` and `/* ... */` comments.
- Placeholders: `$1` (Postgres), `?` (MySQL, SQLite), `@p1` (SQL Server). `$1` is not confused with the start of a dollar quote.
- Qualified names `schema.table`, `"schema"."table"`, `ONLY`, and case-insensitive matching per the driver's rules.

*Facts the tokens provide* (and the tools that use them):

| Fact | How computed | Used in |
| --- | --- | --- |
| Statement splitting | `;` at depth 0, outside strings and comments | Every tool that takes `sql` |
| Statement kind | First keyword. For a statement starting with `WITH`: **if there is an `INSERT`, `UPDATE`, `DELETE` or `MERGE` at any depth** (inside a CTE body or at depth 0 after the CTE list) it is a write statement, taking the most dangerous write kind (order: update, delete, alter, drop, truncate, merge, replace, insert, create). Only when there is no write statement is it `select`. `FOR UPDATE` of a `SELECT` is not a write statement | `classify_sql`, `validate_sql`, `explain_plan` |
| Has `WHERE` | There is a `WHERE` token at **depth 0** of the statement itself. A `WHERE` inside a subquery or CTE does not count | `classify_sql`, `estimate_impact` |
| Target table of `UPDATE` and `DELETE` | The identifier token (possibly qualified) right after `UPDATE [ONLY]` or `DELETE FROM [ONLY]`, with an optional alias. Must match a table in the catalog | `estimate_impact`, `preview_cascade` |
| `WHERE` clause | The token span from `WHERE` at depth 0 to `RETURNING` at depth 0 or the end of the statement. **Copied verbatim from the original SQL** using the byte offsets of the first and last token (`ClauseSpanAfterTopLevel`), not reassembled from tokens | `estimate_impact`, `preview_cascade` |
| Function call | An identifier (unquoted, schema prefix removed, lowercased) immediately before `(` | Function deny list |
| Literal | String and number tokens | Normalized to `?` in results and audit |

*Literal normalization*: replace every string and number token with `?`, keep double-quoted identifiers, placeholders and keywords as they are, and collapse whitespace. The same function (`NormalizeLiterals`) is used for `sqlNormalized`, `sqlPreview`, `rawPlan` and an index's `predicate`. The existing `RedactSQLLiterals` masks double-quoted identifiers and does not mask numbers, so it cannot be used for this.

*General rules when unsure*:

- Unrecognized token or structure outside the listed forms: reject with `SQL_UNSUPPORTED` plus a `reason`.
- **Internal risk analysis must not get weaker when the tokenizer reports an error.** The public `Tokenize` returns `ErrUnsupportedToken` for `U&` so MCP tools reject it. But the write-risk classification functions (write-safety) must continue in a lenient scan mode (treating `U&` as an ordinary word) so they still recognize write keywords at any position, and the result is never lower than what the old version gave. Never use a truncated token list to conclude that a statement is read-only.
- The deny list matches by token at any position, not only next to `(`. False matches are accepted (for example a column named `lo_import`), misses are not.
- Every conclusion "this statement is read-only" or "this statement does not write" ultimately rests on the database's read-only transaction, not on tokens.

*Supported statement forms for counting* (`estimate_impact`, `preview_cascade`): exactly one `UPDATE` or `DELETE` statement of the form

```
UPDATE [ONLY] table [[AS] alias] SET ... [WHERE ...] [RETURNING ...]
DELETE FROM [ONLY] table [[AS] alias] [WHERE ...] [RETURNING ...]
```

No preceding `WITH`, no `FROM` or `USING` at depth 0 after the table name (that is, no join). A subquery inside `SET` or `WHERE` is accepted, because Zentro only copies the `WHERE` clause verbatim. No placeholders (`$1`, `?`, `@p1`) in the statement: these two tools do not accept `params`, because splitting `WHERE` from `SET` would shift placeholder numbering. Values are passed directly in the SQL (the spec allows this, since results and audit both normalize literals). Anything outside this form returns `SQL_UNSUPPORTED`, with `reason: has_placeholder` for the placeholder case.

## 3. Group A: reading and inspection

These seven tools help AI write correct SQL, understand the schema and assess performance. Only `run_readonly_query` touches real data.

### validate\_sql

`metadata` group · every environment · Postgres checks fully for DML, DDL only at token level (section 9)

Checks whether a piece of SQL is valid against the current schema, without executing it.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `sql` | string | Yes | One or more statements |
| `env` | enum | No | Defaults to the currently open environment |
| `schema` | string | No | Defaults to the active schema |

Result `data`:

- `valid`: true only when every statement is valid.
- `statements[]`: `n`, `kind` (select, insert, update, delete, ddl, other), `valid`, `errors[]` with `message`, `line`, `col`.
- `unknownObjects[]`: `kind`, `name`, `didYouMean[]`, suggestions by name similarity in the catalog.
- `checkedBy`: `database` or `tokens`.

Behavior:

- Syntax errors and nonexistent names are data (`valid: false`), not tool errors, so AI can fix them immediately.
- Postgres, for SELECT, INSERT, UPDATE, DELETE: runs `PREPARE` in a transaction then `ROLLBACK`, with `SET LOCAL lock_timeout = '1s'`. The database itself checks column names, data types and operators. `checkedBy` is `database`.
- The error's line and column come from the character position the database reports (`Position` of the Postgres error), converted to line and column by counting over the original text. No parser needed.
- `unknownObjects` for DML comes from the database's error code (nonexistent table or column) plus the name in the error message, then a fuzzy lookup in the catalog. The database stops at the first error of each statement, so that statement's `errors[]` has at most one element. Fix it and call again to see the next error.
- DDL cannot be `PREPARE`d and Zentro has no parser, so it is checked only at token level: statement splitting, balanced parentheses and quotes, a first keyword in the known DDL set, and table names after `TABLE`, `INDEX ... ON`, `REFERENCES` that exist in the catalog or are created by the script itself. `checkedBy` is `tokens`, `warnings` states clearly that syntax after the first keyword, data types and expressions were not checked, and suggests using `dry_run` on `dev` or `sta` to verify DDL.
- No statement is executed.

### explain\_plan

`metadata` group · every environment · Postgres full

Returns the estimated plan of a statement, without executing it.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `sql` | string | Yes | Exactly one statement |
| `env` | enum | No | Defaults to the currently open environment |
| `schema` | string | No | Defaults to the active schema |
| `format` | enum | No | `summary` (default) or `raw` |

Result `data`:

- `totalCost`, `estRows`, `topNode`.
- `tablesTouched[]`: `table`, `access` (seq\_scan, index\_scan, index\_only, bitmap), `index`, `estRows`, `statsAge` counted from the most recent analyze.
- `flags[]`: `type`, `table`, `severity`, `detail`. Three initial types: `seq_scan_large` (a seq scan with a filter on a table estimated at over 10,000 rows), `nested_loop_large` (outer loop estimated at over 1,000 rows), `stale_stats` (never analyzed). Thresholds are defaults, configurable.
- `rawPlan`: present only when `format` is `raw`. Strings in the plan (such as `Filter`, `Index Cond`) go through the literal normalizer, which works on strings and needs no parser.

Behavior:

- Postgres: `EXPLAIN (FORMAT JSON)` without `ANALYZE`, in a transaction then `ROLLBACK`.
- The SQL must not itself start with `EXPLAIN`: Zentro adds `EXPLAIN (FORMAT JSON)` itself. If the first keyword is `EXPLAIN`, reject with `SQL_NOT_ALLOWED`, because the `ANALYZE` option executes the statement. This is checked by token, no parser needed.
- Accepts SELECT, INSERT, UPDATE, DELETE, MERGE, VALUES, one statement at a time. The statement kind is determined by the first keyword (see "SQL analysis without a parser"). Multiple statements return `SQL_UNSUPPORTED` with `reason: multi_statement`.
- `flags` are heuristics based on estimates, not real measurements. The result states this in `warnings`.

### diff\_schema

`metadata` group · reads two environments at once · Postgres full

Compares the schema between two environments of the project. Reads only the catalog, not data.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `from_env` | enum | Yes | The source side |
| `to_env` | enum | Yes | The target side |
| `kinds` | array | No | Includes table, view, routine, index, constraint. Defaults to all |
| `detail` | enum | No | `summary` (default) or `full` |
| `ignore_column_order` | bool | No | Defaults to true |

Result `data`:

- `summary`: object counts `onlyInFrom`, `onlyInTo`, `changed`.
- `objects[]`: `kind`, `name`, `status` (only\_in\_from, only\_in\_to, changed). When `detail` is `full` it also has `changes[]` with `what` (column\_added, column\_removed, type\_changed, nullability\_changed, default\_changed, index\_missing, constraint\_changed, body\_changed), `column`, `from`, `to`.
- `comparedAt`.

Behavior:

- Both environments must be connectable. If one is not, return `NOT_CONNECTED` with the name of the failing side.
- Views and routines are compared by a hash of the body. Content is returned only when the `object_text` group is on. Otherwise there is only `body_changed`, with no text.
- System schemas are skipped. At most 500 objects per result; beyond that `truncated: true` and use `kinds` to narrow.
- Reading the catalog of `pro` needs only the `metadata` group, not the Production switch.
- The result is the input of `generate_migration` (section 7).

### find\_dependencies

`metadata` group · Postgres full

Shows what depends on an object or a column, to know what breaks if it is changed or dropped.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `object` | string | Yes | Table, view or routine |
| `column` | string | No | Consider only dependencies on this column |
| `direction` | enum | No | `dependents` (default), `dependencies` or `both` |
| `depth` | int | No | Default 2, max 5 |
| `env`, `schema` |  | No | As in the common conventions |

Result `data`:

- `nodes[]`: `kind` (table, view, routine, trigger, index, constraint, sequence), `name`.
- `edges[]`: `from`, `to`, `via` (fk, view, trigger, index, default, ownership).
- `summary`: dependency count per `kind`.
- `possiblyDependent[]`: routines whose body contains the object name but which the catalog does not record, with `confidence: "name_match"`.

Behavior:

- Postgres builds the graph from `pg_depend`, `pg_constraint`, `pg_rewrite`, `pg_trigger`.
- References inside PL/pgSQL function bodies are not in `pg_depend`, so they are found only by name matching. Those results always go in `possiblyDependent`, never in `edges`, and `warnings` states this limit clearly.
- Name matching runs inside Zentro, on the tokens of the routine body: identifier matching (unquoted, case-insensitive), ignoring names inside strings and comments. No parser needed. The tool does not return routine bodies, so it does not need the `object_text` group.
- Errors: `OBJECT_NOT_FOUND` with `didYouMean`.

### get\_table\_stats

`metadata` group · Postgres full

Returns a table's size and statistics from the catalog, without scanning the table.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `table` | string | Yes | Name as `search_schema` returns it |
| `with_columns` | bool | No | Default false |
| `env`, `schema` |  | No | As in the common conventions |

Result `data`:

- `estRows` (null if the table has not been analyzed), `exact: false`, `totalBytes`, `tableBytes`, `indexBytes`, `toastBytes`.
- `lastVacuum`, `lastAutovacuum`, `lastAnalyze`, `lastAutoanalyze`, `estDeadTuples`.
- `seqScans`, `idxScans`, `statsSince`.
- `partitioned`, `partitionCount`.
- `columns[]` when `with_columns` is true: `name`, `nullFraction`, `nDistinct`, `avgWidth`.

Behavior:

- The row count is an estimate from `reltuples`, not `COUNT(*)`.
- Never returns `most_common_vals`, `histogram_bounds` or any sample value from `pg_stats`, because that is real data.
- Scan counters are counted from `statsSince`. AI needs to check this reference point before concluding an index is "unused".

### list\_indexes

`metadata` group · Postgres full

Lists indexes and detects four common problems. The tool only suggests; it does not create or drop indexes.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `table` | string | No | If empty, scans the whole schema |
| `checks` | array | No | Includes `missing_fk_index`, `duplicate`, `unused`, `invalid`. Default is all |
| `env`, `schema` |  | No | As in the common conventions |

Result `data`:

- `indexes[]`: `table`, `name`, `columns`, `unique`, `primary`, `method`, `predicate` (the condition of a partial index, literal-normalized), `sizeBytes`, `scans`.
- `issues[]`: `type`, `table`, `index`, `columns`, `severity`, `detail`.
- `statsSince`.

Detection rules:

| Type | Condition |
| --- | --- |
| `missing_fk_index` | The FK column is not the leading column of any index on the referencing table. Severity increases with the table's `estRows`. |
| `duplicate` | Same column list, order, predicate and operator class. |
| `unused` | `scans` is 0, and it is not a primary key, unique index or an index backing a constraint. If `statsSince` is less than 7 days ago, downgrade to `info`. |
| `invalid` | The index is in an invalid state, usually because `CREATE INDEX CONCURRENTLY` failed. |

### run\_readonly\_query

`data_rows` group (Data mode) · `env` required · Postgres full · not offered via MCP

Runs a SELECT statement on real data so AI can verify a hypothesis. This is the only group A tool that touches real data.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `env` | enum | Yes | `dev`, `sta` or `pro` (`pro` needs the Production switch) |
| `sql` | string | Yes | Exactly one statement |
| `params` | array | No | Values for `$1` to `$n` |
| `max_rows` | int | No | Default 10, max 10 (section 2) |
| `timeout_seconds` | int | No | Default 15, capped by the environment's `timeoutSeconds` |

Accepts: exactly one statement whose first keyword is `SELECT`, `WITH` or `VALUES`.

Token filter (layer 1), applied to tokens outside strings and comments, on the principle "reject if unsure". Reject with `SQL_NOT_ALLOWED` and suggest using `propose_change` when any of the following holds:

- There is a keyword token `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `COPY`, `CALL`, `DO`, `EXECUTE`, `INTO` or `TRUNCATE`, at any depth. This merges two cases the old spec had to tell apart by syntax: a writing CTE (`WITH x AS (DELETE ...)`) and `SELECT ... INTO`. A column name that collides with a keyword must be put in double quotes.
- `FOR` immediately followed by `UPDATE`, `SHARE`, `NO` or `KEY` (row locking).
- An identifier token is in the function deny list, matched after removing quotes, removing the schema prefix and lowercasing: `pg_read_file`, `pg_read_binary_file`, `lo_*`, `dblink*`, `set_config`, `pg_terminate_backend`, `pg_cancel_backend`, `pg_advisory_*`, `pg_reload_conf`. Matches at any position, no `(` needed after it.
- There is an identifier or string of the `U&` form (unicode escape), because it can hide the real function name.

Reject with `SQL_UNSUPPORTED`: multiple statements, and tokens the tokenizer does not recognize.

The token filter is only layer 1. It may wrongly reject a valid statement, but it must not let a write statement through, for the same reason: the deciding layer is the database's read-only transaction (step 3 below). One exception that a read-only transaction does **not** block is a function that calls outside the database, such as `dblink` writing to another database. So the function deny list must be tight enough, and if the database's `pg_extension` has `dblink`, `postgres_fdw` or `file_fdw`, `warnings` reminds the user to consider turning off `read_data` for that connection.

How it executes on Postgres, in layers:

1. Run the token filter above and `classify_sql` (only to record the risk label in audit). If it does not pass the filter, reject.
2. Use a separate connection, not shared with the editor's connection.
3. `BEGIN READ ONLY`, then `SET LOCAL statement_timeout`, `lock_timeout = '1s'`, `idle_in_transaction_session_timeout`.
4. Always `ROLLBACK`, even on success.

Because the transaction is read-only, a user-defined function that tries to write will error, including `nextval()`.

Result `data`: `columns[]` (`name`, `type`), `rows`, `rowCount`, `truncated`, `maskedColumns[]`, `elapsedMs`.

Behavior:

- Masking is always on and not configurable: credential-like columns and cells that look sensitive return `"***"`. In chat, a round that brings these rows to a cloud model, or rows read from production, waits for user approval and shows exactly the rows to be sent (ADR 0017).
- Each cell is at most 1 KB, cut beyond that. Binary values are returned as `<bytea 2.3 KB>`.
- Zentro fetches `max_rows + 1` rows to know whether it was cut, then sets `truncated`.
- Audit stores only the normalized SQL, row count and time. It does not store row data.
- Errors: `PERMISSION_DENIED`, `SQL_NOT_ALLOWED`, `POLICY_BLOCKED`, `TIMEOUT`, `NOT_CONNECTED`.

## 4. Upgrades to existing tools

The four existing tools only gain optional parameters and new result fields, so every old call still works as before. Existing fields are unchanged.

### classify\_sql

`metadata` group · still does not run SQL and does not touch the database

New parameters:

- `env` (enum, optional): classify under that environment's safety policy, including `strictness` and the production flag. If empty, uses the currently open environment.

New result fields:

- `verdict`: `allowed`, `needs_confirmation` or `blocked`, computed under the policy of `env`.
- `reasons[]`: `statement` (sequence number), `rule` (for example `delete_without_where`, `ddl_drop`, `multi_statement`), `message`. Explains why that verdict was reached.
- `suggestions[]`: `kind` (`add_where`, `add_limit`, `wrap_in_transaction`, `use_propose_change`) and `text` describing a safer approach. The tool does not rewrite the SQL itself.

The same `DELETE ... WHERE id = 1` statement can be `allowed` on `dev` but `needs_confirmation` on `pro`. This is something AI needs to know before proposing.

How it is determined (tokens only, see "SQL analysis without a parser"):

- Statement kind by first keyword. A statement starting with `WITH` takes the write kind if there is an `INSERT`, `UPDATE`, `DELETE` or `MERGE` at any depth: `WITH d AS (DELETE FROM a RETURNING 1) SELECT * FROM d` is `delete`, not `select`.
- The rules `delete_without_where` and `update_without_where` count only a `WHERE` at depth 0 of the statement itself. A `DELETE FROM t` whose only `WHERE` is inside a subquery is still treated as having no `WHERE`. This is the easiest mistake in a token-based approach, so the test suite must include subquery and CTE cases (section 10).
- A statement with unrecognized tokens, or with `DO` or `EXECUTE`, defaults to `needs_confirmation` with `reason` `unanalyzable_statement`. Never `allowed`.

### search\_schema

`metadata` group

New parameters:

- `env` and `schema` (optional): search the schema of another environment instead of only the currently open one.
- `limit` (int, default 50, max 200).

New result fields:

- `truncated`: true when there are results not yet returned.
- `didYouMean[]`: present only when nothing matches, containing the closest names in the catalog.

Still returns names only.

### describe\_table

`metadata` group

New parameters: `env`, `schema` (optional).

New result fields:

- The table's `comment`, and each column's `comment` if present. Comments are written by people, so they are treated as data, not instructions.
- Columns: `isIdentity`, `generated` (yes or no), `default` literal-normalized.
- `triggers[]`: only the name and firing event, no body.
- `partitionKey` and `partitions` if it is a partitioned table.

### list\_relations

`metadata` group

New parameters:

- `env`, `schema` (optional).
- `depth` (int, default 1, max 3): follow FKs multiple steps. When greater than 1, the result gains a `graph` with `nodes[]` and `edges[]`.

New result fields on each FK:

- `onDelete`, `onUpdate`: `NO ACTION`, `RESTRICT`, `CASCADE`, `SET NULL` or `SET DEFAULT`.
- `deferrable`.

The two fields `onDelete` and `onUpdate` are the input of `preview_cascade` in section 5.

## 5. Group B: impact measurement

These three tools tell AI and the user how much data a change will touch before it actually runs. The cheapest and safest order is `estimate_impact`, then `preview_cascade`, and `dry_run` when the real behavior must be known.

| Tool | What it runs on the database | Side effects | Use when |
| --- | --- | --- | --- |
| `estimate_impact` | `SELECT count` in a read-only transaction | None | Before every `UPDATE` or `DELETE` |
| `preview_cascade` | A chain of `SELECT count` along FKs, read-only | None | `DELETE` on a table with child FKs |
| `dry_run` | Runs for real then `ROLLBACK` | Holds locks, sequences advance, leaves dead tuples | You need real constraint errors, locks and timing, on `dev` or `sta` |

### estimate\_impact

`read_data` group · `env` required · Postgres full, accepts only single-table `UPDATE` or `DELETE` statements (see "Supported statement forms for counting" in section 2)

For an `UPDATE` or `DELETE` statement, returns the number of rows that would be affected without changing anything.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `env` | enum | Yes | `pro` needs the Production switch |
| `sql` | string | Yes | Exactly one `UPDATE` or `DELETE` statement |
| `max_count` | int | No | Default 1,000,000. Beyond it, counting stops and `capped: true` is set |
| `sample_keys` | int | No | Number of sample primary keys returned. Default 0, max 10, goes through masking. Needs Data mode; without Data mode, or when called via MCP, it is always 0 with a warning |

Result `data`:

- `classification`: `verdict` and `reasons[]`, taken from `classify_sql` for `env`.
- `affectedRows`, `capped`, `tableEstRows`, `share` (the estimated ratio between the two numbers above), `noWhere`.
- `triggersOnTarget[]`: triggers enabled on the target table that match the statement kind. These are triggers that may fire, not triggers that certainly fire.
- `hasCascade`: true if a child FK uses `CASCADE`, `SET NULL` or `SET DEFAULT`. When true, comes with a hint to call `preview_cascade`.
- `keySamples[]`: only when `sample_keys` is greater than 0.

How it works:

- Zentro splits out the target table and the `WHERE` clause by token (parenthesis depth 0), then builds `SELECT count(*) FROM <target table> [alias] WHERE <WHERE clause copied verbatim from the original SQL>`. The table name must match the catalog and is rewritten from the catalog, not taken from the user's string. The `WHERE` part is copied verbatim, so subqueries inside it still count correctly without needing to understand their structure.
- Out-of-scope forms return `SQL_UNSUPPORTED`: a preceding `WITH` (`has_cte`), a `FROM` or `USING` after the table name (`has_join`), `MERGE`, multiple statements, an undeterminable target table (`ambiguous_table`), placeholders (`has_placeholder`). With a `hint`: rewrite the join part as `WHERE id IN (SELECT ...)`, or use `dry_run` on `dev` or `sta`. A `RETURNING` clause is cut off and does not affect the count.
- The built `SELECT count(*)` statement goes through the token filter of `run_readonly_query` before running, and runs in a read-only transaction with `statement_timeout`, `lock_timeout`, then `ROLLBACK`. The original statement is never executed. A `WHERE` with an outward-writing function (such as `dblink`) is blocked by the same deny list.
- A statement without `WHERE` is still counted, returning `noWhere: true` and `affectedRows` equal to the whole table (up to `max_count`).
- A partitioned table is counted through the parent table, with no need for `tableoid` or `ctid` since there is no join.
- `tableEstRows` comes from the catalog as in `get_table_stats`, so `share` is only an estimate.
- `keySamples`: `SELECT <primary key columns> FROM <target table> WHERE <...> LIMIT n`, the primary key taken from the catalog, through masking. A table without a primary key returns `keySamples: null` with a warning.
- Errors: `SQL_NOT_ALLOWED` if it is not `UPDATE` or `DELETE`, `SQL_UNSUPPORTED` for out-of-scope forms, `TIMEOUT`, `PERMISSION_DENIED`.

### preview\_cascade

`read_data` group · `env` required · Postgres full, accepts only single-table `DELETE` statements without placeholders (same form as `estimate_impact`)

For a `DELETE` statement, follows the FKs to count rows in child tables that will be deleted, set to null or set to default, and shows which FK will block the delete.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `env` | enum | Yes | `pro` needs the Production switch |
| `sql` | string | Yes | Exactly one `DELETE` statement |
| `depth` | int | No | Default 3, max 5 |
| `max_count` | int | No | Same as `estimate_impact` |

Result `data`:

- `root`: `table`, `affectedRows`.
- `effects[]`: `table`, `fk`, `action` (`delete`, `set_null`, `set_default`), `rows`, `depth`, `capped`.
- `blockers[]`: `table`, `fk`, `rows`, `action` (`restrict` or `no_action`). If there is any element, the `DELETE` will fail.
- `summary`: total rows deleted (root plus cascade), number of tables affected.

How it works:

- Builds the FK graph from `list_relations`. For each child FK, one `SELECT count` statement counts the child rows matching the key set of the rows about to be deleted. The key set is re-expressed as a subquery over the original `WHERE` clause (split and copied verbatim by token as in `estimate_impact`), without storing the list of keys: `SELECT count(*) FROM <child> WHERE (<FK columns>) IN (SELECT <parent key columns> FROM <parent> WHERE <original WHERE>)`. Multi-column FKs use row comparison. Deeper cascade levels nest one more subquery per level. Table and column names come from the catalog, not from the user's string. Each `SELECT count` statement goes through the token filter of `run_readonly_query`.
- `CASCADE`: count, then recurse into that table's children. `SET NULL` and `SET DEFAULT`: count then stop. `RESTRICT` and `NO ACTION`: count the existing child rows to build `blockers`.
- Runs in a read-only transaction, each step subject to the environment's `statement_timeout`.
- `warnings` mention what the tool does not know: FKs may be deferrable (`deferrable`), the effects of triggers and rules on child tables, and a child FK without an index makes the count step slow (see `missing_fk_index` of `list_indexes`).
- The result is correct at the moment of the call. Data may change before the real command runs.

### dry\_run

`read_data` group · `env` required · Postgres and SQLite full, other drivers limited (section 9)

Actually runs the statement inside a transaction then `ROLLBACK`, to reveal constraint errors, locks and real timing.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `env` | enum | Yes | Only `dev` and `sta` in the first version |
| `sql` | string | Yes | One or more `INSERT`, `UPDATE`, `DELETE` statements. DDL is allowed only on `dev` and `sta` |
| `timeout_seconds` | int | No | Default 15, capped by the environment |
| `lock_timeout_ms` | int | No | Default 1000 |

Production exception: `dry_run` refuses `pro` with `PERMISSION_DENIED` regardless of the Production switch, with a hint to use `estimate_impact`. Reason: it holds row locks, leaves dead tuples, and triggers may call external systems that `ROLLBACK` does not undo.

Result `data`:

- `statements[]`: `n`, `kind`, `status` (`ok`, `error`, `skipped`), `rowsAffected`, `elapsedMs`, `error` with `sqlstate`, `constraint`, `message`.
- `locksHeld[]`: `relation`, `mode`, read from `pg_locks` right before the rollback.
- `triggersOnTarget[]`: as in `estimate_impact`.
- `caveats[]`: side effects that cannot be undone, for example `sequence_advanced` when `INSERT`ing into a table with serial or identity.
- `rolledBack`: always true on a successful return.

How it works:

- Uses a separate connection. `BEGIN`, `SET LOCAL statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`.
- Runs statements one by one. A constraint error is result data (`status: "error"`), not a tool error. Statements after the first error get `status: "skipped"` because the transaction is already broken.
- Before the rollback, runs `SET CONSTRAINTS ALL IMMEDIATE` to expose errors from deferred FKs.
- `ROLLBACK` always sits in a `finally` block. If the rollback cannot be confirmed, close the connection so the database aborts the transaction itself, and return `INTERNAL` with a warning.
- Runs `classify_sql` first. If the verdict is `blocked` under the environment's policy, return `POLICY_BLOCKED` without executing.

## 6. Group C: change workflow with approval

This is AI's only write path: AI proposes, a human approves in the app, Zentro executes. MCP never executes a change itself.

**Principles**

- AI has only two jobs: create a proposal and withdraw its own proposal. Approving, rejecting and executing always live in the Zentro UI, operated by the user.
- No parameter or flag allows skipping the approval step, even on `dev`.
- A proposal belongs to the currently open project. If no project is open, every tool in the group returns `NOT_CONNECTED`.
- Proposals expire by TTL: `dev` 15 minutes, `sta` 10 minutes, `pro` 5 minutes. After expiry they can no longer be approved.
- Each proposal executes at most once. Editing the SQL means creating a new proposal.

### propose\_change

`changes` group · `env` required · every driver (restore capability differs, section 9)

Creates a proposal in the `pending` state and notifies the user in the app. Executes nothing.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `env` | enum | Yes | Must be passed explicitly, no default to the currently open environment. `pro` needs the Production switch |
| `sql` | string | Yes | One or more statements, at most 20 statements and 50 KB. Placeholders per driver: `$1` (Postgres), `?` (MySQL, SQLite), `@p1` (SQL Server) |
| `params` | array | No | Values for placeholders. An element of `null` means the user enters it on the approval screen. Sensitive values should be left `null` |
| `title` | string | No | At most 80 characters, shown in the approval queue |
| `rationale` | string | No | At most 500 characters, the reason written by AI |
| `explanation` | object | Yes | An explanation for the approver: `summary` (at most 400 characters), `affected_objects[]` (at most 20), `expected_effect` (at most 500), `risks[]` (at least 1, at most 10, each at most 300), `irreversible` (bool), `rollback_plan` (at most 400). If missing or empty, `INVALID_ARGUMENT` and no proposal is created. Goes through the same sensitive-pattern scan as tool results |

Synchronous checks on the call, in order. If any step fails, no proposal is created:

1. **Hard deny list** (`SQL_NOT_ALLOWED`, no approval path), checked by token on each statement, no parser needed:
   - Leading keyword pairs: `DROP DATABASE`, `GRANT`, `REVOKE`, `ALTER SYSTEM`, `CREATE EXTENSION`, `SET ROLE`, `SET SESSION AUTHORIZATION`.
   - `CREATE`, `ALTER` or `DROP` immediately followed by a `ROLE` or `USER` token (including after `IF EXISTS`).
   - Any statement starting with `COPY`. This rejects `COPY ... FROM STDIN` too, because distinguishing `PROGRAM` from files by token is error-prone and MCP has no path to pass data over stdin.
   - The functions in the function deny list of `run_readonly_query`, matched by token at any position.

   Because a human reviews the final SQL, the token strictness here can lean toward false rejection rather than misses, but the deny list must still run before the proposal is created.
2. **`validate_sql`**: if invalid, return `SQL_PARSE_ERROR` with the list of errors. DML is truly checked by the database. DDL passes only the token check (`checkedBy: "tokens"`), so `analysis` notes that the DDL has not been confirmed by the database, and the approver sees that line on the approval screen.
3. **`classify_sql` per `env`**: a `blocked` verdict returns `POLICY_BLOCKED`. A `needs_confirmation` verdict creates the proposal with `requiresTypedConfirm: true`.
4. **Limit**: at most 5 `pending` proposals at a time in the project; beyond that `RATE_LIMITED`.
5. **Duplicates**: the same `env` and same SQL hash as an existing `pending` proposal returns that proposal, `deduplicated: true`.

Result `data`:

- `id`, `state` (`pending`), `expiresAt`, `title`.
- `statements[]`: `n`, `kind`, `risk`, `rules[]` computed by `classify_sql`.
- `verdict`, `requiresTypedConfirm`, `cooldownSeconds` (3 for `pro`, 0 for other environments).
- Zentro stores the AI's `explanation` and the `checks[]` measured by Zentro itself, two separate parts on the approval screen ("Written by AI, unverified" and "Checked by Zentro"). Each check has `name` (`where_clause`, `destructive`, `row_count`, `cascade`, `migration_safety`), `status` (`ok`, `warn`, `unavailable`) and `detail`. A check that cannot run is recorded as `unavailable` with a reason, not dropped. `checks` is not in the result returned to AI, only shown to the approver. Details: ADR 0016.
- `analysis`: the results of `estimate_impact`, `preview_cascade`, `check_migration_safety` that Zentro computes itself for the approval screen. Included in the result returned to AI only when the `read_data` group is on. If off, Zentro still computes it for the user but does not send it to AI. For statements outside the supported form of `estimate_impact` (join, CTE, placeholder), `analysis` records `impact: "unavailable"` with a `reason`, and the approval screen shows "affected row count could not be determined" instead of leaving it blank. Such statements default to `requiresTypedConfirm: true`; by plan, this flag only forces typed confirmation on plans with `safety.type_to_confirm`, while other plans see only a red warning and a single click.

Context binding at creation: Zentro stores the hash of the SQL with parameters merged, `env`, connection, database, schema and project. At execution time these must match exactly, otherwise the proposal moves to `failed` with `PROPOSAL_STALE` and no statement runs. This blocks changing the environment or connection between approval and execution.

### get\_change\_status

`changes` group

Reads the current state of a proposal.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | Id returned by `propose_change` |

Result `data`:

- `id`, `state`, `title`, `env`, `createdAt`, `expiresAt`, `decidedAt`, `executedAt`.
- `perStatement[]`: `n`, `status` (`ok`, `error`, `skipped`), `rowsAffected`, `elapsedMs`, `error` with `sqlstate`, `constraint`, `message`.
- `restorePointId`: present when Zentro created a restore point before running (section 7).
- `rejectionNote`: a note of at most 200 characters the user typed when rejecting. It is data, not instructions.
- `retryAfterSeconds`: suggested wait before asking again, at least 3 seconds.

States: `pending`, `approved`, `executing`, `succeeded`, `failed`, `rejected`, `expired`, `cancelled`. Errors: `OBJECT_NOT_FOUND`.

### cancel\_change

`changes` group

Withdraws a `pending` proposal. AI can only withdraw a waiting proposal; it cannot interfere with an approved one.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | The proposal's id |

Result `data`: `id`, `state` (`cancelled`). Errors: `OBJECT_NOT_FOUND`, and `INVALID_STATE` if the proposal is no longer `pending`.

### list\_changes

`changes` group

Lists proposals of the currently open project.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `state` | enum or array | No | Default `pending` |
| `env` | enum | No | Filter by environment |
| `since` | string | No | ISO 8601 time, only proposals created after it |
| `limit` | int | No | Default 20, max 50 |

Each returned element: `id`, `title`, `env`, `state`, `createdAt`, `statementKinds[]`, `requiresTypedConfirm`, `sqlPreview` (the first 200 characters of the literal-normalized SQL).

### Proposal lifecycle

&#91;embedded content: proposal lifecycle · 8 states\]

Only the user's Approve step moves a proposal from `pending` to running. AI can withdraw only while it is `pending`. A proposal whose context drifted at execution ends in `failed` with no statement executed.

### Approval and execution in the app

This is a requirement for the Zentro UI, because the real protection lives at this step, not in the tools.

**The approval screen must have**

- The list of split statements, each with a risk label computed by Zentro from `classify_sql`.
- The numbers Zentro computes itself, not taken from AI: affected row count, cascade and blockers, triggers that may fire, lock or table-rewrite warnings if it is DDL.
- AI's `title` and `rationale` shown in small type, labeled "written by AI, unverified".
- Input fields for every `null` parameter.
- Exactly two buttons: Approve, and Reject with an optional note. Approve or reject the whole proposal, no partial approval, because statements usually depend on each other.

**Friction increases with risk**

| Environment | Additional display | Confirmation |
| --- | --- | --- |
| `dev` | Statement list and risk labels | One click on Approve |
| `sta` | Adds affected row count and cascade | One click on Approve |
| `pro` | Same as `sta`, plus lock and rewrite warnings for DDL | Retype the environment name, wait 3 seconds before the Approve button lights up |

In every environment, a proposal with `requiresTypedConfirm: true` forces typed confirmation. `DO` blocks and dynamic SQL (`EXECUTE`) that Zentro cannot fully analyze are treated as the highest risk and always fall into this case.

**Execution after approval**

- Runs in a single transaction when the driver supports DDL in transactions (Postgres, SQLite, SQL Server). If one statement fails, everything rolls back and the proposal moves to `failed`.
- For MySQL, DDL auto-commits and cannot be rolled back. Zentro requires successfully creating a restore point before the Approve button works (section 7).
- On `sta` and `pro`, a proposal with DDL automatically creates a schema-level restore point before running. The id is returned in `restorePointId`.
- The environment's safety policy (strictness, timeout) still applies as when the user runs it themselves. Approval does not mean bypassing the policy.
- No automatic retry on error.
- Each statement's result and the approver are recorded in audit with `source: "mcp"`.

### Security constraints

| Risk | Mitigation |
| --- | --- |
| AI describes one thing, the SQL does another | The approval screen emphasizes information Zentro computes itself. `rationale` appears only in small type, labeled unverified. |
| Prompt injection via data, comments or view definitions | AI has no direct write path. Hard deny list, at most 5 `pending` proposals, all content read from the database is labeled data. |
| Changing environment or connection between approval and execution | The hash of the SQL, `env`, connection, database, schema and project are bound at creation. On mismatch, `PROPOSAL_STALE`, nothing runs. |
| Approving out of habit | Friction increases with environment. On `pro`, the environment name must be typed and 3 seconds must pass. |
| Re-running an old proposal | Each proposal runs at most once, short TTL. |
| Using proposals to bypass policy | The environment's policy applies at execution. |
| Many proposals to wear the user out | At most 5 `pending` proposals and 10 `changes` group calls per minute. |
| A dangerous statement hiding in multi-statement SQL | Each statement is split out and shown, and the whole proposal is approved. |

## 7. Group D: migration and recovery

These five tools help change the schema without bringing down production: checking the impact of DDL, generating scripts between environments, and saving restore points. No tool in this group writes to the database. Every script runs only through `propose_change` or a button in the app.

### check\_migration\_safety

`metadata` group · Postgres full, MySQL partial (section 9)

Analyzes DDL to see whether it holds long table locks, rewrites the table or breaks the running application, based on the real table size in the chosen environment.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `sql` | string | Yes | One or more DDL statements |
| `env` | enum | No | Takes table sizes and server version from this environment. Should pass `pro` to see real sizes |
| `schema` | string | No | Defaults to the active schema |

Result `data`:

- `serverVersion` and `maxSeverity` (`info`, `warning`, `critical`).
- `statements[]`: `n`, `kind`, `tables[]` (`name`, `estRows`, `totalBytes`), `rules[]`.
- Each element of `rules[]`: `id`, `severity`, `message`, `lock` (the highest lock mode), `rewritesTable`, `alternative` (a safer approach, described in words).
- `unanalyzed[]`: statements outside the rule catalog, level `info`.

The result depends on the server version, because Zentro reads `server_version_num` from the connection. For example, `ADD COLUMN` with a constant DEFAULT only updates metadata from Postgres 11, before that it rewrites the whole table.

How it recognizes (tokens plus catalog, no parser):

The tool does not understand full DDL syntax. It has a pattern matcher for a narrow set of statements, based on tokens at depth 0, and puts the rest in `unanalyzed[]`:

- `ALTER TABLE [IF EXISTS] [ONLY] <table> <action>[, <action>...]`: split actions at commas at depth 0, each action recognized by its leading keywords: `ADD [COLUMN]`, `ALTER [COLUMN] ... TYPE`, `ALTER [COLUMN] ... SET NOT NULL`, `ADD CONSTRAINT ... (FOREIGN KEY | CHECK | UNIQUE | PRIMARY KEY)`, `DROP [COLUMN]`, `RENAME`.
- `CREATE [UNIQUE] INDEX [CONCURRENTLY] ...`, `DROP TABLE`, `TRUNCATE`, `SET lock_timeout`.
- Other actions or statements, and any statement with `DO` or `EXECUTE`: go to `unanalyzed[]`. For `DO` and `EXECUTE`, `maxSeverity` is at least `warning`, because Zentro does not know what that block does.

Decisions that need extra information, and how they are answered without a parser:

- **Whether a DEFAULT is constant** (`add_column_volatile_default`): take the tokens after `DEFAULT` to the end of the action. An expression consisting only of literals, `NULL`, `::` casts, and stable time keywords like `CURRENT_TIMESTAMP` is treated as constant. If there is a function call, look up `pg_proc.provolatile` by name (taking the highest volatility among overloads): a `volatile` function triggers the rule. An expression with an unresolvable identifier, a subquery, or a function not found in the catalog is treated as undetermined and the rule applies at the cautious level, with `message` stating clearly "could not determine whether the DEFAULT is constant".
- **Whether a column type change is metadata-only** (`alter_column_type_rewrite`): the old type comes from the catalog, the new type is the tokens after `TYPE` up to `USING` or the end of the action. Only a safe list is accepted: widening `varchar(n)` to `varchar(m)` with m not smaller than n, or changing to `text`, with no `USING`. Every other case is treated as a table rewrite. The result is correct or cautious, never optimistic.
- **Whether `NOT VALID` or `CONCURRENTLY` is present**: token matching.
- **Whether `SET NOT NULL` skips the scan thanks to a CHECK**: only look in the catalog for whether the table already has a valid CHECK of the form `col IS NOT NULL`. If none is found, assume a scan is needed.

Principle: when tokens are not enough to conclude, the tool chooses the result with more warnings, and states clearly in `message` that it could not be determined. An extra warning costs the reader a few seconds, a missing warning can lock a production table.

Structured input: `generate_migration` and `preview_rollback` produce a structured list of operations from the catalog (add column, change type, create index...). They call the same rule set directly on that list, without generating SQL and re-recognizing it. Only an MCP call to `check_migration_safety` with `sql` written by AI or the user goes through the token pattern matcher.

Initial rule set for Postgres:

| Rule | Detects | Impact | Safer approach |
| --- | --- | --- | --- |
| `add_column_volatile_default` | `ADD COLUMN` with a non-constant DEFAULT (such as `random()`, `clock_timestamp()`) | `ACCESS EXCLUSIVE`, rewrites the whole table | Add a nullable column, backfill in batches, then set the DEFAULT |
| `add_not_null_column_no_default` | `ADD COLUMN ... NOT NULL` without a DEFAULT | Errors if the table already has rows | Add a nullable column, backfill, then `SET NOT NULL` |
| `set_not_null_scan` | `SET NOT NULL` | `ACCESS EXCLUSIVE` with a full table scan. From Postgres 12 the scan is skipped if a valid CHECK already proves non-NULL | `ADD CONSTRAINT ... CHECK ... NOT VALID`, `VALIDATE CONSTRAINT`, then `SET NOT NULL` |
| `alter_column_type_rewrite` | `ALTER COLUMN TYPE` not in the metadata-only group (widening `varchar(n)` or changing to `text` is safe) | `ACCESS EXCLUSIVE`, rewrites the table and indexes | Add a new column, backfill, rename over two deployments |
| `create_index_blocking` | `CREATE INDEX` without `CONCURRENTLY` | `SHARE` lock, blocks writes for the whole index build | `CREATE INDEX CONCURRENTLY` |
| `add_constraint_validating` | `ADD FOREIGN KEY` or `ADD CHECK` without `NOT VALID` | Scans the whole table while holding a strong lock | `NOT VALID`, then `VALIDATE CONSTRAINT` |
| `add_unique_blocking` | `ADD CONSTRAINT UNIQUE` or `PRIMARY KEY` | Holds a strong lock while building the index | `CREATE UNIQUE INDEX CONCURRENTLY`, then `ADD CONSTRAINT ... USING INDEX` |
| `drop_column_data_loss` | `DROP COLUMN` | Data loss. Old running application versions may fail | Stop using the column in code first, drop it in a later deployment |
| `rename_breaks_clients` | `RENAME COLUMN` or `RENAME TO` | Old application versions fail immediately | Add the new name, migrate gradually, then drop the old name |
| `drop_table_or_truncate` | `DROP TABLE`, `TRUNCATE` | Data loss | Rename to a temporary name first, drop after a while |
| `missing_lock_timeout` | A command needing a strong lock while the script has no `SET lock_timeout` | The DDL command queues for the lock and blocks every query behind it | Put `SET lock_timeout` at the start of the script |
| `concurrently_in_transaction` | `CREATE INDEX CONCURRENTLY` in a multi-statement proposal | Error, because this command cannot run in a transaction | Split into a separate proposal with a single statement |

Severity:

- The rules from `add_column_volatile_default` to `add_unique_blocking`, except `add_not_null_column_no_default`, default to `warning`. A table estimated under 10,000 rows is downgraded to `info`. A table of 1,000,000 rows or more is raised to `critical`. Thresholds are configurable.
- `add_not_null_column_no_default` is `critical` if the table already has rows, because the statement will certainly fail.
- `drop_column_data_loss`, `drop_table_or_truncate` and `concurrently_in_transaction` are always `critical`. `rename_breaks_clients` and `missing_lock_timeout` are always `warning`. These rules do not change with table size.
- The tool only analyzes. No statement is run.

### generate\_migration

`metadata` group · Postgres full

Generates a script that brings `to_env`'s schema in line with `from_env`, with a reverse script and a safety assessment. Executes nothing.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `from_env` | enum | Yes | The environment with the desired schema |
| `to_env` | enum | Yes | The environment to update. The script is applied to this environment |
| `kinds` | array | No | Includes table, index, constraint, view. Default is all |
| `objects` | array | No | Limit by object name |
| `include_drops` | bool | No | Whether to generate `DROP` commands for objects that exist only in `to_env`. Default false |

Result `data`:

- `up`: `sql` and `statements[]` with `n`, `sql`, `objects[]`, `verdict` (per `classify_sql` of `to_env`).
- `down`: `sql`, `complete` (bool), `irreversible[]`.
- `safety`: the result of `check_migration_safety` for `up`, computed on the table sizes of `to_env`.
- `unsupportedDiffs[]`: differences the tool cannot generate a script for, with `reason` (`routine`, `trigger`, `enum_type`, `extension`, `object_text_off`).
- `warnings[]`.

Behavior:

- Based on `diff_schema` and ordered by dependency: create parent tables before child tables, drop in the reverse order.
- Does not detect renames. A renamed column shows up as one missing column and one new column. By default `include_drops` is false, so the script only adds new columns and does not lose data. The tool adds a `possible_rename` warning when two columns in the same table have the same type and each exists on only one side.
- `safety` is computed on the structured operation list used to generate `up`, not on the SQL string, so it does not depend on the token pattern matcher.
- `down` reverses each operation: add column with drop column, create index with drop index. Data-losing operations (drop column, drop table, narrowing a type) cannot be reversed, so they go in `irreversible[]` and `down.complete` is false.
- First version scope: table, column, index, constraint, view. Views need the `object_text` group on; if off, the view goes in `unsupportedDiffs` with reason `object_text_off`. Routines, triggers, enums, extensions are only reported, no script generated yet.
- Literals in `DEFAULT` and `CHECK` expressions are part of the schema definition, so they are kept as they are in the script.
- The script is text. To run it, it must go through `propose_change`, noting the `concurrently_in_transaction` rule. The result is at most 256 KB. Beyond that `truncated: true` and use `objects` to split it up.

### create\_restore\_point

`changes` group · `env` required · Postgres and SQLite full

Saves a snapshot of an environment's schema into Zentro's local store. Writes nothing to the database.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `env` | enum | Yes | `pro` needs the Production switch |
| `label` | string | No | At most 80 characters |
| `schema` | string | No | Defaults to the active schema |

Result `data`: `id`, `env`, `label`, `createdAt`, `scope` (`schema`), `objectCounts` (`tables`, `views`, `indexes`, `constraints`, `routines`), `schemaHash`, `sizeBytes`.

Behavior:

- Reads only the catalog. The snapshot includes view and routine bodies, stored locally and never leaving the machine. Those bodies are not returned to AI unless the `object_text` group is on.
- A data-level restore point (copying the data of some tables) must write to the database so it can **not** be created via MCP. Only the user creates it in the app, or Zentro creates it automatically when a proposal is approved (section 6).
- Keeps at most 20 points per environment. Beyond that the oldest point is deleted, except points tied to a proposal within the last 30 days.
- Errors: `PERMISSION_DENIED`, `NOT_CONNECTED`.

### list\_restore\_points

`changes` group

Lists the saved restore points.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `env` | enum | No | Filter by environment |
| `limit` | int | No | Default 20, max 50 |

Each returned element: `id`, `env`, `label`, `createdAt`, `source` (`mcp`, `user` or `proposal`), `proposalId` (when `source` is `proposal`), `scope` (`schema` or `data`), `dataTables[]` (names of tables with data in the point, when `scope` is `data`), `objectCounts`, `sizeBytes`.

### preview\_rollback

`changes` group · does not execute

Shows what restoring a restore point would change in that point's environment.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | The restore point's id |

Result `data`:

- `diff`: same form as `diff_schema`, with `from` being the snapshot and `to` the current schema.
- `script`: SQL that brings the current schema back to the snapshot, generated like `generate_migration` with `include_drops` set to true.
- `safety`: the `check_migration_safety` result for `script`, computed on current table sizes.
- `dataLoss[]`: objects dropped by `script`. Data created after the snapshot time in these objects will be lost.
- `dataNotRestored[]`: objects or columns present in the snapshot but dropped afterward. `script` recreates them empty, except tables in `dataRestorable[]`.
- `dataRestorable[]`: tables with data in the point when `scope` is `data`.

Behavior:

- Does not execute. The user runs the restore with a button in the app, through the same approval screen and the same friction level as a proposal in that environment. AI can put `script` into `propose_change`.
- Errors: `OBJECT_NOT_FOUND`, `NOT_CONNECTED`, `UNSUPPORTED_DRIVER`.

## 8. Group E: audit and sensitive data

These two tools underpin the rest: audit shows who did what, data classification shows which columns must not leave the machine.

### get\_audit\_log

`audit` group · driver independent

Reads the log of dangerous operations and every MCP call of the project, to know which operation came from the UI or from AI, in which environment, and whether it was confirmed.

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `env` | enum | No | Filter by environment |
| `source` | enum | No | `ui`, `mcp` or `any` (default) |
| `outcome` | array | No | Includes `ok`, `error`, `denied`, `rejected`, `expired` |
| `since`, `until` | string | No | ISO 8601 time |
| `limit` | int | No | Default 50, max 200 |
| `cursor` | string | No | Taken from the previous call's `nextCursor` |

Result `data`:

- `entries[]`: `id`, `at`, `env`, `source`, `actor` (`user` or `mcp:<client name>`), `action` (the tool name for `mcp`, or `run_query`, `run_script` for `ui`), `verdict`, `confirmed`, `outcome`, `rowsAffected`, `elapsedMs`, `sqlNormalized`, `sqlHash`, `proposalId`, `restorePointId`.
- `nextCursor`.
- `chainValid`: the result of checking the log's hash chain.

Requirements for the log store (Zentro does not have it yet, must be built new):

- A local append-only store, no edits: a SQLite file in the app's data folder. Each record contains a hash chained to the previous record. This detects accidental edits or deletions, but does not defend against someone with privileges on the machine.
- Written from the UI: every statement with a `needs_confirmation` or `blocked` verdict, every DDL, every write operation on `pro`. Ordinary `SELECT` statements are not recorded, because of high volume and little value.
- Written from MCP: every call, including rejected ones.
- Never written: row data, literal values, parameter values, passwords. Only normalized SQL and hashes are stored.
- Kept for 90 days or 50,000 records, whichever comes first. Older records are deleted in batches. Configurable.

### get\_data\_classification (removed)

Removed per ADR 0017. Classifying columns by name is guesswork and cannot guarantee that data is masked (aliases, expressions, `row_to_json`). Instead: row values are not sent unless Data mode is on, each send is previewed by the user, and credential-like columns and cells that look sensitive are always masked.

## 9. Support by driver

Postgres supports every tool fully. The other three drivers lack some capabilities because of differences in the databases themselves, and the table below states where.

| Tool | Postgres | MySQL | SQL Server | SQLite |
| --- | --- | --- | --- | --- |
| `validate_sql` | Full for DML, DDL at token level | DML via `PREPARE`, DDL at token level | Partial (tokens) | Full |
| `explain_plan` | Full | Full (`EXPLAIN FORMAT=JSON`) | Partial (`SHOWPLAN_XML`) | Partial (no cost or row count) |
| `diff_schema` | Full | Full | Partial (table, column, index, constraint) | Partial (table, column, index, view) |
| `find_dependencies` | Full | Partial (FK, view, no routines) | Full | Partial (FK, view, trigger) |
| `get_table_stats` | Full | Partial (fewer column stats) | Partial | Partial (column stats only if `ANALYZE` was run) |
| `list_indexes` | Full | Full (`unused` needs `performance_schema`) | Full | Partial (no `unused`) |
| `run_readonly_query` | Full | Full (`READ ONLY`) | Partial (needs a read-only account) | Full (`query_only`) |
| `estimate_impact` | Full (single table) | Full (single table) | Partial (single table, no read-only transaction) | Full (single table) |
| `preview_cascade` | Full (single table) | Full (InnoDB, single table) | Partial | Full when `foreign_keys` is on |
| `dry_run` | Full | Partial (DML on InnoDB, DDL rejected) | Partial | Full |
| `propose_change` and its 3 companion tools | Full | Full, DDL does not roll back | Full | Full |
| `check_migration_safety` | Full | Partial (separate rules for `ALGORITHM` and `LOCK`) | Not yet | Not yet |
| `generate_migration` | Full | Partial | Partial | Not yet |
| `create_restore_point` | Full | Full (`SHOW CREATE`) | Partial | Full (`sqlite_master`) |
| `list_restore_points` | Full | Full | Full | Full |
| `preview_rollback` | Full | Partial | Partial | Not yet |
| `get_audit_log` | Full | Full | Full | Full |

Meaning of the levels:

- **Full**: every parameter and result field in the spec is present.
- **Partial**: the tool runs, but lacks some fields or rules. Missing fields return `null` and `warnings[]` states what is missing.
- **Not yet**: the tool returns `UNSUPPORTED_DRIVER` with a hint, no silent errors.

Differences between databases that affect the design:

- **DDL in transactions**: Postgres, SQLite and SQL Server have it (SQL Server except a few commands like `CREATE DATABASE`). MySQL auto-commits on DDL, so `propose_change` with DDL on MySQL requires a restore point.
- **Read-only transactions**: Postgres, MySQL and SQLite have them. SQL Server does not, so `run_readonly_query` there should only be turned on when the connection uses a read-only account.
- **Multi-table statements**: with no parser, `estimate_impact` and `preview_cascade` accept only single-table statements on all four drivers. Differing target syntax (MySQL's `DELETE t FROM t JOIN ...`, SQL Server's `UPDATE a SET ... FROM ...`) is outside the supported form and returns `SQL_UNSUPPORTED`. No `ctid`, `rowid` or primary key is needed to count the single target rows.
- **Per-driver tokenizer**: string and identifier rules differ: Postgres has dollar quotes and `E'...'`, MySQL has backticks and `\` escapes in strings, SQL Server has `[...]` and `N'...'`, SQLite has all four quote styles. The tokenizer takes the driver name like `SplitStatementsForDriver`, and each driver has its own test suite.
- **Creating an index without blocking writes**: `CREATE INDEX CONCURRENTLY` exists only in Postgres. MySQL uses `ALGORITHM` and `LOCK`. SQL Server uses `ONLINE = ON`, depending on version and edition.

This table is an assessment based on each database's capabilities, not yet verified against the driver and libraries Zentro uses. Each "Partial" cell needs a small spike before scheduling the work.

## 10. Implementation order and open questions

Work should proceed in five phases, because later tools depend on the foundation of earlier ones: `propose_change` needs audit, restore points, `estimate_impact` and `check_migration_safety`, so it comes last.

| Phase | Content | Why in this position | Acceptance criteria (proposed) |
| --- | --- | --- | --- |
| 1. Foundation | Common envelope and error codes, permission system and Production switch, rate limit, **shared tokenizer and literal normalization**, audit store recording MCP calls | Every new tool relies on this, and without it no tool is safe. The tokenizer is the foundation of `classify_sql`, the deny list, `estimate_impact` and `check_migration_safety` | Every tool, old and new, returns the correct envelope. Turning off a permission group makes every tool in the group return `PERMISSION_DENIED`. A rejected call still has an audit record. The tokenizer test suite (see below) passes 100% |
| 2. Reading and inspection (Postgres) | `validate_sql`, `explain_plan`, `diff_schema`, `find_dependencies`, `get_table_stats`, `list_indexes`, plus the four upgrades in section 4 | High value, low risk, does not touch real data yet | On a set of 20 sample SQL statements (10 valid, 10 with wrong table or column names), `validate_sql` catches all 10 errors and reports none falsely. `diff_schema` between two databases differing in 5 places reports exactly 5. The server log shows no write statements. `classify_sql` assigns the correct kind and the correct "has `WHERE`" for a set of 30 statements with subqueries, CTEs (including writing CTEs), comments and strings containing the word `where` |
| 3. Impact measurement and data | `get_data_classification`, `run_readonly_query`, `estimate_impact`, `preview_cascade`, `dry_run` (`dev` and `sta`) | These are the first tools to touch data, so the masking and permissions from phase 1 must already be running | `run_readonly_query` rejects 100% of write statements in the test set (INSERT, UPDATE, DELETE, DDL, writing CTEs, functions in the deny list, user-defined functions that write). After each `dry_run`, recounting rows shows data unchanged. A `credential` column is always `***`. `estimate_impact`: in a set of 30 `UPDATE` and `DELETE` statements, 20 are of the supported form and give a count equal to a hand-written `SELECT count(*)`, 10 are out-of-form (CTE, join, placeholder, multi-statement) and are all rejected with `SQL_UNSUPPORTED`, with none counted wrongly. The token filter of `run_readonly_query` rejects 100% of evasion attempts via comments, double quotes, schema prefixes, uppercase, dollar quotes and `U&` |
| 4. Approved changes | `propose_change` and its three companion tools, the approval screen, `create_restore_point`, `list_restore_points`, `preview_rollback`, `check_migration_safety`, `generate_migration`, `get_audit_log` | Needs enough analysis, audit and recovery to be safe to let AI propose writes | No path executes without approval: calling every tool with every parameter combination still shows no data change. A proposal with drifted context returns `PROPOSAL_STALE` and runs no statement. After the TTL it moves to `expired` |
| 5. Remaining drivers | SQLite, then MySQL, then SQL Server, per the table in section 9 | SQLite is easiest, SQL Server lacks the most capabilities | Each driver has its own test result table. Each "Partial" cell returns `warnings[]` stating what is missing, each "Not yet" cell returns `UNSUPPORTED_DRIVER` |

**Technical items to verify before starting**

- `validate_sql` relies on `PREPARE` in a transaction. Needs trying with the Postgres driver Zentro uses: one statement at a time, lock behavior, and whether returned errors have both line and column.
- The tokenizer test suite, run per driver: strings with repeated double quotes, `E'\''`, nested dollar quotes, `/* /* */ */` comments, quoted identifiers containing semicolons or keywords, `$1` next to a dollar quote, `U&"..."`, strings containing the word `WHERE` or `DELETE`, a `;` inside a string. This is the foundation of all analysis. Package T1.1 already built this suite for `AnalyzeStatementRisk`.
- The verbatim-copied `WHERE` clause may contain functions with side effects or slow ones. The built `SELECT count(*)` statement goes through the same token filter and read-only transaction as `run_readonly_query`; test with a `WHERE` containing a heavy subquery to confirm `statement_timeout` blocks correctly.
- The function volatility list (`pg_proc.provolatile`) for `add_column_volatile_default`: needs trying with user-defined and overloaded functions.
- The 10,000 and 1,000,000 row thresholds of `check_migration_safety` are proposed numbers, to be tuned to your real tables.

**When to add a parser**

This spec deliberately avoids a parser so the first version stays on schedule and does not pull another dependency into the build. Consider adding a parser (for Postgres first) when one of the following happens:

- The share of `estimate_impact` or `preview_cascade` calls rejected with `SQL_UNSUPPORTED` due to `has_join` or `has_cte` exceeds about 20% on real audit data.
- `check_migration_safety` needs to be extended beyond the current rule set, or full DDL checking is needed in `validate_sql`.
- The token filter of `run_readonly_query` lets a real evasion case through.

At that point, the parser replaces the pattern matcher inside the tools, without changing the tools' parameters or results. The error code `SQL_UNSUPPORTED` is the seam: it disappears only for the forms the new parser understands.

**Questions for you to decide**

1. Does Zentro already have a logging mechanism? If so, it should be extended rather than building a new SQLite store as in section 8.
2. Approval on `pro`: is retyping the environment name plus waiting 3 seconds enough, or will a second approver be needed later for teams?
3. Proposals are stored locally and survive closing the app until the TTL expires (the spec's assumption). Keep it that way, or lose them when the project is closed?
4. `dry_run` is hard-banned on `pro` in the first version. Keep the outright ban, or open it later with conditions (for example only DML and tables without triggers)?
5. `CREATE INDEX CONCURRENTLY` cannot run in a transaction, but `propose_change` runs the whole proposal in one transaction. Proposal: a proposal containing exactly one statement of this kind is run outside a transaction and flagged `nonTransactional` on the approval screen. Agreed?
6. On MySQL, a schema-level restore point does not restore the data of a `DROP`ped column or table. Do you want to require a data-level restore point (created by the user in the app) before every `DROP` and `TRUNCATE` on MySQL?
7. What does the existing `viewMode` field in `get_app_context` mean? If it is a view-only mode, the `changes` group should return an error when `viewMode` is on.
