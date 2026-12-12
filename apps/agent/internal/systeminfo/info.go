package systeminfo

import (
	"fmt"
	"runtime"
	"syscall"

	"github.com/abarhost/abarhost/apps/agent/internal/storage"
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
		QuotaBackend: storage.New("").Backend(),
	}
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
