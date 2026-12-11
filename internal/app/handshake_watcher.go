// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"sync"

	"zentro/internal/driver"
	"zentro/internal/models"
)

// ConnectionHandshakeEvent says a new server session (TCP dial, TLS, login)
// for one connection started (Active) or finished. database/sql opens these
// lazily, e.g. on the first query after an idle disconnect, so without this
// the UI would show "connected" while the user waits on a handshake.
type ConnectionHandshakeEvent struct {
	ProfileName string `json:"profileName"`
	DBName      string `json:"dbName"`
	Active      bool   `json:"active"`
}

// HandshakeWatcher turns the drivers' connect callbacks into one start/end
// event per connection, however many sessions open for it at once. It is
// created before the drivers are registered and starts emitting once the
// App attaches its emitter at startup.
type HandshakeWatcher struct {
	mu       sync.Mutex
	inflight map[handshakeKey]int
	emit     func(ConnectionHandshakeEvent)
}

type handshakeKey struct{ profile, db string }

func NewHandshakeWatcher() *HandshakeWatcher {
	return &HandshakeWatcher{inflight: make(map[handshakeKey]int)}
}

// Observer is what the network drivers call for every session they open.
func (w *HandshakeWatcher) Observer() driver.ConnectObserver {
	if w == nil {
		return nil
	}
	return func(p *models.ConnectionProfile) func(error) {
		key := handshakeKey{}
		if p != nil {
			key = handshakeKey{profile: p.Name, db: p.DBName}
		}
		w.change(key, 1)
		return func(error) { w.change(key, -1) }
	}
}

func (w *HandshakeWatcher) attach(emit func(ConnectionHandshakeEvent)) {
	if w == nil {
		return
	}
	w.mu.Lock()
	w.emit = emit
	w.mu.Unlock()
}

func (w *HandshakeWatcher) change(key handshakeKey, delta int) {
	w.mu.Lock()
	defer w.mu.Unlock() // emit under the lock so start/end never arrive out of order
	n := w.inflight[key] + delta
	if n <= 0 {
		delete(w.inflight, key)
	} else {
		w.inflight[key] = n
	}
	if w.emit == nil {
		return
	}
	if delta > 0 && n == 1 {
		w.emit(ConnectionHandshakeEvent{ProfileName: key.profile, DBName: key.db, Active: true})
	} else if delta < 0 && n <= 0 {
		w.emit(ConnectionHandshakeEvent{ProfileName: key.profile, DBName: key.db, Active: false})
	}
}
