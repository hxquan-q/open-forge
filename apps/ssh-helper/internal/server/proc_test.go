// Modified by The Open Forge contributors.
package server

import "testing"

func TestTaskLoginCommandReentersQuotedCwd(t *testing.T) {
	got := taskLoginCommand("npm test", "/srv/app")
	want := "cd '/srv/app' || exit\nnpm test"
	if got != want {
		t.Fatalf("taskLoginCommand() = %q, want %q", got, want)
	}
}

func TestTaskLoginCommandQuotesSingleQuotes(t *testing.T) {
	got := taskLoginCommand("pwd", "/srv/it's here")
	want := "cd '/srv/it'\\''s here' || exit\npwd"
	if got != want {
		t.Fatalf("taskLoginCommand() = %q, want %q", got, want)
	}
}
