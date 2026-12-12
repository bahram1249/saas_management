//go:build linux

package storage

import (
	"context"
	"os"
	"testing"
)

func TestLoopbackQuota(t *testing.T) {
	if os.Geteuid() != 0 {
		t.Skip("requires root")
	}
	root := t.TempDir()
	manager := New(root)
	if manager.Backend() != "loopback-ext4" {
		t.Skipf("loopback backend unavailable: %s", manager.Backend())
	}
	ctx := context.Background()
	if err := manager.Create(ctx, "ws_test", "vol_test", 64); err != nil {
		t.Fatalf("create: %v", err)
	}
	t.Cleanup(func() { _ = manager.Remove(ctx, "ws_test", "vol_test") })

	mountPath, err := manager.MountPath("ws_test", "vol_test")
	if err != nil {
		t.Fatal(err)
	}
	mounted, err := manager.IsMounted("ws_test", "vol_test")
	if err != nil || !mounted {
		t.Fatalf("expected mounted volume: %v %v", mounted, err)
	}
	if err := os.WriteFile(mountPath+"/ok", []byte("data"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	// The ext4 image is the hard quota. A write larger than the volume must fail.
	big := make([]byte, 80*1024*1024)
	if err := os.WriteFile(mountPath+"/too-big", big, 0o644); err == nil {
		t.Fatalf("expected quota enforcement to reject an oversized write")
	}
	_ = os.Remove(mountPath + "/too-big")

	if err := manager.Resize(ctx, "ws_test", "vol_test", 128); err != nil {
		t.Fatalf("resize: %v", err)
	}
	grown := make([]byte, 80*1024*1024)
	if err := os.WriteFile(mountPath+"/grown", grown, 0o644); err != nil {
		t.Fatalf("write after resize: %v", err)
	}
	if err := manager.Resize(ctx, "ws_test", "vol_test", 32); err == nil {
		t.Fatalf("expected an out-of-range resize to be rejected")
	}
	if err := manager.Remove(ctx, "ws_test", "vol_test"); err != nil {
		t.Fatalf("remove: %v", err)
	}
}

func TestRejectsTraversal(t *testing.T) {
	manager := New(t.TempDir())
	if _, err := manager.MountPath("../escape", "vol"); err == nil {
		t.Fatal("expected traversal to be rejected")
	}
	if _, err := manager.MountPath("ws", "../../escape"); err == nil {
		t.Fatal("expected traversal to be rejected")
	}
}
