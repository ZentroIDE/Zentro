// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"database/sql"
	"fmt"

	"zentro/internal/constant"
	dbpkg "zentro/internal/db"
	"zentro/internal/models"
)

func (s *ConnectionService) fetchDatabaseList(db *sql.DB, prof *models.ConnectionProfile) {
	if db == nil || prof == nil {
		return
	}

	s.logger.Info("fetchDatabaseList start",
		"profile", prof.Name,
		"profile_db_name", prof.DBName,
		"driver", prof.Driver,
	)

	dbs, err := dbpkg.FetchDatabases(db, prof.Driver, prof.DBName, prof.ShowAllSchemas, s.logger)
	if err != nil {
		s.logger.Warn("fetch databases failed", "err", err)
		return
	}

	names := make([]string, 0, len(dbs)+4)
	seen := make(map[string]bool)

	if prof.DBName != "" {
		names = append(names, prof.DBName)
		seen[prof.DBName] = true
	}

	for _, d := range dbs {
		if !seen[d.Name] {
			names = append(names, d.Name)
			seen[d.Name] = true
		}
	}

	EmitVersionedEvent(s.emitter, s.ctx, constant.EventSchemaDatabases, constant.EventSchemaDatabasesV2, SchemaDatabasesEvent{
		ProfileName: prof.Name,
		Databases:   names,
	})
}

func (s *ConnectionService) FetchDatabaseSchema(profileName, dbName string, resolvedProf *models.ConnectionProfile) error {
	var prof *models.ConnectionProfile
	if resolvedProf != nil {
		prof = resolvedProf
	} else {
		activeProf := s.getProfile()
		if activeProf != nil && activeProf.Name == profileName {
			prof = activeProf
		}
	}

	if prof == nil {
		return fmt.Errorf("no active connection or resolved profile found for profile %q", profileName)
	}

	s.schemaLoad.Load(profileName, dbName, prof, nil)
	return nil
}
