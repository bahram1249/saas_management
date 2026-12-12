// Package policy contains the mandatory container hardening policy enforced by
// the agent before any workload operation. It is independent of Docker so it
// can be unit tested and reused by the command validator.
package policy

import (
	"errors"
	"fmt"
	"strings"
)

const (
	MinMemoryMB  = 64
	MaxMemoryMB  = 131072
	MinMilliCPU  = 100
	MaxMilliCPU  = 128000
	MaxPidsLimit = 8192
	ManagedRoot  = "/var/lib/abarhost/volumes/"
	RequiredTier = "docker-hardened"
)

var (
	ErrPrivileged     = errors.New("privileged containers are forbidden")
	ErrHostNamespace  = errors.New("host network, pid and ipc namespaces are forbidden")
	ErrDockerSocket   = errors.New("mounting the docker socket is forbidden")
	ErrUnmanagedMount = errors.New("mounts must reference platform-managed volumes")
	ErrUntrustedImage = errors.New("image reference is required")
	ErrResourceLimits = errors.New("CPU, memory and pids limits are required and bounded")
	ErrAddedCaps      = errors.New("adding Linux capabilities is forbidden")
	ErrHostDevice     = errors.New("host devices are forbidden")
	ErrReadOnlyRoot   = errors.New("read-only root is allowed only with an explicit data mount")
)

type Mount struct {
	Source      string
	Destination string
	ReadOnly    bool
}

// Spec is the minimal set of fields the control plane may request. Unknown or
// dangerous Docker fields are deliberately not representable.
type Spec struct {
	Image          string
	MemoryMB       int
	MilliCPU       int
	PidsLimit      int
	Privileged     bool
	NetworkMode    string
	PidMode        string
	IpcMode        string
	ReadOnlyRootfs bool
	AddedCaps      []string
	Devices        []string
	Mounts         []Mount
}

// Validate rejects any configuration that escapes the hardened policy. A nil
// return means the spec is acceptable for the current isolation tier.
func Validate(spec Spec) error {
	if strings.TrimSpace(spec.Image) == "" {
		return ErrUntrustedImage
	}
	if spec.Privileged {
		return ErrPrivileged
	}
	if spec.NetworkMode == "host" || spec.PidMode == "host" || spec.IpcMode == "host" {
		return ErrHostNamespace
	}
	if spec.MemoryMB < MinMemoryMB || spec.MemoryMB > MaxMemoryMB {
		return fmt.Errorf("%w: memory must be between %d and %d MB", ErrResourceLimits, MinMemoryMB, MaxMemoryMB)
	}
	if spec.MilliCPU < MinMilliCPU || spec.MilliCPU > MaxMilliCPU {
		return fmt.Errorf("%w: CPU must be between %d and %d millicores", ErrResourceLimits, MinMilliCPU, MaxMilliCPU)
	}
	if spec.PidsLimit <= 0 || spec.PidsLimit > MaxPidsLimit {
		return fmt.Errorf("%w: pids limit must be between 1 and %d", ErrResourceLimits, MaxPidsLimit)
	}
	if len(spec.AddedCaps) > 0 {
		return ErrAddedCaps
	}
	if len(spec.Devices) > 0 {
		return ErrHostDevice
	}
	if spec.ReadOnlyRootfs && len(spec.Mounts) == 0 {
		return ErrReadOnlyRoot
	}
	for _, mount := range spec.Mounts {
		if strings.Contains(mount.Source, "docker.sock") {
			return ErrDockerSocket
		}
		if !strings.HasPrefix(mount.Source, ManagedRoot) {
			return fmt.Errorf("%w: %s", ErrUnmanagedMount, mount.Source)
		}
		if !strings.HasPrefix(mount.Destination, "/") || strings.Contains(mount.Destination, "..") {
			return fmt.Errorf("%w: invalid container path %q", ErrUnmanagedMount, mount.Destination)
		}
	}
	return nil
}
