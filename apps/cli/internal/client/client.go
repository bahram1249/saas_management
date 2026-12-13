package client

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type Client struct {
	BaseURL string
	Token   string
	HTTP    *http.Client
}

type APIError struct {
	Status  int
	Code    string `json:"code"`
	Message string `json:"message"`
	Request string `json:"requestId"`
}

func (e *APIError) Error() string {
	if e.Code != "" {
		return fmt.Sprintf("%s (%s, HTTP %d)", e.Message, e.Code, e.Status)
	}
	return fmt.Sprintf("HTTP %d: %s", e.Status, e.Message)
}

type Me struct {
	User struct {
		ID    string `json:"id"`
		Email string `json:"email"`
		Name  string `json:"name"`
	} `json:"user"`
	Workspaces []Workspace `json:"workspaces"`
}

type Workspace struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Slug string `json:"slug"`
	Role string `json:"role"`
}

type Project struct {
	ID               string `json:"id"`
	Name             string `json:"name"`
	Slug             string `json:"slug"`
	EnvironmentCount int    `json:"environmentCount"`
	ServiceCount     int    `json:"serviceCount"`
}

func New(baseURL, token string) *Client {
	return &Client{
		BaseURL: strings.TrimRight(baseURL, "/"),
		Token:   token,
		HTTP:    &http.Client{Timeout: 30 * time.Second},
	}
}

func (c *Client) request(method, path string, body any) ([]byte, error) {
	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		reader = bytes.NewReader(data)
	}
	req, err := http.NewRequest(method, c.BaseURL+"/api"+path, reader)
	if err != nil {
		return nil, err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if c.Token != "" {
		req.Header.Set("Authorization", "Bearer "+c.Token)
	}
	req.Header.Set("User-Agent", "abarhost-cli/0.1.0")
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 400 {
		var envelope struct {
			Error APIError `json:"error"`
		}
		if json.Unmarshal(data, &envelope) == nil && envelope.Error.Code != "" {
			envelope.Error.Status = resp.StatusCode
			return nil, &envelope.Error
		}
		return nil, &APIError{Status: resp.StatusCode, Message: http.StatusText(resp.StatusCode)}
	}
	return data, nil
}

func (c *Client) WhoAmI() (Me, error) {
	data, err := c.request(http.MethodGet, "/auth/me", nil)
	if err != nil {
		return Me{}, err
	}
	var me Me
	err = json.Unmarshal(data, &me)
	return me, err
}

func (c *Client) ListProjects(workspaceID string) ([]Project, error) {
	data, err := c.request(http.MethodGet, "/workspaces/"+workspaceID+"/projects", nil)
	if err != nil {
		return nil, err
	}
	var envelope struct {
		Items []Project `json:"items"`
	}
	if err := json.Unmarshal(data, &envelope); err != nil {
		return nil, err
	}
	return envelope.Items, nil
}

type Deployment struct {
	ID         string `json:"id"`
	Version    string `json:"version"`
	Status     string `json:"status"`
	BuildLog   string `json:"buildLog,omitempty"`
	ErrorCode  string `json:"errorCode,omitempty"`
	Error      string `json:"errorMessage,omitempty"`
	CreatedAt  string `json:"createdAt"`
	FinishedAt string `json:"finishedAt,omitempty"`
}

func (c *Client) CreateDeployment(workspaceID, projectID, serviceID, sourceBase64 string) (Deployment, error) {
	data, err := c.request(http.MethodPost,
		"/workspaces/"+workspaceID+"/projects/"+projectID+"/services/"+serviceID+"/deployments",
		map[string]any{"sourceBase64": sourceBase64, "sourceName": "source.tar.gz"})
	if err != nil {
		return Deployment{}, err
	}
	var deployment Deployment
	return deployment, json.Unmarshal(data, &deployment)
}

func (c *Client) ListDeployments(workspaceID, projectID, serviceID string) ([]Deployment, error) {
	data, err := c.request(http.MethodGet,
		"/workspaces/"+workspaceID+"/projects/"+projectID+"/services/"+serviceID+"/deployments", nil)
	if err != nil {
		return nil, err
	}
	var payload struct {
		Items []Deployment `json:"items"`
	}
	return payload.Items, json.Unmarshal(data, &payload)
}

func (c *Client) GetDeployment(workspaceID, projectID, serviceID, deploymentID string) (Deployment, error) {
	data, err := c.request(http.MethodGet,
		"/workspaces/"+workspaceID+"/projects/"+projectID+"/services/"+serviceID+"/deployments/"+deploymentID, nil)
	if err != nil {
		return Deployment{}, err
	}
	var deployment Deployment
	return deployment, json.Unmarshal(data, &deployment)
}

func (c *Client) RollbackDeployment(workspaceID, projectID, serviceID, deploymentID string) (Deployment, error) {
	data, err := c.request(http.MethodPost,
		"/workspaces/"+workspaceID+"/projects/"+projectID+"/services/"+serviceID+"/deployments/"+deploymentID+"/rollback",
		map[string]any{})
	if err != nil {
		return Deployment{}, err
	}
	var deployment Deployment
	return deployment, json.Unmarshal(data, &deployment)
}
