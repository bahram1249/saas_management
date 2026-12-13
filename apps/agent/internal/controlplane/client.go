package controlplane

import (
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/abarhost/abarhost/apps/agent/internal/systeminfo"
)

type APIError struct {
	Status  int
	Code    string `json:"code"`
	Message string `json:"message"`
}

func (e *APIError) Error() string {
	if e.Code != "" {
		return fmt.Sprintf("%s (%s, HTTP %d)", e.Message, e.Code, e.Status)
	}
	return fmt.Sprintf("HTTP %d: %s", e.Status, e.Message)
}

type EnrollResponse struct {
	ServerID                string `json:"serverId"`
	AgentID                 string `json:"agentId"`
	Credential              string `json:"credential"`
	ProtocolVersion         int    `json:"protocolVersion"`
	HeartbeatIntervalSecond int    `json:"heartbeatIntervalSeconds"`
}

type HeartbeatResponse struct {
	OK                      bool `json:"ok"`
	MaintenanceMode         bool `json:"maintenanceMode"`
	HeartbeatIntervalSecond int  `json:"heartbeatIntervalSeconds"`
}

type ContainerReport struct {
	ServiceID    string `json:"serviceId"`
	ContainerID  string `json:"containerId"`
	State        string `json:"state"`
	OOMKilled    bool   `json:"oomKilled"`
	ExitCode     int    `json:"exitCode"`
	RestartCount int    `json:"restartCount"`
	Health       string `json:"health,omitempty"`
}

type RouteCertificate struct {
	CertPEM   string `json:"certPem"`
	KeyPEM    string `json:"keyPem"`
	ExpiresAt string `json:"expiresAt"`
}

type Route struct {
	DomainID      string            `json:"domainId"`
	FQDN          string            `json:"fqdn"`
	Wildcard      bool              `json:"wildcard"`
	ServiceID     string            `json:"serviceId"`
	ContainerID   string            `json:"containerId"`
	ContainerName string            `json:"containerName"`
	InternalPort  int               `json:"internalPort"`
	Certificate   *RouteCertificate `json:"certificate"`
}

type RoutesResponse struct {
	Revision            string   `json:"revision"`
	Routes              []Route  `json:"routes"`
	ACMEChallengeTarget string   `json:"acmeChallengeTarget"`
	PlatformBaseDomains []string `json:"platformBaseDomains"`
}

type Mount struct {
	Source      string `json:"source"`
	Destination string `json:"destination"`
	ReadOnly    bool   `json:"readOnly"`
}

type ServiceConfig struct {
	ServiceID     string            `json:"serviceId"`
	WorkspaceID   string            `json:"workspaceId"`
	ProjectID     string            `json:"projectId"`
	EnvironmentID string            `json:"environmentId"`
	ContainerName string            `json:"containerName"`
	Image         string            `json:"image"`
	CPUMillicores int               `json:"cpuMillicores"`
	MemoryMB      int               `json:"memoryMb"`
	InternalPort  int               `json:"internalPort"`
	HealthPath    string            `json:"healthPath"`
	RunAsUser     string            `json:"runAsUser"`
	Command       []string          `json:"command"`
	NetworkName   string            `json:"networkName"`
	ConfigVersion int               `json:"configVersion"`
	Env           map[string]string `json:"env"`
	Volumes       []Mount           `json:"volumes"`
}

type Operation struct {
	ID            string         `json:"id"`
	Type          string         `json:"type"`
	Payload       map[string]any `json:"payload"`
	Attempts      int            `json:"attempts"`
	CorrelationID string         `json:"correlationId"`
}

type Client struct {
	BaseURL    string
	Credential string
	HTTP       *http.Client
}

func New(baseURL string) *Client {
	return &Client{
		BaseURL: strings.TrimRight(baseURL, "/"),
		HTTP:    &http.Client{Timeout: 30 * time.Second},
	}
}

func (c *Client) Enroll(token, hostname string, capabilities systeminfo.Capabilities) (EnrollResponse, error) {
	body := map[string]any{
		"token":           token,
		"hostname":        hostname,
		"protocolVersion": 1,
		"capabilities":    capabilities,
	}
	var response EnrollResponse
	err := c.do(http.MethodPost, "/api/agent/enroll", body, false, &response)
	return response, err
}

func (c *Client) Heartbeat(capabilities systeminfo.Capabilities, containers []ContainerReport) (HeartbeatResponse, error) {
	var response HeartbeatResponse
	err := c.do(http.MethodPost, "/api/agent/heartbeat", map[string]any{
		"agentVersion": capabilities.AgentVersion,
		"capabilities": capabilities,
		"containers":   containers,
	}, true, &response)
	return response, err
}

func (c *Client) NextOperation() (*Operation, error) {
	var operation Operation
	found, err := c.doOptional(http.MethodGet, "/api/agent/operations/next", nil, &operation)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, nil
	}
	return &operation, nil
}

func (c *Client) ServiceConfig(serviceID string) (ServiceConfig, error) {
	var config ServiceConfig
	err := c.do(http.MethodGet, "/api/agent/services/"+serviceID+"/container-config", nil, true, &config)
	return config, err
}

func (c *Client) DeploymentSource(deploymentID string) ([]byte, error) {
	request, err := http.NewRequest(http.MethodGet, c.BaseURL+"/api/agent/deployments/"+deploymentID+"/source", nil)
	if err != nil {
		return nil, err
	}
	request.Header.Set("User-Agent", "abarhost-agent/0.1.0")
	if c.Credential == "" {
		return nil, errors.New("agent credential is missing")
	}
	nonce, err := randomNonce()
	if err != nil {
		return nil, err
	}
	request.Header.Set("Authorization", "Bearer "+c.Credential)
	request.Header.Set("x-agent-timestamp", fmt.Sprintf("%d", time.Now().UnixMilli()))
	request.Header.Set("x-agent-nonce", nonce)
	response, err := c.HTTP.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	data, err := io.ReadAll(io.LimitReader(response.Body, 9<<20))
	if err != nil {
		return nil, err
	}
	if response.StatusCode >= 400 {
		var envelope struct {
			Error APIError `json:"error"`
		}
		if json.Unmarshal(data, &envelope) == nil && envelope.Error.Code != "" {
			envelope.Error.Status = response.StatusCode
			return nil, &envelope.Error
		}
		return nil, &APIError{Status: response.StatusCode, Message: http.StatusText(response.StatusCode)}
	}
	return data, nil
}

func (c *Client) ReportResult(operationID, status string, result map[string]any, errorCode, errorMessage string) error {
	body := map[string]any{"status": status}
	if result != nil {
		body["result"] = result
	}
	if errorCode != "" {
		body["errorCode"] = errorCode
	}
	if errorMessage != "" {
		body["errorMessage"] = errorMessage
	}
	return c.do(http.MethodPost, "/api/agent/operations/"+operationID+"/result", body, true, nil)
}

func (c *Client) Routes() (RoutesResponse, error) {
	var response RoutesResponse
	if err := c.do(http.MethodGet, "/api/agent/routes", nil, true, &response); err != nil {
		return RoutesResponse{}, err
	}
	return response, nil
}

func (c *Client) do(method, path string, body any, signed bool, out any) error {
	_, err := c.doOptionalWithSigned(method, path, body, signed, out)
	return err
}

func (c *Client) doOptional(method, path string, body any, out any) (bool, error) {
	return c.doOptionalWithSigned(method, path, body, true, out)
}

func (c *Client) doOptionalWithSigned(method, path string, body any, signed bool, out any) (bool, error) {
	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return false, err
		}
		reader = bytes.NewReader(data)
	}
	request, err := http.NewRequest(method, c.BaseURL+path, reader)
	if err != nil {
		return false, err
	}
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	request.Header.Set("User-Agent", "abarhost-agent/0.1.0")
	if signed {
		if c.Credential == "" {
			return false, errors.New("agent credential is missing")
		}
		nonce, err := randomNonce()
		if err != nil {
			return false, err
		}
		request.Header.Set("Authorization", "Bearer "+c.Credential)
		request.Header.Set("x-agent-timestamp", fmt.Sprintf("%d", time.Now().UnixMilli()))
		request.Header.Set("x-agent-nonce", nonce)
	}
	response, err := c.HTTP.Do(request)
	if err != nil {
		return false, err
	}
	defer response.Body.Close()
	if response.StatusCode == http.StatusNoContent {
		return false, nil
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, 2<<20))
	if err != nil {
		return false, err
	}
	if response.StatusCode >= 400 {
		var envelope struct {
			Error APIError `json:"error"`
		}
		if json.Unmarshal(data, &envelope) == nil && envelope.Error.Code != "" {
			envelope.Error.Status = response.StatusCode
			return false, &envelope.Error
		}
		return false, &APIError{Status: response.StatusCode, Message: http.StatusText(response.StatusCode)}
	}
	if out != nil && len(data) > 0 {
		if err := json.Unmarshal(data, out); err != nil {
			return false, err
		}
	}
	return true, nil
}

func randomNonce() (string, error) {
	buffer := make([]byte, 18)
	if _, err := rand.Read(buffer); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buffer), nil
}
