package blockchain

import (
	"ballot-service/internal/models"
	"log"

	"gorm.io/gorm"
)

type VoteTask struct {
	Token     string
	Candidate string
}

func StartHashWorker(db *gorm.DB, voteChan chan VoteTask) {
	for task := range voteChan {
		// Calculate new Merkle Leaf hash
		leafHash := CalculateLeafHash(task.Token, task.Candidate)

		newVote := models.Vote{
			Token:        task.Token,
			Candidate:    task.Candidate,
			PreviousHash: "",
			CurrentHash:  leafHash,
		}

		db.Create(&newVote)
		log.Printf("New vote added: %s, Merkle Leaf Hash: %s", task.Token, leafHash)

		// AUTOMATIC ANCHOR CHECKPOINT CREATION:
		var votes []models.Vote
		if err := db.Order("id asc").Find(&votes).Error; err == nil && len(votes) > 0 {
			var leafHashes []string
			for _, v := range votes {
				leafHashes = append(leafHashes, v.CurrentHash)
			}
			tree := BuildMerkleTree(leafHashes)
			root := tree[len(tree)-1][0]

			anchor := models.Anchor{
				TreeSize: len(votes),
				RootHash: root,
			}
			if err := db.Create(&anchor).Error; err != nil {
				log.Printf("Failed to create historical anchor checkpoint: %v", err)
			} else {
				log.Printf("Successfully created historical anchor checkpoint for size %d, Root: %s", len(votes), root)
			}
		}
	}
}
