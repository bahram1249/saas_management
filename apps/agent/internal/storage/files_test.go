package storage

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func fileTestManager(t *testing.T) (*Manager, string) {
	t.Helper()
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "ws", "vol"), 0o755); err != nil {
		t.Fatal(err)
	}
	return New(root), root
}

func TestFileBrowserSafetyAndRoundTrip(t *testing.T) {
	manager, _ := fileTestManager(t)
	if err := manager.WriteFile("ws", "vol", "notes.txt", []byte("hello")); err != nil {
		t.Fatalf("write: %v", err)
	}
	data, err := manager.ReadFile("ws", "vol", "notes.txt")
	if err != nil || string(data) != "hello" {
		t.Fatalf("read: %q %v", data, err)
	}
	entries, err := manager.ListFiles("ws", "vol", "")
	if err != nil || len(entries) != 1 || entries[0].Name != "notes.txt" {
		t.Fatalf("list: %+v %v", entries, err)
	}
	if err := manager.DeleteFile("ws", "vol", "notes.txt"); err != nil {
		t.Fatalf("delete: %v", err)
	}

	for _, unsafe := range []string{"../escape", "/etc/passwd", "a/../../escape", "\x00bad"} {
		if _, err := manager.ReadFile("ws", "vol", unsafe); !errors.Is(err, ErrPathUnsafe) && !errors.Is(err, ErrNotFound) {
			t.Fatalf("expected unsafe path %q to be rejected, got %v", unsafe, err)
		}
	}
}

func TestFileBrowserRejectsSymlinkEscape(t *testing.T) {
	manager, root := fileTestManager(t)
	outside := filepath.Join(root, "outside.txt")
	if err := os.WriteFile(outside, []byte("secret"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(root, "ws", "vol", "link")); err != nil {
		t.Skipf("symlink unavailable: %v", err)
	}
	if _, err := manager.ReadFile("ws", "vol", "link"); !errors.Is(err, ErrPathUnsafe) {
		t.Fatalf("expected symlink escape rejection, got %v", err)
	}
}

func TestHostingIgnoreProtectsPaths(t *testing.T) {
	manager, root := fileTestManager(t)
	base := filepath.Join(root, "ws", "vol")
	if err := os.MkdirAll(filepath.Join(base, "config"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(base, ".hostingignore"), []byte("# protected\nconfig/*.yaml\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := manager.WriteFile("ws", "vol", "config/app.yaml", []byte("x")); !errors.Is(err, ErrProtected) {
		t.Fatalf("expected protected write rejection, got %v", err)
	}
	if err := manager.WriteFile("ws", "vol", "config/app.txt", []byte("ok")); err != nil {
		t.Fatalf("unprotected write failed: %v", err)
	}
}
