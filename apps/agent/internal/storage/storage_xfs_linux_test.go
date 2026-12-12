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
	if err := os.WriteFile(filepath.Join(path, "too-big"), big, 0o644); err == nil {
		t.Fatal("expected XFS project quota to reject an oversized write")
	}
	used, err := exec.Command("xfs_quota", "-x", "-c", fmt.Sprintf("quota -p -N -n -b %d", projectIDFor("ws_xfs", "vol_xfs")), mount).CombinedOutput()
	if err != nil {
		t.Fatalf("quota report: %v (%s)", err, used)
	}
	if err := manager.Remove(ctx, "ws_xfs", "vol_xfs"); err != nil {
		t.Fatalf("remove: %v", err)
	}
}
