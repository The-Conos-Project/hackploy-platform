package api

import (
	"sync"

	"github.com/The-Conos-Project/hackploy-platform/internal/store"
)

// keyedLocks gives one mutex per key (user id, image tag, ...).
type keyedLocks struct {
	mu    sync.Mutex
	locks map[string]*sync.Mutex
}

func (k *keyedLocks) lock(key string) func() {
	k.mu.Lock()
	if k.locks == nil {
		k.locks = map[string]*sync.Mutex{}
	}
	m := k.locks[key]
	if m == nil {
		m = &sync.Mutex{}
		k.locks[key] = m
	}
	k.mu.Unlock()
	m.Lock()
	return m.Unlock
}

// buildSet tracks image tags currently building so one image never builds twice at once.
type buildSet struct {
	mu   sync.Mutex
	tags map[string]bool
}

func (b *buildSet) start(tag string) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.tags == nil {
		b.tags = map[string]bool{}
	}
	if b.tags[tag] {
		return false
	}
	b.tags[tag] = true
	return true
}

func (b *buildSet) done(tag string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	delete(b.tags, tag)
}

// canStartLab: a student may start a set's lab only when some challenge of
// that set is assigned to a group they belong to, or is part of a live
// competition where they are on a team.
func (s *Server) canStartLab(userID string, ch *store.Challenge) bool {
	all, err := s.store.ListChallenges()
	if err != nil {
		return false
	}
	inSet := map[string]bool{}
	for i := range all {
		if all[i].ImageTag == ch.ImageTag {
			inSet[all[i].ID] = true
		}
	}
	if classes, err := s.store.ListClasses(); err == nil {
		for _, c := range classes {
			member := false
			for _, mid := range c.MemberIDs {
				if mid == userID {
					member = true
					break
				}
			}
			if !member {
				continue
			}
			for _, cid := range c.ChallengeIDs {
				if inSet[cid] {
					return true
				}
			}
		}
	}
	if comps, err := s.store.ListCompetitions(); err == nil {
		for i := range comps {
			c := &comps[i]
			s.maybeEndCompetition(c)
			if c.Status != "live" {
				continue
			}
			if team, _ := s.store.FindUserTeam(c.ID, userID); team == nil {
				continue
			}
			rows, _ := s.store.ListCompetitionChallenges(c.ID)
			for _, row := range rows {
				if inSet[row.ChallengeID] {
					return true
				}
			}
		}
	}
	return false
}
