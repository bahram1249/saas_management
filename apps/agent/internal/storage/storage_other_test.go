//go:build !linux

package storage

import (
	"os"
	"testing"
)

func TestUnsupportedOnHostPlatform(t *testing.T) {
	if New(os.TempDir()).Backend() != "unsupported" {
		t.Fatal("non-Linux hosts must report unsupported quota backend")
	}
}

func TestRejectsTraversal(t *testing.T) {
	manager := New(t.TempDir())
	if _, err := manager.MountPath("../escape", "vol"); err == nil {
		t.Fatal("expected traversal to be rejected")
	}
}
