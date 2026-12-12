package main

import (
	"bufio"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"strings"

	"github.com/abarhost/abarhost/apps/cli/internal/client"
	"github.com/abarhost/abarhost/apps/cli/internal/config"
)

const version = "0.1.0-dev"

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "login":
		err = login(os.Args[2:])
	case "logout":
		err = config.Remove()
		if err == nil {
			fmt.Println("Logged out.")
		}
	case "whoami":
		err = whoami(os.Args[2:])
	case "workspaces":
		err = workspaces(os.Args[2:])
	case "projects":
		err = projects(os.Args[2:])
	case "version":
		fmt.Printf("abarhost %s\n", version)
	case "help", "--help", "-h":
		usage()
	default:
		fmt.Fprintf(os.Stderr, "unknown command %q\n", os.Args[1])
		usage()
		os.Exit(2)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func login(args []string) error {
	fs := flag.NewFlagSet("login", flag.ExitOnError)
	apiURL := fs.String("api-url", "", "API base URL (default http://localhost:4000)")
	token := fs.String("token", "", "API token (or read from stdin)")
	_ = fs.Parse(args)

	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if *apiURL != "" {
		cfg.APIURL = strings.TrimRight(*apiURL, "/")
	}
	value := *token
	if value == "" {
		fmt.Fprint(os.Stderr, "API token: ")
		reader := bufio.NewReader(os.Stdin)
		line, err := reader.ReadString('\n')
		if err != nil && line == "" {
			return fmt.Errorf("reading token: %w", err)
		}
		value = strings.TrimSpace(line)
	}
	if !strings.HasPrefix(value, "abh_") {
		return fmt.Errorf("token must start with abh_")
	}
	cfg.Token = value

	api := client.New(cfg.APIURL, cfg.Token)
	me, err := api.WhoAmI()
	if err != nil {
		return fmt.Errorf("verifying token: %w", err)
	}
	if err := config.Save(cfg); err != nil {
		return err
	}
	fmt.Printf("Logged in as %s <%s> (%d workspaces)\n", me.User.Name, me.User.Email, len(me.Workspaces))
	return nil
}

func whoami(args []string) error {
	fs := flag.NewFlagSet("whoami", flag.ExitOnError)
	asJSON := fs.Bool("json", false, "print JSON")
	_ = fs.Parse(args)
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if cfg.Token == "" {
		return fmt.Errorf("not logged in; run `abarhost login --token ...`")
	}
	me, err := client.New(cfg.APIURL, cfg.Token).WhoAmI()
	if err != nil {
		return err
	}
	if *asJSON {
		return printJSON(me)
	}
	fmt.Printf("%s <%s>\n", me.User.Name, me.User.Email)
	for _, ws := range me.Workspaces {
		fmt.Printf("  %s  %s (%s)\n", ws.Slug, ws.Name, ws.Role)
	}
	return nil
}

func workspaces(args []string) error {
	if len(args) == 0 || args[0] != "list" {
		return fmt.Errorf("usage: abarhost workspaces list [--json]")
	}
	fs := flag.NewFlagSet("workspaces list", flag.ExitOnError)
	asJSON := fs.Bool("json", false, "print JSON")
	_ = fs.Parse(args[1:])
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	me, err := client.New(cfg.APIURL, cfg.Token).WhoAmI()
	if err != nil {
		return err
	}
	if *asJSON {
		return printJSON(me.Workspaces)
	}
	for _, ws := range me.Workspaces {
		fmt.Printf("%s\t%s\t%s\n", ws.ID, ws.Slug, ws.Role)
	}
	return nil
}

func projects(args []string) error {
	if len(args) == 0 || args[0] != "list" {
		return fmt.Errorf("usage: abarhost projects list --workspace <id> [--json]")
	}
	fs := flag.NewFlagSet("projects list", flag.ExitOnError)
	workspaceID := fs.String("workspace", "", "workspace ID")
	asJSON := fs.Bool("json", false, "print JSON")
	_ = fs.Parse(args[1:])

	cfg, err := config.Load()
	if err != nil {
		return err
	}
	target := *workspaceID
	if target == "" {
		target = cfg.DefaultWorkspace
	}
	if target == "" {
		return fmt.Errorf("--workspace is required (workspace IDs are listed by `abarhost workspaces list`)")
	}
	items, err := client.New(cfg.APIURL, cfg.Token).ListProjects(target)
	if err != nil {
		return err
	}
	if *asJSON {
		return printJSON(items)
	}
	for _, project := range items {
		fmt.Printf("%s\t%s\t%d env\t%d services\n", project.ID, project.Slug, project.EnvironmentCount, project.ServiceCount)
	}
	return nil
}

func printJSON(value any) error {
	encoder := json.NewEncoder(os.Stdout)
	encoder.SetIndent("", "  ")
	return encoder.Encode(value)
}

func usage() {
	fmt.Fprint(os.Stderr, `abarhost — AbarHost CLI

Usage:
  abarhost login [--api-url URL] [--token TOKEN]
  abarhost logout
  abarhost whoami [--json]
  abarhost workspaces list [--json]
  abarhost projects list --workspace <id> [--json]
  abarhost version

API tokens are created in the workspace settings. The CLI never uses SSH or Docker credentials.
`)
}
