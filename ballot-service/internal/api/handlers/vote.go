package handlers

import (
	"ballot-service/internal/blockchain"
	"ballot-service/internal/models"
	"math/big"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type VoteHandler struct {
	DB               *gorm.DB
	VoteChan         chan blockchain.VoteTask
	RSAE             *big.Int
	RSAN             *big.Int
	ElectionClosed   bool
	OfficialRoot     string
	OfficialRootSize int
}

func (h *VoteHandler) SubmitVote(c *gin.Context) {
	if h.ElectionClosed {
		c.JSON(http.StatusForbidden, gin.H{"error": "Election is closed. No more votes can be cast."})
		return
	}

	var req struct {
		Token     string `json:"token"`
		Signature string `json:"signature"`
		Candidate string `json:"candidate"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request"})
		return
	}

	// RSA Verification: token == signature^e mod N
	tokenBig := new(big.Int)
	tokenBig.SetString(req.Token, 10)

	sigBig := new(big.Int)
	sigBig.SetString(req.Signature, 10)

	if h.RSAN.Sign() == 0 {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "RSA Public Key not initialized"})
		return
	}

	calculatedToken := new(big.Int).Exp(sigBig, h.RSAE, h.RSAN)

	if calculatedToken.Cmp(tokenBig) != 0 {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid RSA Signature"})
		return
	}

	var count int64
	h.DB.Model(&models.Vote{}).Where("token = ?", req.Token).Count(&count)
	if count > 0 {
		c.JSON(http.StatusForbidden, gin.H{"error": "Token already used"})
		return
	}

	h.VoteChan <- blockchain.VoteTask{
		Token:     req.Token,
		Candidate: req.Candidate,
	}

	c.JSON(http.StatusOK, gin.H{"message": "Vote accepted"})
}

func (h *VoteHandler) Audit(c *gin.Context) {
	var votes []models.Vote
	h.DB.Order("id asc").Find(&votes)

	var leafHashes []string
	for _, v := range votes {
		leafHashes = append(leafHashes, v.CurrentHash)
	}

	tree := blockchain.BuildMerkleTree(leafHashes)
	root := tree[len(tree)-1][0]

	c.JSON(http.StatusOK, gin.H{
		"votes":       votes,
		"merkle_root": root,
	})
}

func (h *VoteHandler) GetMerkleProof(c *gin.Context) {
	token := c.Query("token")
	if token == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Token query parameter is required"})
		return
	}

	var votes []models.Vote
	h.DB.Order("id asc").Find(&votes)

	var leafHashes []string
	var targetIdx = -1
	for i, v := range votes {
		leafHashes = append(leafHashes, v.CurrentHash)
		if v.Token == token {
			targetIdx = i
		}
	}

	if targetIdx == -1 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Vote token not found in ledger"})
		return
	}

	tree := blockchain.BuildMerkleTree(leafHashes)
	proof := blockchain.GenerateMerkleProof(tree, targetIdx)
	root := tree[len(tree)-1][0]

	c.JSON(http.StatusOK, gin.H{
		"token":       token,
		"index":       targetIdx,
		"proof":       proof,
		"merkle_root": root,
	})
}

func (h *VoteHandler) SetPublicKey(c *gin.Context) {
	var req struct {
		E string `json:"e"`
		N string `json:"n"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request"})
		return
	}

	h.RSAE.SetString(req.E, 10)
	h.RSAN.SetString(req.N, 10)

	c.JSON(http.StatusOK, gin.H{"message": "Public key updated"})
}

func (h *VoteHandler) GetElectionStatus(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"is_closed":          h.ElectionClosed,
		"official_root":      h.OfficialRoot,
		"official_root_size": h.OfficialRootSize,
	})
}

func (h *VoteHandler) SetElectionStatus(c *gin.Context) {
	var req struct {
		IsClosed         bool   `json:"is_closed"`
		OfficialRoot     string `json:"official_root"`
		OfficialRootSize int    `json:"official_root_size"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request"})
		return
	}

	h.ElectionClosed = req.IsClosed
	h.OfficialRoot = req.OfficialRoot
	h.OfficialRootSize = req.OfficialRootSize

	c.JSON(http.StatusOK, gin.H{
		"message":            "Election status updated successfully",
		"is_closed":          h.ElectionClosed,
		"official_root":      h.OfficialRoot,
		"official_root_size": h.OfficialRootSize,
	})
}

func (h *VoteHandler) GetConsistencyProof(c *gin.Context) {
	oldSizeStr := c.Query("old_size")
	newSizeStr := c.Query("new_size")

	if oldSizeStr == "" || newSizeStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Both old_size and new_size query parameters are required"})
		return
	}

	oldSize, err := strconv.Atoi(oldSizeStr)
	if err != nil || oldSize < 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid old_size parameter"})
		return
	}

	newSize, err := strconv.Atoi(newSizeStr)
	if err != nil || newSize < 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid new_size parameter"})
		return
	}

	var votes []models.Vote
	h.DB.Order("id asc").Find(&votes)

	var leafHashes []string
	for _, v := range votes {
		leafHashes = append(leafHashes, v.CurrentHash)
	}

	proof := blockchain.GenerateConsistencyProof(oldSize, newSize, leafHashes)

	c.JSON(http.StatusOK, gin.H{
		"old_size": oldSize,
		"new_size": newSize,
		"proof":    proof,
	})
}

func (h *VoteHandler) GetAnchors(c *gin.Context) {
	var anchors []models.Anchor
	if err := h.DB.Order("tree_size asc").Find(&anchors).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch anchors"})
		return
	}
	c.JSON(http.StatusOK, anchors)
}
