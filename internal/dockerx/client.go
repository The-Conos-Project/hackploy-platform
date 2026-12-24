package dockerx

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"strings"
)

// NetworkName is the legacy shared lab network (inter-container traffic on).
const NetworkName = "hackploy_net"

// LabNetworkName is where student labs run. ICC is disabled on this bridge, so
// one student's lab cannot reach another's; published ports still work.
const LabNetworkName = "hackploy_labs"

func Available() bool {
	if _, err := os.Stat("/var/run/docker.sock"); err != nil {
		// still allow local docker without socket path check
	}
	out, err := exec.Command("docker", "info").CombinedOutput()
	if err != nil {
		return false
	}
	return !strings.Contains(string(out), "Cannot connect")
}

func EnsureNetwork(ctx context.Context) error {
	cmd := exec.CommandContext(ctx, "docker", "network", "inspect", NetworkName)
	if err := cmd.Run(); err == nil {
		return nil
	}
	return exec.CommandContext(ctx, "docker", "network", "create", NetworkName).Run()
}

func EnsureLabNetwork(ctx context.Context) error {
	if err := exec.CommandContext(ctx, "docker", "network", "inspect", LabNetworkName).Run(); err == nil {
		return nil
	}
	out, err := exec.CommandContext(ctx, "docker", "network", "create",
		"--driver", "bridge",
		"-o", "com.docker.network.bridge.enable_icc=false",
		LabNetworkName).CombinedOutput()
	if err != nil && !strings.Contains(string(out), "already exists") {
		return fmt.Errorf("create lab network: %w (%s)", err, strings.TrimSpace(string(out)))
	}
	return nil
}
