package main

import (
	"ballot-service/internal/api/handlers"
	"ballot-service/internal/blockchain"
	"ballot-service/internal/config"
	"ballot-service/internal/db"
	"encoding/json"
	"fmt"
	"math/big"
	"net/http"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func main() {
	cfg := config.LoadConfig()
	database := db.InitDB(cfg)

	voteChan := make(chan blockchain.VoteTask, 100)
	go blockchain.StartHashWorker(database, voteChan)

	handler := &handlers.VoteHandler{
		DB:       database,
		VoteChan: voteChan,
		RSAE:     big.NewInt(0),
		RSAN:     big.NewInt(0),
	}

	// Try to fetch public key from Identity Service
	go fetchPublicKey(cfg.IdentitySvcURL, handler)

	r := gin.Default()
	
	// Explicitly permissive CORS
	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"*"},
		AllowMethods:     []string{"GET", "POST", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
	}))

	v1 := r.Group("/api/v1")
	{
		v1.POST("/submit-vote", handler.SubmitVote)
		v1.GET("/audit", handler.Audit)
		v1.GET("/merkle-proof", handler.GetMerkleProof)
		v1.GET("/election-status", handler.GetElectionStatus)
		v1.GET("/consistency-proof", handler.GetConsistencyProof)
		v1.GET("/anchors", handler.GetAnchors)

		// Protected administrative endpoints
		admin := v1.Group("")
		admin.Use(handlers.CommitteeAuthMiddleware(cfg.JWTSecret))
		{
			admin.POST("/set-public-key", handler.SetPublicKey)
			admin.POST("/election-status", handler.SetElectionStatus)
		}
	}

	// For backwards compatibility
	r.POST("/submit-vote", handler.SubmitVote)
	r.GET("/audit", handler.Audit)

	r.Run(":8081")
}

func fetchPublicKey(url string, h *handlers.VoteHandler) {
	fullURL := url + "/public-key"
	for {
		resp, err := http.Get(fullURL)
		if err == nil && resp.StatusCode == http.StatusOK {
			var data struct {
				E string `json:"e"`
				N string `json:"n"`
			}
			if err := json.NewDecoder(resp.Body).Decode(&data); err == nil {
				h.RSAE.SetString(data.E, 10)
				h.RSAN.SetString(data.N, 10)
				fmt.Println("Successfully fetched RSA Public Key from Identity Service")
				resp.Body.Close()
				return
			}
			resp.Body.Close()
		}
		fmt.Printf("Retrying to fetch public key from %s...\n", fullURL)
		time.Sleep(5 * time.Second)
	}
}
