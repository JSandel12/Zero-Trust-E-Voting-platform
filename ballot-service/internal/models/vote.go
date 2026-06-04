package models

type Vote struct {
	ID           uint   `gorm:"primaryKey" json:"id"`
	Token        string `gorm:"uniqueIndex" json:"token"`
	Candidate    string `json:"candidate"`
	PreviousHash string `json:"previous_hash"`
	CurrentHash  string `json:"current_hash"`
}
