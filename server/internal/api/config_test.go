package api

import (
	"encoding/json"
	"net/http/httptest"
	"testing"
)

// Needs no database, so it runs everywhere: ads stay off unless the server is
// told to switch them on.
func TestConfigAdsSwitch(t *testing.T) {
	a := &App{secret: []byte("test-secret")}
	for value, want := range map[string]bool{"": false, "0": false, "false": false, "yes please": false, "1": true, "true": true} {
		t.Setenv("ADS_ENABLED", value)
		w := httptest.NewRecorder()
		a.config(w, httptest.NewRequest("GET", "/api/config", nil))
		var out struct {
			Ads *bool `json:"ads"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		if out.Ads == nil || *out.Ads != want {
			t.Errorf("ADS_ENABLED=%q: config %s, want ads %v", value, w.Body, want)
		}
	}
}
