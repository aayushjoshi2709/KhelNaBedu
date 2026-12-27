package api

import "testing"

func TestValidPushToken(t *testing.T) {
	for tok, want := range map[string]bool{
		"ExponentPushToken[abc123]": true,
		"ExpoPushToken[abc123]":     true,
		"ExponentPushToken[abc":     false,
		"abc":                       false,
		"":                          false,
	} {
		if got := validPushToken(tok); got != want {
			t.Errorf("validPushToken(%q) = %v, want %v", tok, got, want)
		}
	}
}
