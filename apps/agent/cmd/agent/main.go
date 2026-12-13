package main

import (
	"context"
	"crypto/tls"
	"encoding/base64"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/abarhost/abarhost/apps/agent/internal/agentstate"
	"github.com/abarhost/abarhost/apps/agent/internal/backup"
	"github.com/abarhost/abarhost/apps/agent/internal/controlplane"
	"github.com/abarhost/abarhost/apps/agent/internal/docker"
	"github.com/abarhost/abarhost/apps/agent/internal/policy"
	"github.com/abarhost/abarhost/apps/agent/internal/storage"
	"github.com/abarhost/abarhost/apps/agent/internal/systeminfo"
)

var version = "0.1.0-dev"

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "version":
		fmt.Printf("abarhost-agent %s\n", version)
	case "capabilities":
		fs := flag.NewFlagSet("capabilities", flag.ExitOnError)
		asJSON := fs.Bool("json", false, "print JSON")
		stateDir := fs.String("state-dir", agentstate.DefaultDir(), "state directory")
		_ = fs.Parse(os.Args[2:])
		caps := systeminfo.Detect(version, *stateDir)
		if *asJSON {
			_ = json.NewEncoder(os.Stdout).Encode(caps)
			return
		}
		fmt.Printf("cpus=%d memoryMb=%d diskMb=%d arch=%s os=%s\n", caps.CPUCores, caps.MemoryMB, caps.DiskMB, caps.Arch, caps.OS)
	case "enroll":
		err = enroll(os.Args[2:])
	case "run":
		err = run(os.Args[2:])
	default:
		usage()
		os.Exit(2)
	}
	if err != nil {
		logJSON("error", err.Error(), nil)
		os.Exit(1)
	}
}

func enroll(args []string) error {
	fs := flag.NewFlagSet("enroll", flag.ExitOnError)
	controlPlane := fs.String("control-plane", os.Getenv("ABARHOST_CONTROL_PLANE"), "control plane base URL")
	token := fs.String("token", os.Getenv("ABARHOST_ENROLLMENT_TOKEN"), "one-time enrollment token")
	tokenFile := fs.String("token-file", "", "file containing the enrollment token")
	stateDir := fs.String("state-dir", agentstate.DefaultDir(), "state directory")
	hostname := fs.String("hostname", "", "reported hostname")
	_ = fs.Parse(args)

	rawToken, err := readToken(*token, *tokenFile)
	if err != nil {
		return err
	}
	if *controlPlane == "" {
		return errors.New("--control-plane is required")
	}
	if err := validateControlPlane(*controlPlane); err != nil {
		return err
	}
	if *hostname == "" {
		*hostname, _ = os.Hostname()
	}
	client := controlplane.New(*controlPlane)
	caps := systeminfo.Detect(version, *stateDir)
	response, err := client.Enroll(rawToken, *hostname, caps)
	if err != nil {
		return fmt.Errorf("enrollment failed: %w", err)
	}
	state := agentstate.State{
		ServerID:     response.ServerID,
		AgentID:      response.AgentID,
		Credential:   response.Credential,
		ControlPlane: *controlPlane,
	}
	if err := agentstate.Save(*stateDir, state); err != nil {
		return fmt.Errorf("saving agent state: %w", err)
	}
	logJSON("info", "agent enrolled", map[string]any{
		"serverId": response.ServerID,
		"agentId":  response.AgentID,
		"arch":     caps.Arch,
	})
	return nil
}

func run(args []string) error {
	fs := flag.NewFlagSet("run", flag.ExitOnError)
	controlPlane := fs.String("control-plane", "", "control plane base URL (defaults to enrolled state)")
	token := fs.String("token", os.Getenv("ABARHOST_ENROLLMENT_TOKEN"), "one-time enrollment token when not enrolled")
	tokenFile := fs.String("token-file", "", "file containing the enrollment token")
	stateDir := fs.String("state-dir", agentstate.DefaultDir(), "state directory")
	hostname := fs.String("hostname", "", "reported hostname")
	once := fs.Bool("once", false, "heartbeat, process available operations once, and exit")
	_ = fs.Parse(args)

	state, err := agentstate.Load(*stateDir)
	if errors.Is(err, agentstate.ErrNoState) {
		rawToken, tokenErr := readToken(*token, *tokenFile)
		if tokenErr != nil {
			return fmt.Errorf("agent is not enrolled and no enrollment token was provided: %w", tokenErr)
		}
		if *controlPlane == "" {
			return errors.New("--control-plane is required for first enrollment")
		}
		if err := enroll([]string{
			"--control-plane", *controlPlane,
			"--token", rawToken,
			"--state-dir", *stateDir,
			"--hostname", *hostname,
		}); err != nil {
			return err
		}
		state, err = agentstate.Load(*stateDir)
		if err != nil {
			return err
		}
	} else if err != nil {
		return err
	}
	if *controlPlane == "" {
		*controlPlane = state.ControlPlane
	}
	if err := validateControlPlane(*controlPlane); err != nil {
		return err
	}

	client := controlplane.New(*controlPlane)
	client.Credential = state.Credential
	caps := systeminfo.Detect(version, *stateDir)
	volumeManager := storage.New("")
	dockerClient, dockerErr := docker.New("")
	builderClient := dockerClient
	if builderHost := os.Getenv("ABARHOST_BUILDER_DOCKER_HOST"); builderHost != "" {
		remote, err := docker.New(builderHost)
		if err != nil {
			logJSON("warn", "isolated builder is unavailable; builds will use the runtime daemon", map[string]any{"error": err.Error()})
		} else {
			pingContext, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			if err := remote.Ping(pingContext); err != nil {
				logJSON("warn", "isolated builder ping failed; builds will use the runtime daemon", map[string]any{"error": err.Error()})
			} else {
				builderClient = remote
				logJSON("info", "isolated builder connected", map[string]any{"host": builderHost})
			}
			cancel()
		}
	}
	if dockerErr != nil {
		logJSON("warn", "docker is unavailable; container operations will fail", map[string]any{"error": dockerErr.Error()})
	} else {
		pingContext, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		if err := dockerClient.Ping(pingContext); err != nil {
			logJSON("warn", "docker ping failed; container operations may fail", map[string]any{"error": err.Error()})
			dockerClient = nil
		}
		cancel()
	}
	logJSON("info", "agent started", map[string]any{
		"serverId": state.ServerID,
		"version":  version,
		"arch":     caps.Arch,
		"docker":   dockerClient != nil,
		"builder":  builderClient != nil && builderClient != dockerClient,
	})

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)

	if *once {
		if _, err := heartbeatAndDrain(client, dockerClient, builderClient, volumeManager, caps, state.ServerID); err != nil {
			return err
		}
		return nil
	}

	heartbeatErrors := make(chan error, 1)
	go func() {
		for {
			next, err := heartbeatOnce(client, dockerClient, caps, state.ServerID)
			if err != nil {
				if isAuthError(err) {
					heartbeatErrors <- err
					return
				}
				logJSON("warn", "heartbeat failed; retrying", map[string]any{"error": err.Error()})
				next = 15 * time.Second
			}
			select {
			case <-stop:
				return
			case <-time.After(next):
			}
		}
	}()

	for {
		select {
		case err := <-heartbeatErrors:
			return fmt.Errorf("agent credential rejected: %w", err)
		case <-stop:
			logJSON("info", "agent stopping", nil)
			return nil
		default:
		}
		operation, err := client.NextOperation()
		if err != nil {
			if isAuthError(err) {
				return fmt.Errorf("agent credential rejected: %w", err)
			}
			logJSON("warn", "operation poll failed; retrying", map[string]any{"error": err.Error()})
			time.Sleep(10 * time.Second)
			continue
		}
		if operation == nil {
			time.Sleep(2 * time.Second)
			continue
		}
		execute(client, dockerClient, builderClient, volumeManager, operation, caps)
	}
}

func heartbeatOnce(client *controlplane.Client, dockerClient *docker.Client, caps systeminfo.Capabilities, serverID string) (time.Duration, error) {
	reports := collectContainers(dockerClient)
	heartbeat, err := client.Heartbeat(caps, reports)
	if err != nil {
		return 0, err
	}
	if heartbeat.MaintenanceMode {
		logJSON("info", "server is in maintenance mode", map[string]any{"serverId": serverID})
	}
	interval := heartbeat.HeartbeatIntervalSecond
	if interval <= 0 {
		interval = 15
	}
	return time.Duration(interval) * time.Second, nil
}

func heartbeatAndDrain(client *controlplane.Client, dockerClient *docker.Client, builderClient *docker.Client, volumes *storage.Manager, caps systeminfo.Capabilities, serverID string) (time.Duration, error) {
	interval, err := heartbeatOnce(client, dockerClient, caps, serverID)
	if err != nil {
		return 0, err
	}
	for index := 0; index < 20; index++ {
		operation, err := client.NextOperation()
		if err != nil {
			return 0, err
		}
		if operation == nil {
			break
		}
		execute(client, dockerClient, builderClient, volumes, operation, caps)
	}
	return interval, nil
}

func collectContainers(client *docker.Client) []controlplane.ContainerReport {
	if client == nil {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	containers, err := client.ListManaged(ctx)
	if err != nil {
		logJSON("warn", "failed to list managed containers", map[string]any{"error": err.Error()})
		return nil
	}
	reports := make([]controlplane.ContainerReport, 0, len(containers))
	for _, container := range containers {
		serviceID := container.Labels["abarhost.service_id"]
		if serviceID == "" {
			continue
		}
		report := controlplane.ContainerReport{
			ServiceID:   serviceID,
			ContainerID: container.ID,
			State:       container.State,
		}
		if state, err := client.Inspect(ctx, container.ID); err == nil {
			report.State = state.Status
			report.OOMKilled = state.OOMKilled
			report.ExitCode = state.ExitCode
			report.RestartCount = state.RestartCount
			report.Health = state.Health
		}
		reports = append(reports, report)
		if len(reports) >= 200 {
			break
		}
	}
	return reports
}

func execute(client *controlplane.Client, dockerClient *docker.Client, builderClient *docker.Client, volumes *storage.Manager, operation *controlplane.Operation, caps systeminfo.Capabilities) {
	logJSON("info", "executing operation", map[string]any{"operationId": operation.ID, "type": operation.Type})
	if operation.Type == "AGENT_PROBE" {
		report(client, operation.ID, "SUCCEEDED", map[string]any{
			"capabilities": caps,
			"probedAt":     time.Now().UTC().Format(time.RFC3339),
		}, "", "")
		return
	}
	if dockerClient == nil {
		report(client, operation.ID, "FAILED", nil, "DOCKER_UNAVAILABLE", "Docker Engine is not reachable on this server.")
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Minute)
	defer cancel()

	switch operation.Type {
	case "CREATE_VOLUME":
		createVolume(ctx, client, volumes, operation)
	case "RESIZE_VOLUME":
		resizeVolume(ctx, client, volumes, operation)
	case "DELETE_VOLUME":
		deleteVolume(ctx, client, volumes, operation)
	case "LIST_VOLUME_FILES":
		listVolumeFiles(ctx, client, volumes, operation)
	case "READ_VOLUME_FILE":
		readVolumeFile(ctx, client, volumes, operation)
	case "WRITE_VOLUME_FILE":
		writeVolumeFile(ctx, client, volumes, operation)
	case "DELETE_VOLUME_FILE":
		deleteVolumeFile(ctx, client, volumes, operation)
	case "DEPLOY_RELEASE":
		deployRelease(ctx, client, dockerClient, builderClient, operation)
	case "APPLY_ROUTE":
		reconcileRoutes(ctx, client, dockerClient, operation)
	case "FETCH_LOGS":
		fetchLogs(ctx, client, dockerClient, operation)
	case "FETCH_METRICS":
		fetchMetrics(ctx, client, dockerClient, operation)
	case "EXEC_COMMAND":
		execCommand(ctx, client, dockerClient, operation)
	case "CREATE_BACKUP":
		createBackup(ctx, client, dockerClient, operation)
	case "RESTORE_BACKUP":
		restoreBackup(ctx, client, dockerClient, operation)
	case "CREATE_SERVICE":
		createOrApplyService(ctx, client, dockerClient, operation, false)
	case "APPLY_CONFIG":
		createOrApplyService(ctx, client, dockerClient, operation, true)
	case "START_SERVICE", "STOP_SERVICE", "RESTART_SERVICE", "DELETE_SERVICE":
		controlService(ctx, client, dockerClient, operation)
	default:
		report(client, operation.ID, "FAILED", nil, "AGENT_UNSUPPORTED_OPERATION", "This agent version does not support the requested operation.")
	}
}

func deployRelease(ctx context.Context, client *controlplane.Client, dockerClient *docker.Client, builderClient *docker.Client, operation *controlplane.Operation) {
	deploymentID := stringValue(operation.Payload, "deploymentId")
	imageTag := stringValue(operation.Payload, "imageTag")
	if deploymentID == "" || imageTag == "" {
		report(client, operation.ID, "FAILED", nil, "DEPLOYMENT_PAYLOAD_INVALID", "Missing deployment id or image tag")
		return
	}
	source, err := client.DeploymentSource(deploymentID)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "DEPLOYMENT_SOURCE_FAILED", err.Error())
		return
	}
	if builderClient == nil {
		builderClient = dockerClient
	}
	logs, err := builderClient.BuildImage(ctx, source, imageTag)
	if err != nil {
		report(client, operation.ID, "FAILED", map[string]any{"buildLog": logs}, "BUILD_FAILED", err.Error())
		return
	}
	isolated := builderClient != dockerClient
	if isolated {
		stream, err := builderClient.ExportImage(ctx, imageTag)
		if err != nil {
			report(client, operation.ID, "FAILED", map[string]any{"buildLog": logs}, "BUILD_ARTIFACT_EXPORT_FAILED", err.Error())
			return
		}
		err = dockerClient.ImportImage(ctx, stream)
		_ = stream.Close()
		if err != nil {
			report(client, operation.ID, "FAILED", map[string]any{"buildLog": logs}, "BUILD_ARTIFACT_IMPORT_FAILED", err.Error())
			return
		}
		logs += "\n[abarhost] image built on isolated builder and imported into runtime daemon\n"
	}
	digest, _ := dockerClient.ImageDigest(ctx, imageTag)
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"buildLog":      logs,
		"imageTag":      imageTag,
		"imageDigest":   digest,
		"isolatedBuild": isolated,
	}, "", "")
}

type resolvedRoute struct {
	route controlplane.Route
	ip    string
	id    string
}

func safeRouteID(fqdn string) string {
	replacer := strings.NewReplacer(".", "-", "*", "wildcard", "_", "-")
	id := replacer.Replace(fqdn)
	if len(id) > 60 {
		id = id[:60]
	}
	return strings.Trim(id, "-")
}

func routeRule(route controlplane.Route) string {
	if route.Wildcard {
		base := strings.TrimPrefix(route.FQDN, "*.")
		return fmt.Sprintf("HostRegexp(`^[a-zA-Z0-9-]+\\.%s$`)", regexp.QuoteMeta(base))
	}
	return fmt.Sprintf("Host(`%s`)", route.FQDN)
}

func reconcileRoutes(ctx context.Context, client *controlplane.Client, dockerClient *docker.Client, operation *controlplane.Operation) {
	desired, err := client.Routes()
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "ROUTES_FETCH_FAILED", err.Error())
		return
	}
	directory := os.Getenv("ABARHOST_TRAEFIK_DIR")
	if directory == "" {
		directory = "/var/lib/abarhost/traefik"
	}
	certDirectory := filepath.Join(directory, "certs")
	if err := os.MkdirAll(certDirectory, 0o700); err != nil {
		report(client, operation.ID, "FAILED", nil, "TRAEFIK_CONFIG_FAILED", err.Error())
		return
	}

	resolved := make([]resolvedRoute, 0, len(desired.Routes))
	for _, route := range desired.Routes {
		if route.InternalPort <= 0 {
			continue
		}
		var state docker.ContainerState
		var found bool
		if route.ContainerID != "" {
			state, err = dockerClient.Inspect(ctx, route.ContainerID)
			found = err == nil
		} else if route.ContainerName != "" {
			state, found, err = dockerClient.InspectByName(ctx, route.ContainerName)
		} else {
			continue
		}
		if err != nil || !found || !state.Running || state.IPAddress == "" {
			continue
		}
		id := safeRouteID(route.FQDN)
		if route.Certificate != nil {
			if _, err := tls.X509KeyPair([]byte(route.Certificate.CertPEM), []byte(route.Certificate.KeyPEM)); err != nil {
				route.Certificate = nil
			} else {
				if err := os.WriteFile(filepath.Join(certDirectory, id+".crt"), []byte(route.Certificate.CertPEM), 0o600); err != nil {
					report(client, operation.ID, "FAILED", nil, "TRAEFIK_CONFIG_FAILED", err.Error())
					return
				}
				if err := os.WriteFile(filepath.Join(certDirectory, id+".key"), []byte(route.Certificate.KeyPEM), 0o600); err != nil {
					report(client, operation.ID, "FAILED", nil, "TRAEFIK_CONFIG_FAILED", err.Error())
					return
				}
			}
		}
		resolved = append(resolved, resolvedRoute{route: route, ip: state.IPAddress, id: id})
	}

	httpsPort := os.Getenv("ABARHOST_TRAEFIK_HTTPS_PORT")
	if httpsPort == "" {
		httpsPort = "8443"
	}
	hasChallenge := desired.ACMEChallengeTarget != ""
	var config strings.Builder
	config.WriteString("http:\n  routers:\n")
	if len(resolved) == 0 && !hasChallenge {
		config.WriteString("    {}\n")
	} else {
		for _, item := range resolved {
			rule := routeRule(item.route)
			fmt.Fprintf(&config, "    %s-http:\n      rule: %q\n      entryPoints: [\"web\"]\n      service: %q\n", item.id, rule, item.id)
			if item.route.Certificate != nil {
				fmt.Fprintf(&config, "      middlewares: [%q]\n", item.id+"-redirect")
				fmt.Fprintf(&config, "    %s-https:\n      rule: %q\n      entryPoints: [\"websecure\"]\n      service: %q\n      middlewares: [%q]\n      tls: {}\n", item.id, rule, item.id, item.id+"-hsts")
			}
		}
		if hasChallenge {
			config.WriteString("    acme-challenge:\n      rule: \"PathPrefix(`/.well-known/acme-challenge/`)\"\n      entryPoints: [\"web\"]\n      priority: 100\n      service: \"acme-challenge\"\n      middlewares: [\"acme-rewrite\"]\n")
		}
	}
	config.WriteString("  services:\n")
	if len(resolved) == 0 && !hasChallenge {
		config.WriteString("    {}\n")
	} else {
		for _, item := range resolved {
			fmt.Fprintf(&config, "    %s:\n      loadBalancer:\n        servers:\n          - url: %q\n", item.id, fmt.Sprintf("http://%s:%d", item.ip, item.route.InternalPort))
		}
		if hasChallenge {
			fmt.Fprintf(&config, "    acme-challenge:\n      loadBalancer:\n        servers:\n          - url: %q\n", desired.ACMEChallengeTarget)
		}
	}
	config.WriteString("  middlewares:\n")
	wroteMiddleware := false
	for _, item := range resolved {
		if item.route.Certificate == nil {
			continue
		}
		wroteMiddleware = true
		fmt.Fprintf(&config, "    %s-hsts:\n      headers:\n        stsSeconds: 31536000\n        stsIncludeSubdomains: true\n        contentTypeNosniff: true\n        frameDeny: true\n", item.id)
		fmt.Fprintf(&config, "    %s-redirect:\n      redirectScheme:\n        scheme: https\n        port: %q\n        permanent: true\n", item.id, httpsPort)
	}
	if hasChallenge {
		wroteMiddleware = true
		config.WriteString("    acme-rewrite:\n      replacePathRegex:\n        regex: \"^/.well-known/acme-challenge/(.*)\"\n        replacement: \"/api/acme-challenge/$1\"\n")
	}
	if !wroteMiddleware {
		config.WriteString("    {}\n")
	}
	config.WriteString("tls:\n  certificates:\n")
	wroteCertificate := false
	for _, item := range resolved {
		if item.route.Certificate == nil {
			continue
		}
		wroteCertificate = true
		fmt.Fprintf(&config, "    - certFile: %q\n      keyFile: %q\n", filepath.Join("/etc/traefik/certs", item.id+".crt"), filepath.Join("/etc/traefik/certs", item.id+".key"))
	}
	if !wroteCertificate {
		config.WriteString("    []\n")
	}

	target := filepath.Join(directory, "dynamic.yml")
	if err := os.WriteFile(target+".tmp", []byte(config.String()), 0o600); err != nil {
		report(client, operation.ID, "FAILED", nil, "TRAEFIK_CONFIG_FAILED", err.Error())
		return
	}
	if err := os.Rename(target+".tmp", target); err != nil {
		report(client, operation.ID, "FAILED", nil, "TRAEFIK_CONFIG_FAILED", err.Error())
		return
	}

	var traefikID string
	if len(resolved) > 0 || hasChallenge {
		if !dockerClient.ImageExists(ctx, "traefik:v3.5") {
			if err := dockerClient.PullImage(ctx, "traefik:v3.5"); err != nil {
				report(client, operation.ID, "FAILED", nil, "TRAEFIK_IMAGE_UNAVAILABLE", err.Error())
				return
			}
		}
		httpPort := os.Getenv("ABARHOST_TRAEFIK_HTTP_PORT")
		if httpPort == "" {
			httpPort = "8080"
		}
		spec := docker.ContainerSpec{
			Name:        "abarhost-traefik",
			Image:       "traefik:v3.5",
			NetworkMode: "host",
			Command: []string{
				"--entrypoints.web.address=:" + httpPort,
				"--entrypoints.websecure.address=:" + httpsPort,
				"--providers.file.filename=/etc/traefik/dynamic.yml",
				"--providers.file.watch=true",
				"--log.level=INFO",
				"--accesslog=true",
			},
			Labels: map[string]string{
				"abarhost.managed":   "true",
				"abarhost.component": "traefik",
			},
			Mounts: []docker.Mount{{Source: directory, Destination: "/etc/traefik"}},
		}
		id, err := dockerClient.EnsureContainer(ctx, spec)
		if err != nil {
			report(client, operation.ID, "FAILED", nil, "TRAEFIK_CONTAINER_FAILED", err.Error())
			return
		}
		if err := dockerClient.Start(ctx, id); err != nil {
			report(client, operation.ID, "FAILED", nil, "TRAEFIK_START_FAILED", err.Error())
			return
		}
		traefikID = id
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"revision":   desired.Revision,
		"routes":     len(resolved),
		"traefikId":  traefikID,
		"configPath": target,
	}, "", "")
}

func containerTarget(ctx context.Context, client *controlplane.Client, operation *controlplane.Operation) (string, error) {
	if containerID := stringValue(operation.Payload, "containerId"); containerID != "" {
		return containerID, nil
	}
	serviceID := stringValue(operation.Payload, "serviceId")
	if serviceID == "" {
		return "", errors.New("serviceId or containerId is required")
	}
	config, err := client.ServiceConfig(serviceID)
	if err != nil {
		return "", err
	}
	if config.ContainerName == "" {
		return "", errors.New("service has no container")
	}
	return config.ContainerName, nil
}

func fetchLogs(ctx context.Context, client *controlplane.Client, dockerClient *docker.Client, operation *controlplane.Operation) {
	target, err := containerTarget(ctx, client, operation)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "CONTAINER_NOT_FOUND", err.Error())
		return
	}
	tail := intValue(operation.Payload, "tail")
	lines, err := dockerClient.Logs(ctx, target, tail)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "LOGS_FETCH_FAILED", err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"containerId": target,
		"lines":       lines,
	}, "", "")
}

func fetchMetrics(ctx context.Context, client *controlplane.Client, dockerClient *docker.Client, operation *controlplane.Operation) {
	target, err := containerTarget(ctx, client, operation)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "CONTAINER_NOT_FOUND", err.Error())
		return
	}
	metrics, err := dockerClient.Metrics(ctx, target)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "METRICS_FETCH_FAILED", err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"containerId": target,
		"metrics":     metrics,
	}, "", "")
}

func execCommand(ctx context.Context, client *controlplane.Client, dockerClient *docker.Client, operation *controlplane.Operation) {
	command := stringValue(operation.Payload, "command")
	if command == "" || len(command) > 2000 {
		report(client, operation.ID, "FAILED", nil, "COMMAND_INVALID", "Command must be between 1 and 2000 bytes")
		return
	}
	target, err := containerTarget(ctx, client, operation)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "CONTAINER_NOT_FOUND", err.Error())
		return
	}
	execCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	result, err := dockerClient.Exec(execCtx, target, command)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "COMMAND_FAILED", err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"containerId": target,
		"output":      result.Output,
		"exitCode":    result.ExitCode,
	}, "", "")
}

func createBackup(ctx context.Context, client *controlplane.Client, dockerClient *docker.Client, operation *controlplane.Operation) {
	key, err := backup.DecodeKey(stringValue(operation.Payload, "encryptionKey"))
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "BACKUP_KEY_INVALID", err.Error())
		return
	}
	strategy := stringValue(operation.Payload, "strategy")
	var payload []byte
	switch strategy {
	case "NATIVE_LOGICAL":
		target, err := containerTarget(ctx, client, operation)
		if err != nil {
			report(client, operation.ID, "FAILED", nil, "CONTAINER_NOT_FOUND", err.Error())
			return
		}
		stdout, stderr, exitCode, err := dockerClient.ExecCapture(ctx, target, stringValue(operation.Payload, "command"), 256<<20)
		if err != nil {
			report(client, operation.ID, "FAILED", nil, "BACKUP_DUMP_FAILED", err.Error())
			return
		}
		if exitCode != 0 {
			report(client, operation.ID, "FAILED", nil, "BACKUP_DUMP_FAILED", strings.TrimSpace(stderr))
			return
		}
		compressed, err := backup.Gzip(stdout)
		if err != nil {
			report(client, operation.ID, "FAILED", nil, "BACKUP_COMPRESS_FAILED", err.Error())
			return
		}
		payload = compressed
	case "VOLUME_SNAPSHOT":
		volumePath := stringValue(operation.Payload, "volumePath")
		if volumePath == "" {
			report(client, operation.ID, "FAILED", nil, "BACKUP_VOLUME_MISSING", "Backup volume path is missing")
			return
		}
		archive, err := backup.TarGz(volumePath)
		if err != nil {
			report(client, operation.ID, "FAILED", nil, "BACKUP_ARCHIVE_FAILED", err.Error())
			return
		}
		payload = archive
	default:
		report(client, operation.ID, "FAILED", nil, "BACKUP_STRATEGY_UNSUPPORTED", "Unsupported backup strategy")
		return
	}
	encrypted, err := backup.Encrypt(payload, key)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "BACKUP_ENCRYPT_FAILED", err.Error())
		return
	}
	if len(encrypted) > 256<<20 {
		report(client, operation.ID, "FAILED", nil, "BACKUP_TOO_LARGE", "Backup exceeds the 256 MiB limit")
		return
	}
	checksum := backup.Checksum(encrypted)
	if err := backup.Upload(ctx, stringValue(operation.Payload, "uploadUrl"), encrypted); err != nil {
		report(client, operation.ID, "FAILED", nil, "BACKUP_UPLOAD_FAILED", err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"sizeBytes": len(encrypted),
		"checksum":  checksum,
		"strategy":  strategy,
	}, "", "")
}

func restoreBackup(ctx context.Context, client *controlplane.Client, dockerClient *docker.Client, operation *controlplane.Operation) {
	key, err := backup.DecodeKey(stringValue(operation.Payload, "encryptionKey"))
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "BACKUP_KEY_INVALID", err.Error())
		return
	}
	encrypted, err := backup.Download(ctx, stringValue(operation.Payload, "downloadUrl"), 512<<20)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "BACKUP_DOWNLOAD_FAILED", err.Error())
		return
	}
	expected := stringValue(operation.Payload, "checksum")
	if expected != "" && backup.Checksum(encrypted) != expected {
		report(client, operation.ID, "FAILED", nil, "BACKUP_CHECKSUM_MISMATCH", "Downloaded backup checksum does not match")
		return
	}
	payload, err := backup.Decrypt(encrypted, key)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "BACKUP_DECRYPT_FAILED", err.Error())
		return
	}
	strategy := stringValue(operation.Payload, "strategy")
	switch strategy {
	case "NATIVE_LOGICAL":
		sql, err := backup.Gunzip(payload)
		if err != nil {
			report(client, operation.ID, "FAILED", nil, "BACKUP_DECOMPRESS_FAILED", err.Error())
			return
		}
		target, err := containerTarget(ctx, client, operation)
		if err != nil {
			report(client, operation.ID, "FAILED", nil, "CONTAINER_NOT_FOUND", err.Error())
			return
		}
		name := fmt.Sprintf("abarhost-restore-%d.sql", time.Now().UnixNano())
		if err := dockerClient.CopyToContainer(ctx, target, "/tmp", name, sql); err != nil {
			report(client, operation.ID, "FAILED", nil, "BACKUP_COPY_FAILED", err.Error())
			return
		}
		command := fmt.Sprintf(`psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /tmp/%s; status=$?; rm -f /tmp/%s; exit $status`, name, name)
		_, stderr, exitCode, err := dockerClient.ExecCapture(ctx, target, command, 64<<20)
		if err != nil {
			report(client, operation.ID, "FAILED", nil, "BACKUP_RESTORE_FAILED", err.Error())
			return
		}
		if exitCode != 0 {
			report(client, operation.ID, "FAILED", nil, "BACKUP_RESTORE_FAILED", strings.TrimSpace(stderr))
			return
		}
	case "VOLUME_SNAPSHOT":
		volumePath := stringValue(operation.Payload, "volumePath")
		if volumePath == "" {
			report(client, operation.ID, "FAILED", nil, "BACKUP_VOLUME_MISSING", "Restore volume path is missing")
			return
		}
		if err := backup.ExtractTarGz(payload, volumePath); err != nil {
			report(client, operation.ID, "FAILED", nil, "BACKUP_RESTORE_FAILED", err.Error())
			return
		}
	default:
		report(client, operation.ID, "FAILED", nil, "BACKUP_STRATEGY_UNSUPPORTED", "Unsupported restore strategy")
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"restoreId": stringValue(operation.Payload, "restoreId"),
		"strategy":  strategy,
	}, "", "")
}

func createVolume(ctx context.Context, client *controlplane.Client, volumes *storage.Manager, operation *controlplane.Operation) {
	workspaceID := stringValue(operation.Payload, "workspaceId")
	volumeID := stringValue(operation.Payload, "volumeId")
	sizeMB := intValue(operation.Payload, "sizeMb")
	if err := volumes.Create(ctx, workspaceID, volumeID, sizeMB); err != nil {
		code := "VOLUME_CREATE_FAILED"
		if errors.Is(err, storage.ErrUnsupported) {
			code = "QUOTA_UNSUPPORTED"
		}
		report(client, operation.ID, "FAILED", nil, code, err.Error())
		return
	}
	if owner := stringValue(operation.Payload, "runAsUser"); owner != "" {
		parts := strings.SplitN(owner, ":", 2)
		uid, uidErr := strconv.Atoi(parts[0])
		gid := uid
		if len(parts) == 2 {
			gid, _ = strconv.Atoi(parts[1])
		}
		if uidErr != nil || uid < 0 || gid < 0 {
			report(client, operation.ID, "FAILED", nil, "VOLUME_OWNER_INVALID", "Invalid volume owner")
			return
		}
		if err := volumes.Chown(workspaceID, volumeID, uid, gid); err != nil {
			report(client, operation.ID, "FAILED", nil, "VOLUME_CHOWN_FAILED", err.Error())
			return
		}
	}
	path, _ := volumes.MountPath(workspaceID, volumeID)
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"volumeId":     volumeID,
		"mountPath":    path,
		"sizeMb":       sizeMB,
		"quotaBackend": volumes.Backend(),
	}, "", "")
}

func resizeVolume(ctx context.Context, client *controlplane.Client, volumes *storage.Manager, operation *controlplane.Operation) {
	workspaceID := stringValue(operation.Payload, "workspaceId")
	volumeID := stringValue(operation.Payload, "volumeId")
	sizeMB := intValue(operation.Payload, "sizeMb")
	if err := volumes.Resize(ctx, workspaceID, volumeID, sizeMB); err != nil {
		code := "VOLUME_RESIZE_FAILED"
		if errors.Is(err, storage.ErrUnsupported) {
			code = "QUOTA_UNSUPPORTED"
		}
		report(client, operation.ID, "FAILED", nil, code, err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"volumeId":     volumeID,
		"sizeMb":       sizeMB,
		"quotaBackend": volumes.Backend(),
	}, "", "")
}

func fileErrorCode(err error) string {
	switch {
	case errors.Is(err, storage.ErrPathUnsafe):
		return "PATH_UNSAFE"
	case errors.Is(err, storage.ErrProtected):
		return "PATH_PROTECTED"
	case errors.Is(err, storage.ErrNotFound):
		return "FILE_NOT_FOUND"
	case errors.Is(err, storage.ErrTooLarge):
		return "FILE_TOO_LARGE"
	case errors.Is(err, storage.ErrIsDir):
		return "PATH_IS_DIRECTORY"
	default:
		return "FILE_OPERATION_FAILED"
	}
}

func listVolumeFiles(ctx context.Context, client *controlplane.Client, volumes *storage.Manager, operation *controlplane.Operation) {
	workspaceID := stringValue(operation.Payload, "workspaceId")
	volumeID := stringValue(operation.Payload, "volumeId")
	files, err := volumes.ListFiles(workspaceID, volumeID, stringValue(operation.Payload, "path"))
	if err != nil {
		report(client, operation.ID, "FAILED", nil, fileErrorCode(err), err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{"entries": files}, "", "")
}

func readVolumeFile(ctx context.Context, client *controlplane.Client, volumes *storage.Manager, operation *controlplane.Operation) {
	workspaceID := stringValue(operation.Payload, "workspaceId")
	volumeID := stringValue(operation.Payload, "volumeId")
	data, err := volumes.ReadFile(workspaceID, volumeID, stringValue(operation.Payload, "path"))
	if err != nil {
		report(client, operation.ID, "FAILED", nil, fileErrorCode(err), err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"contentBase64": base64.StdEncoding.EncodeToString(data),
		"size":          len(data),
	}, "", "")
}

func writeVolumeFile(ctx context.Context, client *controlplane.Client, volumes *storage.Manager, operation *controlplane.Operation) {
	workspaceID := stringValue(operation.Payload, "workspaceId")
	volumeID := stringValue(operation.Payload, "volumeId")
	data, err := base64.StdEncoding.DecodeString(stringValue(operation.Payload, "contentBase64"))
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "INVALID_CONTENT", "File content is not valid base64")
		return
	}
	if err := volumes.WriteFile(workspaceID, volumeID, stringValue(operation.Payload, "path"), data); err != nil {
		report(client, operation.ID, "FAILED", nil, fileErrorCode(err), err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{"ok": true, "size": len(data)}, "", "")
}

func deleteVolumeFile(ctx context.Context, client *controlplane.Client, volumes *storage.Manager, operation *controlplane.Operation) {
	workspaceID := stringValue(operation.Payload, "workspaceId")
	volumeID := stringValue(operation.Payload, "volumeId")
	if err := volumes.DeleteFile(workspaceID, volumeID, stringValue(operation.Payload, "path")); err != nil {
		report(client, operation.ID, "FAILED", nil, fileErrorCode(err), err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{"ok": true}, "", "")
}

func deleteVolume(ctx context.Context, client *controlplane.Client, volumes *storage.Manager, operation *controlplane.Operation) {
	workspaceID := stringValue(operation.Payload, "workspaceId")
	volumeID := stringValue(operation.Payload, "volumeId")
	if err := volumes.Remove(ctx, workspaceID, volumeID); err != nil {
		report(client, operation.ID, "FAILED", nil, "VOLUME_DELETE_FAILED", err.Error())
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{"volumeId": volumeID, "removed": true}, "", "")
}

func createOrApplyService(ctx context.Context, client *controlplane.Client, dockerClient *docker.Client, operation *controlplane.Operation, recreate bool) {
	serviceID := stringValue(operation.Payload, "serviceId")
	config, err := client.ServiceConfig(serviceID)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "CONFIG_FETCH_FAILED", err.Error())
		return
	}
	if config.ContainerName == "" || config.Image == "" {
		report(client, operation.ID, "FAILED", nil, "INVALID_SERVICE_CONFIG", "Service config is missing image or container name.")
		return
	}
	env := make([]string, 0, len(config.Env))
	for key, value := range config.Env {
		env = append(env, key+"="+value)
	}
	mounts := make([]docker.Mount, 0, len(config.Volumes))
	policyMounts := make([]policy.Mount, 0, len(config.Volumes))
	for _, volume := range config.Volumes {
		mounts = append(mounts, docker.Mount{
			Source:      volume.Source,
			Destination: volume.Destination,
			ReadOnly:    volume.ReadOnly,
		})
		policyMounts = append(policyMounts, policy.Mount{
			Source:      volume.Source,
			Destination: volume.Destination,
			ReadOnly:    volume.ReadOnly,
		})
	}
	policySpec := policy.Spec{
		Image:       config.Image,
		MemoryMB:    config.MemoryMB,
		MilliCPU:    config.CPUMillicores,
		PidsLimit:   512,
		NetworkMode: config.NetworkName,
		Mounts:      policyMounts,
	}
	if err := policy.Validate(policySpec); err != nil {
		report(client, operation.ID, "FAILED", nil, "POLICY_REJECTED", err.Error())
		return
	}

	if recreate {
		existingID := stringValue(operation.Payload, "containerId")
		if existingID != "" {
			_ = dockerClient.Remove(ctx, existingID)
		} else if _, found, inspectErr := dockerClient.InspectByName(ctx, config.ContainerName); inspectErr == nil && found {
			_ = dockerClient.Remove(ctx, config.ContainerName)
		}
	}

	if err := dockerClient.EnsureNetwork(ctx, config.NetworkName); err != nil {
		report(client, operation.ID, "FAILED", nil, "NETWORK_CREATE_FAILED", err.Error())
		return
	}
	if !dockerClient.ImageExists(ctx, config.Image) {
		if err := dockerClient.PullImage(ctx, config.Image); err != nil {
			report(client, operation.ID, "FAILED", nil, "IMAGE_PULL_FAILED", err.Error())
			return
		}
	}
	imageDigest, digestErr := dockerClient.ImageDigest(ctx, config.Image)
	if digestErr != nil {
		imageDigest = ""
	}
	spec := docker.ContainerSpec{
		Name:         config.ContainerName,
		Image:        config.Image,
		CPUMillis:    config.CPUMillicores,
		MemoryMB:     config.MemoryMB,
		PidsLimit:    512,
		InternalPort: config.InternalPort,
		User:         config.RunAsUser,
		Command:      config.Command,
		NetworkMode:  config.NetworkName,
		Labels: map[string]string{
			"abarhost.managed":        "true",
			"abarhost.workspace_id":   config.WorkspaceID,
			"abarhost.project_id":     config.ProjectID,
			"abarhost.environment_id": config.EnvironmentID,
			"abarhost.service_id":     config.ServiceID,
			"abarhost.operation_id":   operation.ID,
		},
		Env:    env,
		Mounts: mounts,
		// Images that drop privileges from their entrypoint need the standard
		// Docker capabilities; everything else stays dropped.
		CapAdd: []string{"CHOWN", "SETUID", "SETGID", "DAC_OVERRIDE", "FOWNER"},
	}
	containerID, err := dockerClient.EnsureContainer(ctx, spec)
	if err != nil {
		report(client, operation.ID, "FAILED", nil, "CONTAINER_CREATE_FAILED", err.Error())
		return
	}
	if err := dockerClient.Start(ctx, containerID); err != nil {
		report(client, operation.ID, "FAILED", nil, "CONTAINER_START_FAILED", err.Error())
		return
	}
	state, err := dockerClient.Inspect(ctx, containerID)
	if err != nil {
		report(client, operation.ID, "SUCCEEDED", map[string]any{"containerId": containerID, "state": "unknown", "configVersion": config.ConfigVersion}, "", "")
		return
	}
	result := map[string]any{
		"containerId":   containerID,
		"state":         state.Status,
		"running":       state.Running,
		"configVersion": config.ConfigVersion,
		"healthPath":    config.HealthPath,
	}
	if imageDigest != "" {
		result["imageDigest"] = imageDigest
	}
	if err := waitForHealthy(ctx, dockerClient, containerID, config); err != nil {
		report(client, operation.ID, "FAILED", result, "CONTAINER_UNHEALTHY", err.Error())
		return
	}
	result["health"] = "healthy"
	report(client, operation.ID, "SUCCEEDED", result, "", "")
}

// waitForHealthy verifies the container stays running, and when a health path
// and internal port are configured, that HTTP traffic succeeds before a
// deployment is marked successful.
func waitForHealthy(ctx context.Context, dockerClient *docker.Client, containerID string, config controlplane.ServiceConfig) error {
	started := time.Now()
	deadline := started.Add(90 * time.Second)
	client := &http.Client{Timeout: 3 * time.Second}
	for {
		state, err := dockerClient.Inspect(ctx, containerID)
		if err != nil {
			return err
		}
		if !state.Running {
			return fmt.Errorf("container exited with code %d", state.ExitCode)
		}
		if state.RestartCount > 0 {
			return fmt.Errorf("container restarted %d time(s) during startup", state.RestartCount)
		}
		if config.HealthPath != "" && config.InternalPort > 0 {
			if state.IPAddress != "" {
				address := fmt.Sprintf("http://%s:%d%s", state.IPAddress, config.InternalPort, config.HealthPath)
				request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
				if err == nil {
					response, requestErr := client.Do(request)
					if requestErr == nil {
						_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 64*1024))
						_ = response.Body.Close()
						if response.StatusCode < 400 {
							return nil
						}
					}
				}
			}
		} else if time.Since(started) >= 3*time.Second {
			return nil
		}
		if time.Now().After(deadline) {
			return fmt.Errorf("health check %s did not pass within 90s", config.HealthPath)
		}
		time.Sleep(2 * time.Second)
	}
}

func controlService(ctx context.Context, client *controlplane.Client, dockerClient *docker.Client, operation *controlplane.Operation) {
	containerID := stringValue(operation.Payload, "containerId")
	containerName := stringValue(operation.Payload, "containerName")
	target := containerID
	if target == "" {
		target = containerName
	}
	if target == "" {
		report(client, operation.ID, "FAILED", nil, "CONTAINER_NOT_FOUND", "No container identity was supplied.")
		return
	}

	if operation.Type == "DELETE_SERVICE" {
		if containerID == "" {
			if _, found, err := dockerClient.InspectByName(ctx, containerName); err != nil || !found {
				report(client, operation.ID, "SUCCEEDED", map[string]any{"removed": false}, "", "")
				return
			}
		}
		if err := dockerClient.Remove(ctx, target); err != nil {
			report(client, operation.ID, "FAILED", nil, "CONTAINER_REMOVE_FAILED", err.Error())
			return
		}
		report(client, operation.ID, "SUCCEEDED", map[string]any{"removed": true}, "", "")
		return
	}

	switch operation.Type {
	case "START_SERVICE":
		if err := dockerClient.Start(ctx, target); err != nil {
			report(client, operation.ID, "FAILED", nil, "CONTAINER_START_FAILED", err.Error())
			return
		}
	case "STOP_SERVICE":
		if err := dockerClient.Stop(ctx, target, 10); err != nil {
			report(client, operation.ID, "FAILED", nil, "CONTAINER_STOP_FAILED", err.Error())
			return
		}
	case "RESTART_SERVICE":
		if err := dockerClient.Restart(ctx, target, 10); err != nil {
			report(client, operation.ID, "FAILED", nil, "CONTAINER_RESTART_FAILED", err.Error())
			return
		}
	}
	inspectID := containerID
	if inspectID == "" {
		state, found, err := dockerClient.InspectByName(ctx, containerName)
		if err != nil || !found {
			report(client, operation.ID, "SUCCEEDED", map[string]any{"state": "unknown"}, "", "")
			return
		}
		inspectID = state.ID
	}
	state, err := dockerClient.Inspect(ctx, inspectID)
	if err != nil {
		report(client, operation.ID, "SUCCEEDED", map[string]any{"state": "unknown"}, "", "")
		return
	}
	report(client, operation.ID, "SUCCEEDED", map[string]any{
		"containerId": state.ID,
		"state":       state.Status,
		"running":     state.Running,
	}, "", "")
}

func report(client *controlplane.Client, operationID, status string, result map[string]any, code, message string) {
	if err := client.ReportResult(operationID, status, result, code, message); err != nil {
		logJSON("error", "failed to report operation result", map[string]any{
			"operationId": operationID,
			"status":      status,
			"error":       err.Error(),
		})
	}
}

func stringValue(payload map[string]any, key string) string {
	if value, ok := payload[key].(string); ok {
		return strings.TrimSpace(value)
	}
	return ""
}

func intValue(payload map[string]any, key string) int {
	switch value := payload[key].(type) {
	case float64:
		return int(value)
	case int:
		return value
	case json.Number:
		parsed, _ := strconv.Atoi(value.String())
		return parsed
	case string:
		parsed, _ := strconv.Atoi(value)
		return parsed
	default:
		return 0
	}
}

func readToken(flagValue, file string) (string, error) {
	value := strings.TrimSpace(flagValue)
	if file != "" {
		data, err := os.ReadFile(file)
		if err != nil {
			return "", fmt.Errorf("reading token file: %w", err)
		}
		value = strings.TrimSpace(string(data))
	}
	if value == "" {
		return "", errors.New("an enrollment token is required via --token, --token-file or ABARHOST_ENROLLMENT_TOKEN")
	}
	return value, nil
}

func validateControlPlane(rawURL string) error {
	if strings.HasPrefix(rawURL, "https://") {
		return nil
	}
	if strings.HasPrefix(rawURL, "http://localhost") ||
		strings.HasPrefix(rawURL, "http://127.0.0.1") ||
		strings.HasPrefix(rawURL, "http://host.lima.internal") ||
		strings.HasPrefix(rawURL, "http://host.docker.internal") {
		return nil
	}
	return errors.New("control plane must use https:// outside localhost")
}

func isAuthError(err error) bool {
	var apiError *controlplane.APIError
	return errors.As(err, &apiError) && apiError.Status == 401
}

func logJSON(level, message string, fields map[string]any) {
	entry := map[string]any{
		"timestamp": time.Now().UTC().Format(time.RFC3339),
		"level":     level,
		"service":   "abarhost-agent",
		"message":   message,
	}
	for key, value := range fields {
		entry[key] = value
	}
	data, _ := json.Marshal(entry)
	fmt.Fprintln(os.Stdout, string(data))
}

func usage() {
	fmt.Fprint(os.Stderr, `abarhost-agent — AbarHost server agent

Usage:
  abarhost-agent enroll --control-plane URL --token TOKEN [--state-dir DIR] [--hostname NAME]
  abarhost-agent run [--control-plane URL] [--token TOKEN] [--state-dir DIR] [--once]
  abarhost-agent capabilities [--json]
  abarhost-agent version
`)
}
