package store

import (
	"time"
)

// Competition participants: users who entered the competition join code.
// Creating a team requires being a participant; joining a team needs only the
// team's own code (that code is the captain's invite).

func (s *Store) AddCompetitionParticipant(competitionID, userID string) error {
	_, err := s.db.Exec(`INSERT OR IGNORE INTO competition_participants (competition_id, user_id, joined_at) VALUES (?, ?, ?)`,
		competitionID, userID, time.Now().UTC().Format(time.RFC3339Nano))
	return err
}

func (s *Store) IsCompetitionParticipant(competitionID, userID string) (bool, error) {
	var n int
	err := s.db.QueryRow(`SELECT COUNT(*) FROM competition_participants WHERE competition_id = ? AND user_id = ?`,
		competitionID, userID).Scan(&n)
	return n > 0, err
}

// Per-team flag progress for multi-flag challenges (base flags).

func (s *Store) AddCompetitionFlagHit(teamID, challengeID, flag string) error {
	_, err := s.db.Exec(`INSERT OR IGNORE INTO competition_flag_hits (team_id, challenge_id, flag, at) VALUES (?, ?, ?, ?)`,
		teamID, challengeID, flag, time.Now().UTC().Format(time.RFC3339Nano))
	return err
}

func (s *Store) ListCompetitionFlagHits(teamID, challengeID string) ([]string, error) {
	rows, err := s.db.Query(`SELECT flag FROM competition_flag_hits WHERE team_id = ? AND challenge_id = ?`, teamID, challengeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var f string
		if err := rows.Scan(&f); err != nil {
			return nil, err
		}
		out = append(out, f)
	}
	return out, rows.Err()
}

// Wrong-flag attempts per team and challenge.

func (s *Store) CompetitionAttempts(teamID, challengeID string) (int, error) {
	var n int
	err := s.db.QueryRow(`SELECT COALESCE(MAX(attempts), 0) FROM competition_attempts WHERE team_id = ? AND challenge_id = ?`,
		teamID, challengeID).Scan(&n)
	return n, err
}

func (s *Store) IncCompetitionAttempts(teamID, challengeID string) error {
	_, err := s.db.Exec(`
INSERT INTO competition_attempts (team_id, challenge_id, attempts) VALUES (?, ?, 1)
ON CONFLICT(team_id, challenge_id) DO UPDATE SET attempts = attempts + 1`, teamID, challengeID)
	return err
}
