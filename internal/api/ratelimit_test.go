package api

import (
	"testing"
	"time"
)

func TestLoginLimiter(t *testing.T) {
	l := newLoginLimiter(3, 50*time.Millisecond)
	for i := 0; i < 3; i++ {
		if l.Blocked("k") {
			t.Fatalf("blocked too early at %d", i)
		}
		l.Fail("k")
	}
	if !l.Blocked("k") {
		t.Fatal("should block after 3 failures")
	}
	if l.Blocked("other") {
		t.Fatal("other keys must not be affected")
	}
	time.Sleep(60 * time.Millisecond)
	if l.Blocked("k") {
		t.Fatal("block should expire after the window")
	}
	l.Fail("k")
	l.Reset("k")
	if l.Blocked("k") {
		t.Fatal("reset should clear failures")
	}
}
