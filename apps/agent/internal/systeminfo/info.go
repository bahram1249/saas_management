package systeminfo

import (
	"fmt"
	"runtime"
	"syscall"
)

type Capabilities struct {
	CPUCores     int    `json:"cpuCores"`
	MemoryMB     int    `json:"memoryMb"`
	DiskMB       int    `json:"diskMb"`
	Arch         string `json:"arch"`
	OS           string `json:"os"`
	AgentVersion string `json:"agentVersion"`
	QuotaBackend string `json:"quotaBackend"`
}

func Detect(agentVersion, dataDir string) Capabilities {
	arch := runtime.GOARCH
	if arch != "amd64" && arch != "arm64" {
		arch = "amd64"
	}
	return Capabilities{
		CPUCores:     runtime.NumCPU(),
		MemoryMB:     detectMemoryMB(),
		DiskMB:       detectDiskMB(dataDir),
		Arch:         arch,
		OS:           fmt.Sprintf("%s/%s", runtime.GOOS, runtime.GOARCH),
		AgentVersion: agentVersion,
		QuotaBackend: detectQuotaBackend(dataDir),
	}
}

// detectQuotaBackend reports the filesystem quota capability. The agent only
// permits volume provisioning when a real quota mechanism is available.
func detectQuotaBackend(dir string) string {
	var stat syscall.Statfs_t
	if err := syscall.Statfs(dir, &stat); err != nil {
		if err := syscall.Statfs("/", &stat); err != nil {
			return "unsupported"
		}
	}
	// Linux XFS magic (0x58465342). Project quotas must also be enabled at
	// mount time; provisioning verifies that separately.
	if uint32(stat.Type) == 0x58465342 {
		return "xfs-project"
	}
	return "unsupported"
}

func detectDiskMB(dir string) int {
	var stat syscall.Statfs_t
	if err := syscall.Statfs(dir, &stat); err != nil {
		if err := syscall.Statfs("/", &stat); err != nil {
			return 0
		}
	}
	total := float64(stat.Blocks) * float64(stat.Bsize) / (1024 * 1024)
	return int(total)
}
