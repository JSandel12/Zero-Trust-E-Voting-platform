package blockchain

import (
	"crypto/sha256"
	"encoding/hex"
)

// CalculateLeafHash computes the leaf node hash for a single vote
func CalculateLeafHash(token, candidate string) string {
	data := token + candidate
	hash := sha256.Sum256([]byte(data))
	return hex.EncodeToString(hash[:])
}

// BuildMerkleTree constructs a Merkle Tree from the leaf hashes and returns all levels.
// levels[0] contains the leaves, levels[len(levels)-1][0] is the Merkle Root.
func BuildMerkleTree(leafHashes []string) [][]string {
	if len(leafHashes) == 0 {
		return [][]string{{"0000000000000000000000000000000000000000000000000000000000000000"}}
	}

	var tree [][]string
	// The bottom level is the leaf hashes
	currentLevel := make([]string, len(leafHashes))
	copy(currentLevel, leafHashes)
	tree = append(tree, currentLevel)

	for len(currentLevel) > 1 {
		var nextLevel []string
		for i := 0; i < len(currentLevel); i += 2 {
			var left = currentLevel[i]
			var right = left
			if i+1 < len(currentLevel) {
				right = currentLevel[i+1]
			}
			
			combined := left + right
			hash := sha256.Sum256([]byte(combined))
			nextLevel = append(nextLevel, hex.EncodeToString(hash[:]))
		}
		currentLevel = nextLevel
		tree = append(tree, currentLevel)
	}

	return tree
}

// GenerateMerkleProof returns the sibling hashes (the proof) for the leaf at index idx.
func GenerateMerkleProof(tree [][]string, idx int) []string {
	var proof []string
	if len(tree) == 0 || idx < 0 || idx >= len(tree[0]) {
		return proof
	}

	currentIdx := idx
	// Loop through each level except the root level (which has length 1)
	for level := 0; level < len(tree)-1; level++ {
		levelNodes := tree[level]
		var siblingIdx int
		if currentIdx%2 == 0 {
			// Even index, sibling is next node
			if currentIdx+1 < len(levelNodes) {
				siblingIdx = currentIdx + 1
			} else {
				siblingIdx = currentIdx // Duplicate
			}
		} else {
			// Odd index, sibling is previous node
			siblingIdx = currentIdx - 1
		}
		proof = append(proof, levelNodes[siblingIdx])
		currentIdx = currentIdx / 2
	}

	return proof
}

// GenerateConsistencyProof computes the consistency proof between a tree of size m and a tree of size n.
func GenerateConsistencyProof(m, n int, leaves []string) []string {
	if m <= 0 || m > n || n > len(leaves) {
		return nil
	}
	return proofHelper(m, n, leaves, true)
}

func proofHelper(m, n int, leaves []string, isSelf bool) []string {
	var path []string
	if m == n {
		if !isSelf {
			tree := BuildMerkleTree(leaves)
			path = append(path, tree[len(tree)-1][0])
		}
		return path
	}

	k := 1
	for k < n {
		k <<= 1
	}
	k >>= 1

	if m <= k {
		leftPath := proofHelper(m, k, leaves[:k], false)
		path = append(path, leftPath...)
		
		rightTree := BuildMerkleTree(leaves[k:n])
		rightRoot := rightTree[len(rightTree)-1][0]
		path = append(path, rightRoot)
	} else {
		leftTree := BuildMerkleTree(leaves[:k])
		leftRoot := leftTree[len(leftTree)-1][0]
		path = append(path, leftRoot)

		rightPath := proofHelper(m-k, n-k, leaves[k:n], isSelf)
		path = append(path, rightPath...)
	}

	return path
}
