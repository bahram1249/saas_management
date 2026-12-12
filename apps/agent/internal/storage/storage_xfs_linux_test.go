//go:build linux

package storage

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func TestXFSProjectQuota(t *testing.T) {
	if os.Geteuid() != 0 {
		t.Skip("requires root")
	}
	for _, binary := range []string{"mkfs.xfs", "xfs_quota", "mount", "umount"} {
		if _, err := exec.LookPath(binary); err != nil {
			t.Skipf("%s is not installed", binary)
		}
	}
	base := t.TempDir()
	image := filepath.Join(base, "xfs.img")
	mount := filepath.Join(base, "mnt")
	if err := os.MkdirAll(mount, 0o755); err != nil {
		t.Fatal(err)
	}
	commands := [][]string{
		{"truncate", "-s", "512M", image},
		{"mkfs.xfs", "-f", "-q", image},
		{"mount", "-o", "loop,prjquota", image, mount},
	}
	for _, command := range commands {
		if output, err := exec.Command(command[0], command[1:]...).CombinedOutput(); err != nil {
			t.Fatalf("%v: %v (%s)", command, err, output)
		}
	}
	t.Cleanup(func() {
		_ = exec.Command("umount", mount).Run()
		_ = os.Remove(image)
	})

	manager := New(mount)
	if manager.Backend() != "xfs-project" {
		t.Fatalf("expected xfs-project backend, got %s", manager.Backend())
	}
	ctx := context.Background()
	if err := manager.Create(ctx, "ws_xfs", "vol_xfs", 64); err != nil {
		t.Fatalf("create: %v", err)
	}
	t.Cleanup(func() { _ = manager.Remove(ctx, "ws_xfs", "vol_xfs") })
	path, _ := manager.MountPath("ws_xfs", "vol_xfs")
	if err := os.WriteFile(filepath.Join(path, "ok"), []byte("data"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	big := make([]byte, 80*1024*1024)
	tooBig := filepath.Join(path, "too-big")
	if err := os.WriteFile(tooBig, big, 0o644); err == nil {
		t.Fatal("expected XFS project quota to reject an oversized write")
	}
	_ = os.Remove(tooBig)

	if err := manager.Resize(ctx, "ws_xfs", "vol_xfs", 128); err != nil {
		t.Fatalf("resize: %v", err)
	}
	grown := make([]byte, 80*1024*1024)
	if err := os.WriteFile(filepath.Join(path, "grown"), grown, 0o644); err != nil {
		t.Fatalf("write after resize: %v", err)
	}
	if err := manager.Resize(ctx, "ws_xfs", "vol_xfs", 32); err == nil {
		t.Fatal("expected an out-of-range resize to be rejected")
	}
	used, err := exec.Command("xfs_quota", "-x", "-c", fmt.Sprintf("quota -p -N -n -b %d", projectIDFor("ws_xfs", "vol_xfs")), mount).CombinedOutput()
	if err != nil {
		t.Fatalf("quota report: %v (%s)", err, used)
	}
	if err := manager.Remove(ctx, "ws_xfs", "vol_xfs"); err != nil {
		t.Fatalf("remove: %v", err)
	}
}

// TestXFSVolumePersistence is a two-phase host-driven test. The VM is
// restarted between the prepare and verify phases, so a pass proves the
// volume data and quota survive a real guest reboot. It is a no-op unless
// ABARHOST_PERSISTENCE_PHASE is set by infrastructure/scripts/local/test-storage-persistence.sh.
func TestXFSVolumePersistence(t *testing.T) {
	phase := os.Getenv("ABARHOST_PERSISTENCE_PHASE")
	if phase == "" {
		t.Skip("host-driven persistence test")
	}
	if os.Geteuid() != 0 {
		t.Skip("requires root")
	}
	manager := New(os.Getenv("ABARHOST_VOLUME_ROOT"))
	if manager.Backend() != "xfs-project" {
		t.Fatalf("expected xfs-project backend, got %s", manager.Backend())
	}
	ctx := context.Background()
	path, err := manager.MountPath("ws_persist", "vol_persist")
	if err != nil {
		t.Fatal(err)
	}
	switch phase {
	case "prepare":
		if err := manager.Create(ctx, "ws_persist", "vol_persist", 128); err != nil {
			t.Fatalf("create: %v", err)
		}
		payload := make([]byte, 4*1024*1024)
		for i := range payload {
			payload[i] = byte(i % 251)
		}
		if err := os.WriteFile(filepath.Join(path, "agent-marker.bin"), payload, 0o644); err != nil {
			t.Fatalf("write marker: %v", err)
		}
		t.Logf("prepared %s", path)
	case "verify":
		payload, err := os.ReadFile(filepath.Join(path, "agent-marker.bin"))
		if err != nil {
			t.Fatalf("agent marker missing after restart: %v", err)
		}
		if len(payload) != 4*1024*1024 {
			t.Fatalf("agent marker truncated: %d bytes", len(payload))
		}
		if _, err := os.Stat(filepath.Join(path, "container-marker")); err != nil {
			t.Fatalf("container marker missing after restart: %v", err)
		}
		big := make([]byte, 256*1024*1024)
		if err := os.WriteFile(filepath.Join(path, "over-quota"), big, 0o644); err == nil {
			t.Fatal("quota enforcement was lost after restart")
		}
		_ = os.Remove(filepath.Join(path, "over-quota"))
		if err := manager.Remove(ctx, "ws_persist", "vol_persist"); err != nil {
			t.Fatalf("remove: %v", err)
		}
		t.Log("verified persistence and quota after restart")
	case "cleanup":
		_ = manager.Remove(ctx, "ws_persist", "vol_persist")
	default:
		t.Fatalf("unknown phase %q", phase)
	}
}
