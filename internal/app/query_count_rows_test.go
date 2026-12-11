// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"context"
	"testing"
	"time"

	"zentro/internal/constant"
)

func TestCountQueryRows_CountsOnlyWhenAsked(t *testing.T) {
	a := setupApp(t)
	defer a.db.Close()

	var counted QueryCountEvent
	countChan := make(chan struct{}, 1)
	doneChan := make(chan struct{}, 1)
	em := funcEventEmitter{fn: func(_ context.Context, eventName string, payload any) {
		switch eventName {
		case constant.EventQueryCount:
			if ev, ok := payload.(QueryCountEvent); ok {
				counted = ev
				countChan <- struct{}{}
			}
		case constant.EventQueryDone:
			doneChan <- struct{}{}
		}
	}}
	a.emitter = em
	a.svc.Conn.emitter = em
	a.svc.Query.emitter = em
	a.svc.Tx.emitter = em

	// More rows than one batch, with an ORDER BY the count has to cope with.
	a.ExecuteQuery("tab-count", `WITH RECURSIVE cnt(x) AS (
		SELECT 1 UNION ALL SELECT x+1 FROM cnt LIMIT 250
	) SELECT x FROM cnt ORDER BY x DESC;`)

	select {
	case <-doneChan:
	case <-time.After(5 * time.Second):
		t.Fatal("timeout waiting for query:done")
	}
	select {
	case <-countChan:
		t.Fatal("a result must not be counted until the user asks")
	case <-time.After(200 * time.Millisecond):
	}

	if err := a.CountQueryRows("tab-count", "", ""); err != nil {
		t.Fatalf("CountQueryRows: %v", err)
	}
	select {
	case <-countChan:
	case <-time.After(5 * time.Second):
		t.Fatal("timeout waiting for query:count")
	}
	if counted.Count != 250 {
		t.Fatalf("expected a total of 250 rows, got %d", counted.Count)
	}
}

func TestCountQueryRows_UnknownTab(t *testing.T) {
	a := setupApp(t)
	defer a.db.Close()
	if err := a.CountQueryRows("no-such-tab", "", ""); err == nil {
		t.Fatal("expected an error for a tab with no active query")
	}
}

func TestCancelCountRows_StopsARunningCount(t *testing.T) {
	a := setupApp(t)
	defer a.db.Close()

	doneChan := make(chan struct{}, 1)
	counted := make(chan struct{}, 1)
	em := funcEventEmitter{fn: func(_ context.Context, eventName string, _ any) {
		switch eventName {
		case constant.EventQueryDone:
			doneChan <- struct{}{}
		case constant.EventQueryCount:
			counted <- struct{}{}
		}
	}}
	a.emitter = em
	a.svc.Conn.emitter = em
	a.svc.Query.emitter = em
	a.svc.Tx.emitter = em

	// Far too many rows to count quickly, so the count is still running when cancelled.
	a.ExecuteQuery("tab-cancel-count", `WITH RECURSIVE cnt(x) AS (
		SELECT 1 UNION ALL SELECT x+1 FROM cnt LIMIT 2000000000
	) SELECT x FROM cnt;`)
	select {
	case <-doneChan:
	case <-time.After(5 * time.Second):
		t.Fatal("timeout waiting for query:done")
	}

	result := make(chan error, 1)
	go func() { result <- a.CountQueryRows("tab-cancel-count", "", "") }()
	time.Sleep(200 * time.Millisecond)
	a.CancelCountRows("tab-cancel-count")

	select {
	case err := <-result:
		if err != nil {
			t.Fatalf("a cancelled count is not an error, got %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the count kept running after CancelCountRows")
	}
	select {
	case <-counted:
		t.Fatal("a cancelled count must not report a total")
	default:
	}
}
