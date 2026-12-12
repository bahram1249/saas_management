package agentstate

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
)

type State struct {
	ServerID     string `json:"serverId"`
	AgentID      string `json:"agentId"`
	Credential   string `json:"credential"`
	ControlPlane string `json:"controlPlane"`
}

var ErrNoState = errors.New("agent is not enrolled")

func DefaultDir() string {
	if value := os.Getenv("ABARHOST_AGENT_STATE_DIR"); value != "" {
		return value
	}
	return "/var/lib/abarhost-agent"
}

func Path(dir string) string {
	return filepath.Join(dir, "agent-state.json")
}

func Load(dir string) (State, error) {
	data, err := os.ReadFile(Path(dir))
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return State{}, ErrNoState
		}
		return State{}, err
	}
	var state State
	if err := json.Unmarshal(data, &state); err != nil {
		return State{}, err
	}
	if state.Credential == "" || state.ServerID == "" {
		return State{}, ErrNoState
	}
	return state, nil
}

func Save(dir string, state State) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	data, err := json.MarshalIndent(state, "", "  ")
	if err != nil {
		return err
	}
	path := Path(dir)
	temp, err := os.CreateTemp(dir, ".agent-state-*")
	if err != nil {
		return err
	}
	tempName := temp.Name()
	defer os.Remove(tempName)
	if err := temp.Chmod(0o600); err != nil {
		temp.Close()
		return err
	}
	if _, err := temp.Write(data); err != nil {
		temp.Close()
		return err
	}
	if err := temp.Close(); err != nil {
		return err
	}
	return os.Rename(tempName, path)
}
