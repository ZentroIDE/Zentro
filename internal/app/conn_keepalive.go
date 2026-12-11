// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"context"
	"database/sql"
	"sync"
	"time"
)

const (
	keepAliveInterval    = 60 * time.Second
	keepAlivePingTimeout = 10 * time.Second
)

// connKeepAlive keeps long-lived *sql.DB handles (the ambient Query-tab
// connection and every pinned Table/Catalog-tab connection) warm while the
// user keeps using them, and closes their idle connection once they haven't
// for idleTimeout. It replaces database/sql's own ConnMaxIdleTime/
// ConnMaxLifetime timers on the handles it tracks: those closed connections
// after a few minutes regardless of use, so the next query after a tab switch
// had to redial a remote server in the user's path.
type connKeepAlive struct {
	mu          sync.Mutex
	lastUsed    map[*sql.DB]time.Time
	idleTimeout func() time.Duration
	now         func() time.Time
}

func newConnKeepAlive(idleTimeout func() time.Duration) *connKeepAlive {
	return &connKeepAlive{
		lastUsed:    make(map[*sql.DB]time.Time),
		idleTimeout: idleTimeout,
		now:         time.Now,
	}
}

// Track starts managing db. The keepalive loop now owns when its idle
// connection closes, so database/sql's own timers are switched off.
func (k *connKeepAlive) Track(db *sql.DB) {
	if k == nil || db == nil {
		return
	}
	db.SetConnMaxIdleTime(0)
	db.SetConnMaxLifetime(0)
	k.mu.Lock()
	k.lastUsed[db] = k.now()
	k.mu.Unlock()
}

func (k *connKeepAlive) Untrack(db *sql.DB) {
	if k == nil || db == nil {
		return
	}
	k.mu.Lock()
	delete(k.lastUsed, db)
	k.mu.Unlock()
}

// Touch records that db was just used. A no-op for an untracked db.
func (k *connKeepAlive) Touch(db *sql.DB) {
	if k == nil || db == nil {
		return
	}
	k.mu.Lock()
	if _, ok := k.lastUsed[db]; ok {
		k.lastUsed[db] = k.now()
	}
	k.mu.Unlock()
}

func (k *connKeepAlive) Run(ctx context.Context) {
	ticker := time.NewTicker(keepAliveInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			k.tick(ctx)
		}
	}
}

func (k *connKeepAlive) tick(ctx context.Context) {
	now := k.now()
	idle := k.idleTimeout()

	k.mu.Lock()
	snapshot := make(map[*sql.DB]time.Time, len(k.lastUsed))
	for db, used := range k.lastUsed {
		snapshot[db] = used
	}
	k.mu.Unlock()

	// Ping/close outside the lock: both can block on the network.
	for db, used := range snapshot {
		if db.Stats().InUse > 0 {
			// A running query or an open transaction: in use, nothing to do.
			k.Touch(db)
			continue
		}
		if now.Sub(used) >= idle {
			// Dropping the idle cap to 0 closes the idle connection now;
			// the next query dials a fresh one.
			db.SetMaxIdleConns(0)
			db.SetMaxIdleConns(1)
			continue
		}
		pctx, cancel := context.WithTimeout(ctx, keepAlivePingTimeout)
		// A dead connection is dropped by database/sql here and replaced
		// in the background instead of on the user's next query.
		_ = db.PingContext(pctx)
		cancel()
	}
}
