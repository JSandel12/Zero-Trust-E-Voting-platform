package models

import "time"

type Anchor struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	TreeSize  int       `gorm:"uniqueIndex" json:"tree_size"`
	RootHash  string    `gorm:"not null" json:"root_hash"`
	CreatedAt time.Time `json:"created_at"`
}
