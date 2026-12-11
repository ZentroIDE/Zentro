// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"context"
	"testing"
	"time"

	"zentro/internal/core"
	"zentro/internal/driver/sqlite"
	"zentro/internal/models"
)

type keepAliveClock struct{ t time.Time }

func (c *keepAliveClock) now() time.Time { return c.t }

func newTestKeepAlive(idle time.Duration) (*connKeepAlive, *keepAliveClock) {
	clock := &keepAliveClock{t: time.Unix(1_700_000_000, 0)}
	k := newConnKeepAlive(func() time.Duration { return idle })
	k.now = clock.now
	return k, clock
}

func TestConnKeepAlive_ClosesIdleConnectionAfterTimeout(t *testing.T) {
	db := setupTestDB(t)
	k, clock := newTestKeepAlive(30 * time.Minute)
	k.Track(db)
	if err := db.Ping(); err != nil {
		t.Fatalf("ping: %v", err)
	}

	clock.t = clock.t.Add(10 * time.Minute)
	k.tick(context.Background())
	if got := db.Stats().Idle; got != 1 {
		t.Fatalf("within idle timeout: want 1 idle connection kept warm, got %d", got)
	}

	clock.t = clock.t.Add(25 * time.Minute)
	k.tick(context.Background())
	if got := db.Stats().Idle; got != 0 {
		t.Fatalf("past idle timeout: want idle connection closed, got %d", got)
	}
	if err := db.Ping(); err != nil {
		t.Fatalf("db must stay usable after an idle close: %v", err)
	}
}

func TestConnKeepAlive_TouchPostponesIdleClose(t *testing.T) {
	db := setupTestDB(t)
	k, clock := newTestKeepAlive(30 * time.Minute)
	k.Track(db)
	_ = db.Ping()

	clock.t = clock.t.Add(25 * time.Minute)
	k.Touch(db)
	clock.t = clock.t.Add(25 * time.Minute)
	k.tick(context.Background())
	if got := db.Stats().Idle; got != 1 {
		t.Fatalf("touched 25m ago: want connection kept, got %d idle", got)
	}
}

func TestConnKeepAlive_UntrackedDBIsLeftAlone(t *testing.T) {
	db := setupTestDB(t)
	k, clock := newTestKeepAlive(30 * time.Minute)
	k.Track(db)
	k.Untrack(db)
	_ = db.Ping()

	clock.t = clock.t.Add(time.Hour)
	k.tick(context.Background())
	if got := db.Stats().Idle; got != 1 {
		t.Fatalf("untracked db must not be closed by the keepalive, got %d idle", got)
	}
}

func TestConnectionPool_LookupTouchesKeepAlive(t *testing.T) {
	fake := &fakeConnDriver{SQLiteDriver: sqlite.New(), name: "fake-pool-keepalive", openDB: setupTestDB(t)}
	core.Register(fake)

	k, clock := newTestKeepAlive(30 * time.Minute)
	pool := NewConnectionPool(8)
	pool.keepAlive = k
	db, err := pool.Pin(context.Background(), "p1", "db1", func() (*models.ConnectionProfile, error) {
		return &models.ConnectionProfile{Name: "p1", Driver: fake.name, DBName: "db1"}, nil
	})
	if err != nil {
		t.Fatalf("Pin: %v", err)
	}
	_ = db.Ping()

	clock.t = clock.t.Add(25 * time.Minute)
	pool.Lookup("p1", "db1")
	clock.t = clock.t.Add(25 * time.Minute)
	k.tick(context.Background())
	if got := db.Stats().Idle; got != 1 {
		t.Fatalf("Lookup 25m ago: want pooled connection kept, got %d idle", got)
	}

	pool.Unpin("p1", "db1")
	k.mu.Lock()
	tracked := len(k.lastUsed)
	k.mu.Unlock()
	if tracked != 0 {
		t.Fatalf("Unpin to zero must untrack the db, still tracking %d", tracked)
	}
}
