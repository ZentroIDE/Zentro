// SPDX-License-Identifier: GPL-3.0-only

package driver

import (
	"context"
	sqldriver "database/sql/driver"
	"io"

	"zentro/internal/models"
)

// ConnectObserver is told each time a driver opens a new server session for
// p (TCP dial, TLS and login). It returns the func to call once that attempt
// ends. A nil observer watches nothing.
type ConnectObserver func(p *models.ConnectionProfile) (done func(err error))

// Watch wraps c so obs sees every session it opens. database/sql opens these
// lazily (first query, after an idle close, replacing a dead one), so this is
// the only place that knows a handshake is actually happening.
func (obs ConnectObserver) Watch(c sqldriver.Connector, p *models.ConnectionProfile) sqldriver.Connector {
	if obs == nil {
		return c
	}
	return watchedConnector{Connector: c, obs: obs, profile: p}
}

type watchedConnector struct {
	sqldriver.Connector
	obs     ConnectObserver
	profile *models.ConnectionProfile
}

func (w watchedConnector) Connect(ctx context.Context) (sqldriver.Conn, error) {
	done := w.obs(w.profile)
	conn, err := w.Connector.Connect(ctx)
	if done != nil {
		done(err)
	}
	return conn, err
}

// Close forwards to the wrapped connector so db.Close still releases it.
func (w watchedConnector) Close() error {
	if c, ok := w.Connector.(io.Closer); ok {
		return c.Close()
	}
	return nil
}
