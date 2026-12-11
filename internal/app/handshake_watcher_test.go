// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"context"
	sqldriver "database/sql/driver"
	"errors"
	"testing"

	"zentro/internal/models"
)

type handshakeStubConnector struct{ err error }

func (s handshakeStubConnector) Connect(context.Context) (sqldriver.Conn, error) { return nil, s.err }
func (s handshakeStubConnector) Driver() sqldriver.Driver                        { return nil }

func TestHandshakeWatcher_OneStartEndPerConnection(t *testing.T) {
	w := NewHandshakeWatcher()
	var got []ConnectionHandshakeEvent
	w.attach(func(e ConnectionHandshakeEvent) { got = append(got, e) })
	p := &models.ConnectionProfile{Name: "prod", DBName: "app"}

	obs := w.Observer()
	endA := obs(p)
	endB := obs(p) // second session for the same connection while A runs
	endA(nil)
	endB(errors.New("auth failed"))

	want := []ConnectionHandshakeEvent{
		{ProfileName: "prod", DBName: "app", Active: true},
		{ProfileName: "prod", DBName: "app", Active: false},
	}
	if len(got) != len(want) || got[0] != want[0] || got[1] != want[1] {
		t.Fatalf("events = %+v, want %+v", got, want)
	}
}

func TestConnectObserver_WatchReportsEachConnect(t *testing.T) {
	w := NewHandshakeWatcher()
	var got []bool
	w.attach(func(e ConnectionHandshakeEvent) { got = append(got, e.Active) })
	p := &models.ConnectionProfile{Name: "prod", DBName: "app"}

	c := w.Observer().Watch(handshakeStubConnector{err: errors.New("refused")}, p)
	if _, err := c.Connect(context.Background()); err == nil {
		t.Fatal("want the connector's error passed through")
	}
	if len(got) != 2 || !got[0] || got[1] {
		t.Fatalf("want start then end even on failure, got %v", got)
	}
}
