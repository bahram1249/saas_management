//go:build !linux && !darwin

package systeminfo

func detectMemoryMB() int {
	return 0
}
