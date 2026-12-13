package docker

import (
	"encoding/binary"
	"testing"
	"time"
)

func frame(stream byte, payload string) []byte {
	header := make([]byte, 8)
	header[0] = stream
	binary.BigEndian.PutUint32(header[4:], uint32(len(payload)))
	return append(header, []byte(payload)...)
}

func TestParseLogStreamDemultiplexesDockerFrames(t *testing.T) {
	timestamp := time.Date(2026, 12, 13, 10, 0, 0, 0, time.UTC).Format(time.RFC3339Nano)
	data := append(frame(1, timestamp+" hello\n"), frame(2, timestamp+" warn\n")...)
	lines := parseLogStream(data)
	if len(lines) != 2 {
		t.Fatalf("expected 2 lines, got %d", len(lines))
	}
	if lines[0].Stream != "stdout" || lines[0].Line != "hello" {
		t.Fatalf("unexpected stdout line: %+v", lines[0])
	}
	if lines[1].Stream != "stderr" || lines[1].Line != "warn" {
		t.Fatalf("unexpected stderr line: %+v", lines[1])
	}
	if !lines[0].Timestamp.Equal(time.Date(2026, 12, 13, 10, 0, 0, 0, time.UTC)) {
		t.Fatalf("timestamp was not parsed: %s", lines[0].Timestamp)
	}
}

func TestParseLogStreamFallsBackToPlainText(t *testing.T) {
	lines := parseLogStream([]byte("plain output\nsecond line\n"))
	if len(lines) != 2 || lines[1].Line != "second line" {
		t.Fatalf("unexpected fallback parse: %+v", lines)
	}
}
