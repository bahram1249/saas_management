package storage

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const (
	MaxFileBytes = 1 << 20
	MaxEntries   = 1000
)

var (
	ErrPathUnsafe = errors.New("path escapes the volume root")
	ErrProtected  = errors.New("path is protected by .hostingignore")
	ErrTooLarge   = errors.New("file exceeds the browser size limit")
	ErrIsDir      = errors.New("path is a directory")
)

type FileEntry struct {
	Name     string `json:"name"`
	IsDir    bool   `json:"isDir"`
	Size     int64  `json:"size"`
	Modified string `json:"modified"`
}

// resolvePath maps a browser-relative path into a volume while rejecting
// absolute paths, traversal and symlink escapes.
func (m *Manager) resolvePath(workspaceID, volumeID, relative string) (string, error) {
	base, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return "", err
	}
	info, err := os.Stat(base)
	if err != nil {
		if os.IsNotExist(err) {
			return "", ErrNotFound
		}
		return "", err
	}
	if !info.IsDir() {
		return "", ErrNotFound
	}
	baseCompare := base
	if resolvedBase, err := filepath.EvalSymlinks(base); err == nil {
		baseCompare = resolvedBase
	}
	if strings.ContainsRune(relative, 0) || filepath.IsAbs(relative) {
		return "", ErrPathUnsafe
	}
	clean := filepath.Clean("/" + relative)
	if clean == "/" {
		return base, nil
	}
	target := filepath.Join(base, filepath.FromSlash(strings.TrimPrefix(clean, "/")))
	rel, err := filepath.Rel(base, target)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
		return "", ErrPathUnsafe
	}
	parent := filepath.Dir(target)
	if resolved, err := filepath.EvalSymlinks(parent); err == nil {
		if resolved != baseCompare && !strings.HasPrefix(resolved, baseCompare+string(os.PathSeparator)) {
			return "", ErrPathUnsafe
		}
	}
	if linkInfo, err := os.Lstat(target); err == nil && linkInfo.Mode()&os.ModeSymlink != 0 {
		resolved, err := filepath.EvalSymlinks(target)
		if err != nil {
			return "", ErrPathUnsafe
		}
		if resolved != baseCompare && !strings.HasPrefix(resolved, baseCompare+string(os.PathSeparator)) {
			return "", ErrPathUnsafe
		}
	}
	return target, nil
}

func (m *Manager) ListFiles(workspaceID, volumeID, relative string) ([]FileEntry, error) {
	target, err := m.resolvePath(workspaceID, volumeID, relative)
	if err != nil {
		return nil, err
	}
	entries, err := os.ReadDir(target)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if len(entries) > MaxEntries {
		entries = entries[:MaxEntries]
	}
	result := make([]FileEntry, 0, len(entries))
	for _, entry := range entries {
		info, err := entry.Info()
		if err != nil {
			continue
		}
		result = append(result, FileEntry{
			Name:     entry.Name(),
			IsDir:    entry.IsDir(),
			Size:     info.Size(),
			Modified: info.ModTime().UTC().Format(time.RFC3339),
		})
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].IsDir != result[j].IsDir {
			return result[i].IsDir
		}
		return result[i].Name < result[j].Name
	})
	return result, nil
}

func (m *Manager) ReadFile(workspaceID, volumeID, relative string) ([]byte, error) {
	target, err := m.resolvePath(workspaceID, volumeID, relative)
	if err != nil {
		return nil, err
	}
	info, err := os.Stat(target)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if info.IsDir() {
		return nil, ErrIsDir
	}
	if info.Size() > MaxFileBytes {
		return nil, ErrTooLarge
	}
	return os.ReadFile(target)
}

func (m *Manager) WriteFile(workspaceID, volumeID, relative string, data []byte) error {
	if len(data) > MaxFileBytes {
		return ErrTooLarge
	}
	target, err := m.resolvePath(workspaceID, volumeID, relative)
	if err != nil {
		return err
	}
	if target == filepath.Join(m.Root, workspaceID, volumeID) {
		return ErrIsDir
	}
	if protected, err := m.isProtected(workspaceID, volumeID, relative); err != nil {
		return err
	} else if protected {
		return ErrProtected
	}
	if info, err := os.Lstat(target); err == nil && info.Mode()&os.ModeSymlink != 0 {
		return ErrPathUnsafe
	}
	return os.WriteFile(target, data, 0o644)
}

func (m *Manager) DeleteFile(workspaceID, volumeID, relative string) error {
	target, err := m.resolvePath(workspaceID, volumeID, relative)
	if err != nil {
		return err
	}
	base, _ := m.MountPath(workspaceID, volumeID)
	if target == base {
		return ErrPathUnsafe
	}
	if protected, err := m.isProtected(workspaceID, volumeID, relative); err != nil {
		return err
	} else if protected {
		return ErrProtected
	}
	info, err := os.Lstat(target)
	if err != nil {
		if os.IsNotExist(err) {
			return ErrNotFound
		}
		return err
	}
	if info.IsDir() {
		return ErrIsDir
	}
	return os.Remove(target)
}

// isProtected implements a deliberately small .hostingignore subset: one
// slash-relative glob per line. It is used by deployment/file operations so a
// workload cannot overwrite protected configuration.
func (m *Manager) isProtected(workspaceID, volumeID, relative string) (bool, error) {
	base, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return false, err
	}
	data, err := os.ReadFile(filepath.Join(base, ".hostingignore"))
	if err != nil {
		if os.IsNotExist(err) {
			return false, nil
		}
		return false, err
	}
	clean := strings.TrimPrefix(filepath.ToSlash(filepath.Clean("/"+relative)), "/")
	for _, line := range strings.Split(string(data), "\n") {
		pattern := strings.TrimSpace(line)
		if pattern == "" || strings.HasPrefix(pattern, "#") {
			continue
		}
		pattern = strings.TrimPrefix(pattern, "/")
		if matched, _ := path.Match(pattern, clean); matched {
			return true, nil
		}
		if strings.HasSuffix(pattern, "/") && strings.HasPrefix(clean, pattern) {
			return true, nil
		}
	}
	return false, nil
}

// CopyFile is used by tests and small file operations; it enforces the same
// size bound as the browser API.
func (m *Manager) CopyFile(workspaceID, volumeID, relative string, src io.Reader) error {
	data, err := io.ReadAll(io.LimitReader(src, MaxFileBytes+1))
	if err != nil {
		return err
	}
	if len(data) > MaxFileBytes {
		return ErrTooLarge
	}
	return m.WriteFile(workspaceID, volumeID, relative, data)
}

func (m *Manager) Describe(workspaceID, volumeID string) (string, error) {
	base, err := m.MountPath(workspaceID, volumeID)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%s", base), nil
}
