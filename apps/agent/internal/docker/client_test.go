package docker

import "testing"

func TestSplitImage(t *testing.T) {
	cases := []struct {
		image string
		name  string
		tag   string
	}{
		{"nginx:alpine", "nginx", "alpine"},
		{"nginx", "nginx", "latest"},
		{"ghcr.io/acme/app:1.2.3", "ghcr.io/acme/app", "1.2.3"},
		{"registry:5000/acme/app", "registry:5000/acme/app", "latest"},
		{"ghcr.io/acme/app@sha256:0123456789abcdef", "ghcr.io/acme/app@sha256:0123456789abcdef", ""},
	}
	for _, tc := range cases {
		name, tag := splitImage(tc.image)
		if name != tc.name || tag != tc.tag {
			t.Fatalf("splitImage(%q) = (%q,%q), want (%q,%q)", tc.image, name, tag, tc.name, tc.tag)
		}
	}
}
