// Package storage implements the per-volume quota backend. The agent uses a
// loopback ext4 image per volume: the filesystem itself is the hard quota, so
// a workload cannot write beyond the assigned size. Linux only; the agent
// reports unsupported elsewhere.
package storage

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
)

const DefaultRoot = "/var/lib/abarhost/volumes"

var idPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,80}$`)

var (
	ErrUnsupported = errors.New("loopback ext4 storage is not supported on this host")
	ErrInvalid     = errors.New("invalid volume identity or path")
	ErrNotFound    = errors.New("volume not found")
)

type Manager struct {
	Root string
}

func New(root string) *Manager {
	if root == "" {
		root = os.Getenv("ABARHOST_VOLUME_ROOT")
	}
	if root == "" {
		root = DefaultRoot
	}
	return &Manager{Root: root}
}

// Backend reports the quota mechanism exposed in agent capabilities.
func (m *Manager) Backend() string {
	if runtime.GOOS != "linux" {
		return "unsupported"
	}
	if os.Geteuid() != 0 {
		return "unsupported"
	}
	for _, binary := range []string{"mkfs.ext4", "mount", "umount", "fallocate"} {
		if _, err := exec.LookPath(binary); err != nil {
			return "unsupported"
		}
	}
	if _, err := os.Stat("/dev/loop-control"); err != nil {
		return "unsupported"
	}
	return "loopback-ext4"
}

func (m *Manager) MountPath(workspaceID, volumeID string) (string, error) {
	if !idPattern.MatchString(workspaceID) || !idPattern.MatchString(volumeID) {
		return "", ErrInvalid
	}
	return filepath.Join(m.Root, workspaceID, volumeID), nil
}

func (m *Manager) Create(ctx context.Context, workspaceID, volumeID string, sizeMB int) error {
	if m.Backend() != "loopback-ext4" {
		return ErrUnsupported
	}
	if sizeMB < 64 || sizeMB > 1_048_576 {
		return fmt.Errorf("%w: size out of range", ErrInvalid)
	}
	mountPath, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return err
	}
	imagePath := mountPath + ".img"
	if mounted, _ := isMounted(mountPath); mounted {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(mountPath), 0o700); err != nil {
		return err
	}
	if err := os.MkdirAll(mountPath, 0o700); err != nil {
		return err
	}

	if _, err := os.Stat(imagePath); errors.Is(err, os.ErrNotExist) {
		if err := run(ctx, "fallocate", "-l", fmt.Sprintf("%dM", sizeMB), imagePath); err != nil {
			return fmt.Errorf("allocating volume image: %w", err)
		}
		if err := run(ctx, "mkfs.ext4", "-F", "-q", "-m", "0", imagePath); err != nil {
			return fmt.Errorf("formatting volume: %w", err)
		}
	} else if err != nil {
		return err
	}

	if err := run(ctx, "mount", "-o", "loop,nodev,nosuid", imagePath, mountPath); err != nil {
		return fmt.Errorf("mounting volume: %w", err)
	}
	if err := os.Chmod(mountPath, 0o777); err != nil {
		_ = run(ctx, "umount", mountPath)
		return err
	}
	return nil
}

func (m *Manager) Remove(ctx context.Context, workspaceID, volumeID string) error {
	mountPath, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return err
	}
	if _, err := os.Stat(mountPath); errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if mounted, _ := isMounted(mountPath); mounted {
		if err := run(ctx, "umount", mountPath); err != nil {
			return fmt.Errorf("unmounting volume: %w", err)
		}
	}
	imagePath := mountPath + ".img"
	if err := os.Remove(imagePath); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	if err := os.Remove(mountPath); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}

func (m *Manager) IsMounted(workspaceID, volumeID string) (bool, error) {
	path, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return false, err
	}
	return isMounted(path)
}

func isMounted(path string) (bool, error) {
	data, err := os.ReadFile("/proc/mounts")
	if err != nil {
		return false, err
	}
	escaped := strings.ReplaceAll(path, " ", "\\040")
	for _, line := range strings.Split(string(data), "\n") {
		fields := strings.Fields(line)
		if len(fields) >= 2 && fields[1] == escaped {
			return true, nil
		}
	}
	return false, nil
}

func run(ctx context.Context, name string, args ...string) error {
	command := exec.CommandContext(ctx, name, args...)
	output, err := command.CombinedOutput()
	if err != nil {
		message := strings.TrimSpace(string(output))
		if message == "" {
			message = err.Error()
		}
		return fmt.Errorf("%s: %s", name, message)
	}
	return nil
}
