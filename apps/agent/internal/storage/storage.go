// Package storage implements the per-volume quota backend. The agent uses a
// loopback ext4 image per volume: the filesystem itself is the hard quota, so
// a workload cannot write beyond the assigned size. Linux only; the agent
// reports unsupported elsewhere.
package storage

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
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
	if _, err := exec.LookPath("xfs_quota"); err == nil && m.xfsMount() != "" {
		return "xfs-project"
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
	if sizeMB < 64 || sizeMB > 1_048_576 {
		return fmt.Errorf("%w: size out of range", ErrInvalid)
	}
	backend := m.Backend()
	if backend == "unsupported" {
		return ErrUnsupported
	}
	mountPath, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return err
	}
	if backend == "xfs-project" {
		return m.createXFS(ctx, mountPath, workspaceID, volumeID, sizeMB)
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

// Resize expands an existing volume. Shrinking is rejected because it could
// destroy data; callers must explicitly delete and recreate storage instead.
func (m *Manager) Resize(ctx context.Context, workspaceID, volumeID string, sizeMB int) error {
	if sizeMB < 64 || sizeMB > 1_048_576 {
		return fmt.Errorf("%w: size out of range", ErrInvalid)
	}
	mountPath, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return err
	}
	backend := m.Backend()
	if backend == "unsupported" {
		return ErrUnsupported
	}
	if _, err := os.Stat(mountPath); errors.Is(err, os.ErrNotExist) {
		return ErrNotFound
	} else if err != nil {
		return err
	}

	if backend == "xfs-project" {
		mount := m.xfsMount()
		if mount == "" {
			return ErrUnsupported
		}
		projectID := projectIDFor(workspaceID, volumeID)
		if err := run(ctx, "xfs_quota", "-x", "-c", fmt.Sprintf("limit -p bhard=%dm %d", sizeMB, projectID), mount); err != nil {
			return fmt.Errorf("updating xfs quota limit: %w", err)
		}
		return os.Chmod(mountPath, 0o777)
	}

	if mounted, _ := isMounted(mountPath); mounted {
		// ext4 supports online growth; resize the loop device backing the mount.
		imagePath := mountPath + ".img"
		info, err := os.Stat(imagePath)
		if err != nil {
			return err
		}
		currentMB := int(info.Size() / (1024 * 1024))
		if sizeMB <= currentMB {
			return fmt.Errorf("%w: shrinking is not supported", ErrInvalid)
		}
		if err := run(ctx, "fallocate", "-l", fmt.Sprintf("%dM", sizeMB), imagePath); err != nil {
			return fmt.Errorf("expanding volume image: %w", err)
		}
		target := imagePath
		if output, err := exec.Command("losetup", "-j", imagePath).Output(); err == nil {
			if fields := strings.Fields(string(output)); len(fields) > 0 {
				target = strings.TrimSuffix(fields[0], ":")
			}
		}
		if err := run(ctx, "resize2fs", target); err != nil {
			return fmt.Errorf("resizing ext4 filesystem: %w", err)
		}
		return nil
	}

	imagePath := mountPath + ".img"
	info, err := os.Stat(imagePath)
	if err != nil {
		return err
	}
	currentMB := int(info.Size() / (1024 * 1024))
	if sizeMB <= currentMB {
		return fmt.Errorf("%w: shrinking is not supported", ErrInvalid)
	}
	if err := run(ctx, "fallocate", "-l", fmt.Sprintf("%dM", sizeMB), imagePath); err != nil {
		return fmt.Errorf("expanding volume image: %w", err)
	}
	if err := run(ctx, "resize2fs", imagePath); err != nil {
		return fmt.Errorf("resizing ext4 filesystem: %w", err)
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
	if m.Backend() == "xfs-project" {
		if err := os.RemoveAll(mountPath); err != nil {
			return err
		}
		_ = m.clearXFSLimit(ctx, workspaceID, volumeID)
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

// Chown assigns volume ownership for images that must run as a non-root UID.
func (m *Manager) Chown(workspaceID, volumeID string, uid, gid int) error {
	path, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return err
	}
	if err := os.Chown(path, uid, gid); err != nil {
		return fmt.Errorf("chown volume: %w", err)
	}
	return nil
}

func (m *Manager) IsMounted(workspaceID, volumeID string) (bool, error) {
	path, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return false, err
	}
	if m.Backend() == "xfs-project" {
		_, statErr := os.Stat(path)
		return statErr == nil, nil
	}
	return isMounted(path)
}

func (m *Manager) createXFS(ctx context.Context, path, workspaceID, volumeID string, sizeMB int) error {
	mount := m.xfsMount()
	if mount == "" {
		return ErrUnsupported
	}
	if err := os.MkdirAll(path, 0o755); err != nil {
		return err
	}
	projectID := projectIDFor(workspaceID, volumeID)
	if err := run(ctx, "xfs_quota", "-x", "-c", fmt.Sprintf("project -s -p %s %d", path, projectID), mount); err != nil {
		return fmt.Errorf("assigning xfs project quota: %w", err)
	}
	if err := run(ctx, "xfs_quota", "-x", "-c", fmt.Sprintf("limit -p bhard=%dm %d", sizeMB, projectID), mount); err != nil {
		return fmt.Errorf("setting xfs quota limit: %w", err)
	}
	return os.Chmod(path, 0o777)
}

func (m *Manager) clearXFSLimit(ctx context.Context, workspaceID, volumeID string) error {
	mount := m.xfsMount()
	if mount == "" {
		return nil
	}
	projectID := projectIDFor(workspaceID, volumeID)
	return run(ctx, "xfs_quota", "-x", "-c", fmt.Sprintf("limit -p bhard=0 %d", projectID), mount)
}

func projectIDFor(workspaceID, volumeID string) uint32 {
	sum := sha256.Sum256([]byte(workspaceID + ":" + volumeID))
	id := binary.BigEndian.Uint32(sum[:4]) & 0x7fffffff
	if id < 1024 {
		id += 1024
	}
	return id
}

// xfsMount finds the XFS mount point containing the volume root and verifies
// that project quotas are enabled. It returns "" when the layout is unsafe.
func (m *Manager) xfsMount() string {
	root := m.Root
	if _, err := os.Stat(root); err != nil {
		parent := filepath.Dir(root)
		for {
			if info, statErr := os.Stat(parent); statErr == nil && info.IsDir() {
				root = parent
				break
			}
			next := filepath.Dir(parent)
			if next == parent {
				return ""
			}
			parent = next
		}
	}
	data, err := os.ReadFile("/proc/mounts")
	if err != nil {
		return ""
	}
	var best string
	var bestOptions string
	var bestType string
	for _, line := range strings.Split(string(data), "\n") {
		fields := strings.Fields(line)
		if len(fields) < 4 || fields[2] != "xfs" {
			continue
		}
		mountpoint := strings.ReplaceAll(fields[1], "\\040", " ")
		if root == mountpoint || strings.HasPrefix(root+"/", strings.TrimRight(mountpoint, "/")+"/") {
			if len(mountpoint) > len(best) {
				best = mountpoint
				bestOptions = fields[3]
				bestType = fields[2]
			}
		}
	}
	if bestType != "xfs" || !strings.Contains(bestOptions, "prjquota") {
		return ""
	}
	return best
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
