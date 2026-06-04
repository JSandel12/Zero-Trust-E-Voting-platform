package config

import (
	"os"
)

type Config struct {
	Port           string
	PostgresDSN    string
	IdentitySvcURL string
	JWTSecret      string
}

func LoadConfig() *Config {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "host=localhost user=postgres password=postgres dbname=ballot_db port=5432 sslmode=disable"
	}

	identityURL := os.Getenv("IDENTITY_SERVICE_URL")
	if identityURL == "" {
		identityURL = "http://localhost:8000/api/v1"
	}

	jwtSecret := os.Getenv("JWT_SECRET")
	if jwtSecret == "" {
		jwtSecret = "SUPER_SECRET_KEY_FOR_JWT"
	}

	return &Config{
		Port:           "8080",
		PostgresDSN:    dsn,
		IdentitySvcURL: identityURL,
		JWTSecret:      jwtSecret,
	}
}
