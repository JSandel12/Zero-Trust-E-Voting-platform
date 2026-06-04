package handlers

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// verifyJWT checks if the token is valid, has not expired, and matches the signature
func verifyJWT(tokenString, secret string) (map[string]interface{}, bool) {
	parts := strings.Split(tokenString, ".")
	if len(parts) != 3 {
		return nil, false
	}

	// Verify HMAC-SHA256 signature
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(parts[0] + "." + parts[1]))
	expectedSignature := mac.Sum(nil)

	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || !hmac.Equal(sig, expectedSignature) {
		return nil, false
	}

	// Decode payload
	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, false
	}

	var claims map[string]interface{}
	if err := json.Unmarshal(payloadBytes, &claims); err != nil {
		return nil, false
	}

	// Verify expiration
	if expVal, ok := claims["exp"]; ok {
		if expNum, ok := expVal.(float64); ok {
			if time.Now().Unix() > int64(expNum) {
				return nil, false // Token expired
			}
		}
	}

	return claims, true
}

// CommitteeAuthMiddleware checks for a valid JWT with is_committee == true claim
func CommitteeAuthMiddleware(jwtSecret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Authorization header is required"})
			c.Abort()
			return
		}

		parts := strings.Split(authHeader, " ")
		if len(parts) != 2 || parts[0] != "Bearer" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Authorization header must be Bearer token"})
			c.Abort()
			return
		}

		tokenString := parts[1]
		claims, valid := verifyJWT(tokenString, jwtSecret)
		if !valid {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired token"})
			c.Abort()
			return
		}

		isCommittee, ok := claims["is_committee"]
		if !ok {
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden: missing permissions"})
			c.Abort()
			return
		}

		isCommitteeBool, ok := isCommittee.(bool)
		if !ok || !isCommitteeBool {
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden: committee access required"})
			c.Abort()
			return
		}

		c.Next()
	}
}
