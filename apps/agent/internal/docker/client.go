// Package docker is a minimal Docker Engine API client used by the agent.
// It deliberately exposes only the operations the platform needs, and never
// mounts the Docker socket into workloads.
package docker

import (
	"archive/tar"
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

const apiVersion = "v1.44"

type Client struct {
	http *http.Client
	base string
}

type APIError struct {
	Status  int
	Message string
}

func (e *APIError) Error() string {
	return fmt.Sprintf("docker API HTTP %d: %s", e.Status, e.Message)
}

func New(host string) (*Client, error) {
	if host == "" {
		host = os.Getenv("ABARHOST_DOCKER_HOST")
	}
	if host == "" {
		host = "unix:///var/run/docker.sock"
	}
	transport := &http.Transport{}
	switch {
	case strings.HasPrefix(host, "unix://"):
		socket := strings.TrimPrefix(host, "unix://")
		transport.DialContext = func(ctx context.Context, _, _ string) (net.Conn, error) {
			return (&net.Dialer{Timeout: 5 * time.Second}).DialContext(ctx, "unix", socket)
		}
		return &Client{http: &http.Client{Transport: transport, Timeout: 10 * time.Minute}, base: "http://docker"}, nil
	case strings.HasPrefix(host, "tcp://"):
		return &Client{http: &http.Client{Timeout: 10 * time.Minute}, base: strings.Replace(host, "tcp://", "http://", 1)}, nil
	case strings.HasPrefix(host, "http://") || strings.HasPrefix(host, "https://"):
		return &Client{http: &http.Client{Timeout: 10 * time.Minute}, base: strings.TrimRight(host, "/")}, nil
	default:
		return nil, fmt.Errorf("unsupported docker host %q", host)
	}
}

func (c *Client) Ping(ctx context.Context) error {
	return c.do(ctx, http.MethodGet, "/_ping", nil, nil)
}

func (c *Client) PullImage(ctx context.Context, image string) error {
	name, tag := splitImage(image)
	query := url.Values{}
	query.Set("fromImage", name)
	if tag != "" {
		query.Set("tag", tag)
	}
	request, err := c.request(ctx, http.MethodPost, "/images/create?"+query.Encode(), nil)
	if err != nil {
		return err
	}
	response, err := c.http.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode >= 400 {
		return apiError(response)
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, 8<<20))
	if err != nil {
		return err
	}
	for _, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		var event struct {
			Error       string `json:"error"`
			ErrorDetail struct {
				Message string `json:"message"`
			} `json:"errorDetail"`
		}
		if json.Unmarshal([]byte(line), &event) == nil {
			message := event.Error
			if message == "" {
				message = event.ErrorDetail.Message
			}
			if message != "" {
				return fmt.Errorf("image pull failed: %s", message)
			}
		}
	}
	return nil
}

// ImageExists reports whether the image is already present locally. This lets
// agents use prefetched/offline images instead of requiring a registry pull.
// BuildImage sends a gzip tar build context to the Docker daemon and returns
// the captured build log.
func (c *Client) BuildImage(ctx context.Context, contextTarGz []byte, tag string) (string, error) {
	query := url.Values{}
	query.Set("t", tag)
	query.Set("dockerfile", "Dockerfile")
	query.Set("rm", "1")
	query.Set("forcerm", "1")
	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		c.base+"/"+apiVersion+"/build?"+query.Encode(),
		bytes.NewReader(contextTarGz),
	)
	if err != nil {
		return "", err
	}
	request.Header.Set("Content-Type", "application/x-tar")
	response, err := c.http.Do(request)
	if err != nil {
		return "", err
	}
	defer response.Body.Close()
	if response.StatusCode >= 400 {
		return "", apiError(response)
	}
	scanner := bufio.NewScanner(response.Body)
	scanner.Buffer(make([]byte, 64*1024), 1024*1024)
	var logs strings.Builder
	for scanner.Scan() {
		line := scanner.Bytes()
		var event struct {
			Stream string `json:"stream"`
			Error  string `json:"error"`
		}
		if json.Unmarshal(line, &event) == nil {
			if event.Error != "" {
				return logs.String(), errors.New(event.Error)
			}
			if logs.Len() < 200*1024 {
				logs.WriteString(event.Stream)
			}
		}
	}
	if err := scanner.Err(); err != nil {
		return logs.String(), err
	}
	return logs.String(), nil
}

// ExportImage streams an image (including layers) as a docker-save tar archive.
// The caller must close the returned reader.
func (c *Client) ExportImage(ctx context.Context, image string) (io.ReadCloser, error) {
	request, err := c.request(ctx, http.MethodGet, "/images/"+url.PathEscape(image)+"/get", nil)
	if err != nil {
		return nil, err
	}
	response, err := c.http.Do(request)
	if err != nil {
		return nil, err
	}
	if response.StatusCode >= 400 {
		defer response.Body.Close()
		return nil, apiError(response)
	}
	return response.Body, nil
}

// ImportImage loads a docker-save tar archive into this daemon. This is used to
// transfer an image built on an isolated builder to the runtime daemon without
// exposing a registry.
func (c *Client) ImportImage(ctx context.Context, body io.Reader) error {
	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		c.base+"/"+apiVersion+"/images/load?quiet=1",
		body,
	)
	if err != nil {
		return err
	}
	request.Header.Set("Content-Type", "application/x-tar")
	response, err := c.http.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode >= 400 {
		return apiError(response)
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if err != nil {
		return err
	}
	if bytes.Contains(data, []byte(`"error"`)) {
		return fmt.Errorf("image load failed: %s", strings.TrimSpace(string(data)))
	}
	return nil
}

func (c *Client) ImageExists(ctx context.Context, image string) bool {
	err := c.do(ctx, http.MethodGet, "/images/"+url.PathEscape(image)+"/json", nil, nil)
	if err == nil {
		return true
	}
	var apiErr *APIError
	return !(errors.As(err, &apiErr) && apiErr.Status == http.StatusNotFound)
}

func (c *Client) ImageDigest(ctx context.Context, image string) (string, error) {
	var payload struct {
		ID          string   `json:"Id"`
		RepoDigests []string `json:"RepoDigests"`
	}
	if err := c.do(ctx, http.MethodGet, "/images/"+url.PathEscape(image)+"/json", nil, &payload); err != nil {
		return "", err
	}
	if len(payload.RepoDigests) > 0 {
		return payload.RepoDigests[0], nil
	}
	return payload.ID, nil
}

type Mount struct {
	Source      string
	Destination string
	ReadOnly    bool
}

type ContainerSpec struct {
	Name         string
	Image        string
	CPUMillis    int
	MemoryMB     int
	PidsLimit    int
	InternalPort int
	User         string
	Command      []string
	NetworkMode  string
	Labels       map[string]string
	Env          []string
	Mounts       []Mount
	CapAdd       []string
}

type ContainerState struct {
	ID           string
	Status       string
	Running      bool
	OOMKilled    bool
	ExitCode     int
	RestartCount int
	Health       string
	IPAddress    string
}

type ManagedContainer struct {
	ID      string
	Names   []string
	Image   string
	State   string
	Status  string
	Labels  map[string]string
	Created int64
}

type createdContainer struct {
	ID       string   `json:"Id"`
	Warnings []string `json:"Warnings"`
}

func (c *Client) EnsureContainer(ctx context.Context, spec ContainerSpec) (string, error) {
	if spec.Name == "" || !strings.HasPrefix(spec.Name, "abarhost-") {
		return "", errors.New("container name must use the abarhost- prefix")
	}
	existing, found, err := c.inspectByName(ctx, spec.Name)
	if err != nil {
		return "", err
	}
	if found {
		if existing.Labels["abarhost.managed"] != "true" ||
			existing.Labels["abarhost.service_id"] != spec.Labels["abarhost.service_id"] {
			return "", errors.New("existing container name belongs to a different workload")
		}
		return existing.ID, nil
	}

	exposed := map[string]struct{}{}
	if spec.InternalPort > 0 {
		exposed[fmt.Sprintf("%d/tcp", spec.InternalPort)] = struct{}{}
	}
	binds := make([]string, 0, len(spec.Mounts))
	for _, mount := range spec.Mounts {
		suffix := ""
		if mount.ReadOnly {
			suffix = ":ro"
		}
		binds = append(binds, mount.Source+":"+mount.Destination+suffix)
	}
	networkMode := spec.NetworkMode
	if networkMode == "" {
		networkMode = "bridge"
	}
	body := map[string]any{
		"Image":        spec.Image,
		"Cmd":          spec.Command,
		"Labels":       spec.Labels,
		"Env":          spec.Env,
		"ExposedPorts": exposed,
		"User":         spec.User,
		"HostConfig": map[string]any{
			"Memory":         int64(spec.MemoryMB) * 1024 * 1024,
			"NanoCpus":       int64(spec.CPUMillis) * 1_000_000,
			"PidsLimit":      int64(spec.PidsLimit),
			"CapDrop":        []string{"ALL"},
			"CapAdd":         spec.CapAdd,
			"SecurityOpt":    []string{"no-new-privileges"},
			"Privileged":     false,
			"NetworkMode":    networkMode,
			"RestartPolicy":  map[string]any{"Name": "unless-stopped"},
			"ReadonlyRootfs": false,
			"Binds":          binds,
		},
	}
	var created createdContainer
	path := "/containers/create?name=" + url.QueryEscape(spec.Name)
	if err := c.do(ctx, http.MethodPost, path, body, &created); err != nil {
		return "", err
	}
	if created.ID == "" {
		return "", errors.New("docker did not return a container id")
	}
	return created.ID, nil
}

// EnsureNetwork creates a private bridge network for an environment. It is
// idempotent and labels the network as platform-managed.
func (c *Client) EnsureNetwork(ctx context.Context, name string) error {
	if name == "" || !strings.HasPrefix(name, "abarhost-env-") {
		return errors.New("network name must use the abarhost-env- prefix")
	}
	body := map[string]any{
		"Name":   name,
		"Driver": "bridge",
		"Labels": map[string]string{"abarhost.managed": "true", "abarhost.scope": "environment"},
	}
	err := c.do(ctx, http.MethodPost, "/networks/create", body, nil)
	if err == nil {
		return nil
	}
	var apiErr *APIError
	if errors.As(err, &apiErr) && apiErr.Status == http.StatusConflict {
		return nil
	}
	return err
}

func (c *Client) Start(ctx context.Context, id string) error {
	return ignoreStatus(c.do(ctx, http.MethodPost, "/containers/"+id+"/start", nil, nil), http.StatusNotModified)
}

func (c *Client) Stop(ctx context.Context, id string, timeoutSeconds int) error {
	path := "/containers/" + id + "/stop?t=" + strconv.Itoa(timeoutSeconds)
	return ignoreStatus(c.do(ctx, http.MethodPost, path, nil, nil), http.StatusNotModified)
}

func (c *Client) Restart(ctx context.Context, id string, timeoutSeconds int) error {
	path := "/containers/" + id + "/restart?t=" + strconv.Itoa(timeoutSeconds)
	return c.do(ctx, http.MethodPost, path, nil, nil)
}

func (c *Client) Remove(ctx context.Context, id string) error {
	// Never remove volumes (v=0); data volumes have an independent lifecycle.
	return ignoreStatus(c.do(ctx, http.MethodDelete, "/containers/"+id+"?force=1&v=0", nil, nil), http.StatusNotFound)
}

func (c *Client) Inspect(ctx context.Context, id string) (ContainerState, error) {
	var payload struct {
		ID    string `json:"Id"`
		State struct {
			Status       string `json:"Status"`
			Running      bool   `json:"Running"`
			OOMKilled    bool   `json:"OOMKilled"`
			ExitCode     int    `json:"ExitCode"`
			RestartCount int    `json:"RestartCount"`
			Health       *struct {
				Status string `json:"Status"`
			} `json:"Health"`
		} `json:"State"`
		NetworkSettings struct {
			IPAddress string `json:"IPAddress"`
			Networks  map[string]struct {
				IPAddress string `json:"IPAddress"`
			} `json:"Networks"`
		} `json:"NetworkSettings"`
	}
	if err := c.do(ctx, http.MethodGet, "/containers/"+id+"/json", nil, &payload); err != nil {
		return ContainerState{}, err
	}
	health := ""
	if payload.State.Health != nil {
		health = payload.State.Health.Status
	}
	ip := payload.NetworkSettings.IPAddress
	if ip == "" {
		for _, network := range payload.NetworkSettings.Networks {
			if network.IPAddress != "" {
				ip = network.IPAddress
				break
			}
		}
	}
	return ContainerState{
		ID:           payload.ID,
		Status:       payload.State.Status,
		Running:      payload.State.Running,
		OOMKilled:    payload.State.OOMKilled,
		ExitCode:     payload.State.ExitCode,
		RestartCount: payload.State.RestartCount,
		Health:       health,
		IPAddress:    ip,
	}, nil
}

func (c *Client) InspectByName(ctx context.Context, name string) (ContainerState, bool, error) {
	state, found, err := c.inspectByName(ctx, name)
	if err != nil || !found {
		return ContainerState{}, found, err
	}
	return state.State, true, nil
}

func (c *Client) ListManaged(ctx context.Context) ([]ManagedContainer, error) {
	filters := url.QueryEscape(`{"label":["abarhost.managed=true"]}`)
	var items []ManagedContainer
	if err := c.do(ctx, http.MethodGet, "/containers/json?all=1&filters="+filters, nil, &items); err != nil {
		return nil, err
	}
	return items, nil
}

func (c *Client) inspectByName(ctx context.Context, name string) (ContainerInspect, bool, error) {
	request, err := c.request(ctx, http.MethodGet, "/containers/"+url.PathEscape(name)+"/json", nil)
	if err != nil {
		return ContainerInspect{}, false, err
	}
	response, err := c.http.Do(request)
	if err != nil {
		return ContainerInspect{}, false, err
	}
	defer response.Body.Close()
	if response.StatusCode == http.StatusNotFound {
		return ContainerInspect{}, false, nil
	}
	if response.StatusCode >= 400 {
		return ContainerInspect{}, false, apiError(response)
	}
	var payload struct {
		ID     string `json:"Id"`
		Config struct {
			Labels map[string]string `json:"Labels"`
		} `json:"Config"`
		State struct {
			Status       string `json:"Status"`
			Running      bool   `json:"Running"`
			OOMKilled    bool   `json:"OOMKilled"`
			ExitCode     int    `json:"ExitCode"`
			RestartCount int    `json:"RestartCount"`
			Health       *struct {
				Status string `json:"Status"`
			} `json:"Health"`
		} `json:"State"`
	}
	if err := json.NewDecoder(response.Body).Decode(&payload); err != nil {
		return ContainerInspect{}, false, err
	}
	health := ""
	if payload.State.Health != nil {
		health = payload.State.Health.Status
	}
	return ContainerInspect{
		ID:     payload.ID,
		Labels: payload.Config.Labels,
		State: ContainerState{
			ID:           payload.ID,
			Status:       payload.State.Status,
			Running:      payload.State.Running,
			OOMKilled:    payload.State.OOMKilled,
			ExitCode:     payload.State.ExitCode,
			RestartCount: payload.State.RestartCount,
			Health:       health,
		},
	}, true, nil
}

type ContainerInspect struct {
	ID     string
	Labels map[string]string
	State  ContainerState
}

func (c *Client) request(ctx context.Context, method, path string, body any) (*http.Request, error) {
	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		reader = bytes.NewReader(data)
	}
	request, err := http.NewRequestWithContext(ctx, method, c.base+"/"+apiVersion+path, reader)
	if err != nil {
		return nil, err
	}
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	return request, nil
}

func (c *Client) do(ctx context.Context, method, path string, body, out any) error {
	request, err := c.request(ctx, method, path, body)
	if err != nil {
		return err
	}
	response, err := c.http.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode >= 400 {
		return apiError(response)
	}
	if out != nil {
		return json.NewDecoder(io.LimitReader(response.Body, 4<<20)).Decode(out)
	}
	_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 4<<20))
	return nil
}

func apiError(response *http.Response) error {
	data, _ := io.ReadAll(io.LimitReader(response.Body, 64<<10))
	message := strings.TrimSpace(string(data))
	var payload struct {
		Message string `json:"message"`
	}
	if json.Unmarshal(data, &payload) == nil && payload.Message != "" {
		message = payload.Message
	}
	return &APIError{Status: response.StatusCode, Message: message}
}

func ignoreStatus(err error, status int) error {
	var apiErr *APIError
	if errors.As(err, &apiErr) && apiErr.Status == status {
		return nil
	}
	return err
}

func splitImage(image string) (string, string) {
	if strings.Contains(image, "@") {
		return image, ""
	}
	lastSlash := strings.LastIndex(image, "/")
	lastColon := strings.LastIndex(image, ":")
	if lastColon > lastSlash {
		return image[:lastColon], image[lastColon+1:]
	}
	return image, "latest"
}

// LogLine is a single container log line with its stream and timestamp.
type LogLine struct {
	Stream    string    `json:"stream"`
	Line      string    `json:"line"`
	Timestamp time.Time `json:"timestamp"`
}

// Logs fetches the most recent container logs and demultiplexes the Docker
// stream format into individual lines. Timestamps are requested from Docker so
// retention and ordering stay deterministic.
func (c *Client) Logs(ctx context.Context, id string, tail int) ([]LogLine, error) {
	if tail <= 0 || tail > 2000 {
		tail = 500
	}
	query := url.Values{}
	query.Set("stdout", "1")
	query.Set("stderr", "1")
	query.Set("timestamps", "1")
	query.Set("tail", strconv.Itoa(tail))
	request, err := c.request(ctx, http.MethodGet, "/containers/"+id+"/logs?"+query.Encode(), nil)
	if err != nil {
		return nil, err
	}
	response, err := c.http.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode >= 400 {
		return nil, apiError(response)
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, 2<<20))
	if err != nil {
		return nil, err
	}
	return parseLogStream(data), nil
}

func parseLogStream(data []byte) []LogLine {
	var lines []LogLine
	appendText := func(stream string, text string) {
		for _, raw := range strings.Split(text, "\n") {
			raw = strings.TrimRight(raw, "\r")
			if raw == "" {
				continue
			}
			timestamp := time.Now().UTC()
			line := raw
			if space := strings.IndexByte(raw, ' '); space > 0 {
				if parsed, err := time.Parse(time.RFC3339Nano, raw[:space]); err == nil {
					timestamp = parsed
					line = raw[space+1:]
				}
			}
			lines = append(lines, LogLine{Stream: stream, Line: line, Timestamp: timestamp})
		}
	}
	offset := 0
	for offset+8 <= len(data) {
		streamType := data[offset]
		size := int(data[offset+4])<<24 | int(data[offset+5])<<16 | int(data[offset+6])<<8 | int(data[offset+7])
		if (streamType != 1 && streamType != 2) || size < 0 || offset+8+size > len(data) {
			// Not a multiplexed stream; treat the whole payload as stdout.
			appendText("stdout", string(data))
			return lines
		}
		stream := "stdout"
		if streamType == 2 {
			stream = "stderr"
		}
		appendText(stream, string(data[offset+8:offset+8+size]))
		offset += 8 + size
	}
	if offset < len(data) {
		appendText("stdout", string(data[offset:]))
	}
	return lines
}

// Metrics is a point-in-time container resource sample.
type Metrics struct {
	CPUPercent       float64 `json:"cpuPercent"`
	MemoryBytes      int64   `json:"memoryBytes"`
	MemoryLimitBytes int64   `json:"memoryLimitBytes"`
	NetworkRxBytes   int64   `json:"networkRxBytes"`
	NetworkTxBytes   int64   `json:"networkTxBytes"`
	Pids             int64   `json:"pids"`
	SampledAt        string  `json:"sampledAt"`
}

func (c *Client) Metrics(ctx context.Context, id string) (Metrics, error) {
	var payload struct {
		CPUStats struct {
			CPUUsage struct {
				TotalUsage int64 `json:"total_usage"`
			} `json:"cpu_usage"`
			SystemCPUUsage int64   `json:"system_cpu_usage"`
			OnlineCPUs     int     `json:"online_cpus"`
			PercpuUsage    []int64 `json:"percpu_usage"`
		} `json:"cpu_stats"`
		PreCPUStats struct {
			CPUUsage struct {
				TotalUsage int64 `json:"total_usage"`
			} `json:"cpu_usage"`
			SystemCPUUsage int64 `json:"system_cpu_usage"`
		} `json:"precpu_stats"`
		MemoryStats struct {
			Usage int64            `json:"usage"`
			Limit int64            `json:"limit"`
			Stats map[string]int64 `json:"stats"`
		} `json:"memory_stats"`
		PidsStats struct {
			Current int64 `json:"current"`
		} `json:"pids_stats"`
		Networks map[string]struct {
			RxBytes int64 `json:"rx_bytes"`
			TxBytes int64 `json:"tx_bytes"`
		} `json:"networks"`
	}
	query := url.Values{}
	query.Set("stream", "false")
	query.Set("one-shot", "true")
	if err := c.do(ctx, http.MethodGet, "/containers/"+id+"/stats?"+query.Encode(), nil, &payload); err != nil {
		return Metrics{}, err
	}
	cpuDelta := payload.CPUStats.CPUUsage.TotalUsage - payload.PreCPUStats.CPUUsage.TotalUsage
	systemDelta := payload.CPUStats.SystemCPUUsage - payload.PreCPUStats.SystemCPUUsage
	online := payload.CPUStats.OnlineCPUs
	if online <= 0 {
		online = len(payload.CPUStats.PercpuUsage)
	}
	if online <= 0 {
		online = 1
	}
	cpuPercent := 0.0
	if systemDelta > 0 && cpuDelta > 0 {
		cpuPercent = (float64(cpuDelta) / float64(systemDelta)) * float64(online) * 100
	}
	memory := payload.MemoryStats.Usage
	if cache, ok := payload.MemoryStats.Stats["inactive_file"]; ok && cache > 0 && memory > cache {
		memory -= cache
	}
	var rx, tx int64
	for _, network := range payload.Networks {
		rx += network.RxBytes
		tx += network.TxBytes
	}
	return Metrics{
		CPUPercent:       cpuPercent,
		MemoryBytes:      memory,
		MemoryLimitBytes: payload.MemoryStats.Limit,
		NetworkRxBytes:   rx,
		NetworkTxBytes:   tx,
		Pids:             payload.PidsStats.Current,
		SampledAt:        time.Now().UTC().Format(time.RFC3339),
	}, nil
}

// ExecResult is the captured output of a non-interactive exec.
type ExecResult struct {
	Output   string `json:"output"`
	ExitCode int    `json:"exitCode"`
}

func (c *Client) Exec(ctx context.Context, containerID, command string) (ExecResult, error) {
	createBody := map[string]any{
		"AttachStdout": true,
		"AttachStderr": true,
		"Tty":          false,
		"Cmd":          []string{"/bin/sh", "-c", command},
	}
	var created struct {
		ID string `json:"Id"`
	}
	if err := c.do(ctx, http.MethodPost, "/containers/"+containerID+"/exec", createBody, &created); err != nil {
		return ExecResult{}, err
	}
	if created.ID == "" {
		return ExecResult{}, errors.New("docker did not return an exec id")
	}
	request, err := c.request(ctx, http.MethodPost, "/exec/"+created.ID+"/start", map[string]any{
		"Detach": false,
		"Tty":    false,
	})
	if err != nil {
		return ExecResult{}, err
	}
	request.Header.Set("Content-Type", "application/json")
	response, err := c.http.Do(request)
	if err != nil {
		return ExecResult{}, err
	}
	defer response.Body.Close()
	if response.StatusCode >= 400 {
		return ExecResult{}, apiError(response)
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if err != nil {
		return ExecResult{}, err
	}
	var output strings.Builder
	for _, line := range parseLogStream(data) {
		output.WriteString(line.Line)
		output.WriteByte('\n')
	}
	var inspected struct {
		ExitCode int `json:"ExitCode"`
	}
	_ = c.do(ctx, http.MethodGet, "/exec/"+created.ID+"/json", nil, &inspected)
	return ExecResult{Output: strings.TrimRight(output.String(), "\n"), ExitCode: inspected.ExitCode}, nil
}

// ExecCapture runs a command and returns separate stdout/stderr bytes. It is
// used for database dumps where the output must not be line-normalized.
func (c *Client) ExecCapture(ctx context.Context, containerID, command string, maxBytes int64) ([]byte, string, int, error) {
	if maxBytes <= 0 {
		maxBytes = 256 << 20
	}
	var created struct {
		ID string `json:"Id"`
	}
	if err := c.do(ctx, http.MethodPost, "/containers/"+containerID+"/exec", map[string]any{
		"AttachStdout": true,
		"AttachStderr": true,
		"Tty":          false,
		"Cmd":          []string{"/bin/sh", "-c", command},
	}, &created); err != nil {
		return nil, "", 0, err
	}
	if created.ID == "" {
		return nil, "", 0, errors.New("docker did not return an exec id")
	}
	request, err := c.request(ctx, http.MethodPost, "/exec/"+created.ID+"/start", map[string]any{
		"Detach": false,
		"Tty":    false,
	})
	if err != nil {
		return nil, "", 0, err
	}
	request.Header.Set("Content-Type", "application/json")
	response, err := c.http.Do(request)
	if err != nil {
		return nil, "", 0, err
	}
	defer response.Body.Close()
	if response.StatusCode >= 400 {
		return nil, "", 0, apiError(response)
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, maxBytes+1))
	if err != nil {
		return nil, "", 0, err
	}
	if int64(len(data)) > maxBytes {
		return nil, "", 0, errors.New("backup output exceeded the size limit")
	}
	stdout, stderr := splitLogStream(data)
	var inspected struct {
		ExitCode int `json:"ExitCode"`
	}
	_ = c.do(ctx, http.MethodGet, "/exec/"+created.ID+"/json", nil, &inspected)
	return stdout, string(stderr), inspected.ExitCode, nil
}

func splitLogStream(data []byte) ([]byte, []byte) {
	var stdout, stderr bytes.Buffer
	offset := 0
	for offset+8 <= len(data) {
		streamType := data[offset]
		size := int(data[offset+4])<<24 | int(data[offset+5])<<16 | int(data[offset+6])<<8 | int(data[offset+7])
		if (streamType != 1 && streamType != 2) || size < 0 || offset+8+size > len(data) {
			stdout.Write(data)
			return stdout.Bytes(), stderr.Bytes()
		}
		if streamType == 2 {
			stderr.Write(data[offset+8 : offset+8+size])
		} else {
			stdout.Write(data[offset+8 : offset+8+size])
		}
		offset += 8 + size
	}
	if offset < len(data) {
		stdout.Write(data[offset:])
	}
	return stdout.Bytes(), stderr.Bytes()
}

// CopyToContainer writes a single file into a container directory using the
// Docker archive endpoint.
func (c *Client) CopyToContainer(ctx context.Context, containerID, directory, name string, content []byte) error {
	var buffer bytes.Buffer
	writer := tar.NewWriter(&buffer)
	header := &tar.Header{
		Name: name,
		Mode: 0o644,
		Size: int64(len(content)),
	}
	if err := writer.WriteHeader(header); err != nil {
		return err
	}
	if _, err := writer.Write(content); err != nil {
		return err
	}
	if err := writer.Close(); err != nil {
		return err
	}
	query := url.Values{}
	query.Set("path", directory)
	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodPut,
		c.base+"/"+apiVersion+"/containers/"+containerID+"/archive?"+query.Encode(),
		&buffer,
	)
	if err != nil {
		return err
	}
	request.Header.Set("Content-Type", "application/x-tar")
	response, err := c.http.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode >= 400 {
		return apiError(response)
	}
	return nil
}
