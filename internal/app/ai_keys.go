// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"zentro/internal/extensions/ai"
)

// aiSharedKeyProject names the keyring entry shared by every project. It is not
// a project ID, so it cannot collide with one.
const aiSharedKeyProject = "shared"

// aiKeyScope is whose keyring entry holds the model key: the project's own when
// it asked for one, otherwise the key shared by all projects.
func aiKeyScope(settings ProjectAISettings, projectID string) string {
	if settings.OwnKey {
		return projectID
	}
	return aiSharedKeyProject
}

// loadAIKey reads the key a project uses for host. Before keys were shared each
// project kept its own, so a project without a shared key still finds that one.
func loadAIKey(settings ProjectAISettings, projectID, host string) (string, error) {
	key, err := ai.LoadProviderKey(aiKeyScope(settings, projectID), host)
	if err != nil || key != "" || settings.OwnKey {
		return key, err
	}
	legacy, err := ai.LoadProviderKey(projectID, host)
	if err != nil || legacy == "" {
		return legacy, err
	}
	// Adopt it as the shared key so the other projects find it too. If the keyring
	// refuses, the project still has its key.
	_ = ai.SaveProviderKey(aiSharedKeyProject, host, legacy)
	return legacy, nil
}

// deleteAIKey removes the key a project uses for host. A shared key also drops
// the project's older key, which would otherwise take its place.
func deleteAIKey(settings ProjectAISettings, projectID, host string) error {
	if err := ai.DeleteProviderKey(aiKeyScope(settings, projectID), host); err != nil {
		return err
	}
	if settings.OwnKey {
		return nil
	}
	return ai.DeleteProviderKey(projectID, host)
}
