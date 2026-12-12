package agentstate

import (
	"os"
	"testing"
)

func TestSaveUsesPrivatePermissions(t *testing.T) {
	dir := t.TempDir()
	state := State{
		ServerID:     "srv_1",
		AgentID:      "agt_1",
		Credential:   "abha_secret",
		ControlPlane: "https://cp.example.test",
	}
	if err := Save(dir, state); err != nil {
		t.Fatalf("save: %v", err)
	}
	info, err := os.Stat(Path(dir))
	if err != nil {
		t.Fatalf("stat: %v", err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("expected 0600, got %o", info.Mode().Perm())
	}
	loaded, err := Load(dir)
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if loaded != state {
		t.Fatalf("expected %+v, got %+v", state, loaded)
	}
}

func TestLoadMissingState(t *testing.T) {
	if _, err := Load(t.TempDir()); err != ErrNoState {
		t.Fatalf("expected ErrNoState, got %v", err)
	}
}
