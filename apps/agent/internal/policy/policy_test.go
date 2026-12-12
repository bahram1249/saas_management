package policy

import (
	"errors"
	"testing"
)

func validSpec() Spec {
	return Spec{
		Image:     "postgres:16-alpine",
		MemoryMB:  512,
		MilliCPU:  500,
		PidsLimit: 256,
		Mounts: []Mount{
			{Source: ManagedRoot + "ws_1/vol_1", Destination: "/var/lib/postgresql/data"},
		},
	}
}

func TestValidateAcceptsHardenedSpec(t *testing.T) {
	if err := Validate(validSpec()); err != nil {
		t.Fatalf("expected valid spec, got %v", err)
	}
}

func TestValidateRejectsEscapes(t *testing.T) {
	cases := []struct {
		name   string
		mutate func(*Spec)
		want   error
	}{
		{"privileged", func(s *Spec) { s.Privileged = true }, ErrPrivileged},
		{"host network", func(s *Spec) { s.NetworkMode = "host" }, ErrHostNamespace},
		{"host pid", func(s *Spec) { s.PidMode = "host" }, ErrHostNamespace},
		{"docker socket", func(s *Spec) {
			s.Mounts[0].Source = "/var/run/docker.sock"
		}, ErrDockerSocket},
		{"host mount", func(s *Spec) { s.Mounts[0].Source = "/etc/passwd" }, ErrUnmanagedMount},
		{"added capability", func(s *Spec) { s.AddedCaps = []string{"SYS_ADMIN"} }, ErrAddedCaps},
		{"device", func(s *Spec) { s.Devices = []string{"/dev/kvm"} }, ErrHostDevice},
		{"memory", func(s *Spec) { s.MemoryMB = 8 }, ErrResourceLimits},
		{"pids", func(s *Spec) { s.PidsLimit = 0 }, ErrResourceLimits},
		{"missing image", func(s *Spec) { s.Image = " " }, ErrUntrustedImage},
		{"traversal path", func(s *Spec) { s.Mounts[0].Destination = "/data/../../etc" }, ErrUnmanagedMount},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			spec := validSpec()
			tc.mutate(&spec)
			err := Validate(spec)
			if !errors.Is(err, tc.want) {
				t.Fatalf("expected %v, got %v", tc.want, err)
			}
		})
	}
}
