package config

import (
	"os"
	"testing"
)

func TestSaveAndLoad(t *testing.T) {
	t.Setenv("ABARHOST_CONFIG", t.TempDir()+"/nested/config.json")
	cfg := Config{APIURL: "https://api.example.test", Token: "abh_test_secret", DefaultWorkspace: "ws_1"}
	if err := Save(cfg); err != nil {
		t.Fatalf("save: %v", err)
	}
	path, _ := Path()
	info, err := os.Stat(path)
	if err != nil {
		t.Fatalf("stat: %v", err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("expected 0600 permissions, got %o", info.Mode().Perm())
	}
	loaded, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if loaded != cfg {
		t.Fatalf("expected %+v, got %+v", cfg, loaded)
	}
	if err := Remove(); err != nil {
		t.Fatalf("remove: %v", err)
	}
}
