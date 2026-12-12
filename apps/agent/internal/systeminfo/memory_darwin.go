//go:build darwin

package systeminfo

import (
	"os/exec"
	"strconv"
	"strings"
)

func detectMemoryMB() int {
	output, err := exec.Command("sysctl", "-n", "hw.memsize").Output()
	if err != nil {
		return 0
	}
	bytes, err := strconv.ParseInt(strings.TrimSpace(string(output)), 10, 64)
	if err != nil {
		return 0
	}
	return int(bytes / (1024 * 1024))
}
