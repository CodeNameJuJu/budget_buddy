package main

import (
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/backend/migrations"
	"github.com/CodeNameJuJu/budget_buddy/core"
	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/push"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/joho/godotenv"
)

func main() {
	// Load environment variables
	if err := godotenv.Load(); err != nil {
		log.Println("Warning: Could not load .env file")
	}

	// Initialize database
	db.ConnectToDatabase()

	// Check if we should run migrations on startup
	if os.Getenv("MIGRATE_ON_STARTUP") == "true" {
		log.Println("Running database migrations on startup...")
		if err := migrations.RunMigrations(); err != nil {
			log.Fatalf("Failed to run migrations: %s", err)
		}
		log.Println("Migrations completed successfully!")
	}

	// Create router
	r := chi.NewRouter()

	// Resolve the real client IP from the header Railway's proxy sets, so rate
	// limiting keys on the actual client rather than the proxy
	r.Use(helpers.RailwayClientIP)

	// Turn a panic in a handler into a 500 response instead of a dropped
	// connection
	r.Use(middleware.Recoverer)

	// Configure CORS. Set ALLOWED_ORIGINS to a comma-separated list of
	// frontend origins in production; it falls back to allowing all origins
	// so local development keeps working without configuration.
	allowedOrigins := []string{"*"}
	if origins := os.Getenv("ALLOWED_ORIGINS"); origins != "" {
		allowedOrigins = strings.Split(origins, ",")
		for i := range allowedOrigins {
			allowedOrigins[i] = strings.TrimSpace(allowedOrigins[i])
		}
	}

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   allowedOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"},
		AllowedHeaders:   []string{"*"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: false,
		MaxAge:           300,
	}))

	// Register all API routes
	core.RegisterRoutes(r)

	// Send new alerts to phones that turned notifications on
	db.OnAlertCreated = push.NotifyAlert

	// Hourly background work, also run at startup: record recurring income
	// (such as salaries) on its pay day, then raise any alerts that are due.
	// Both are idempotent, so a restart or a second instance never adds a
	// payment or an alert twice.
	go func() {
		runHourlyJobs := func() {
			db.RecordDueIncomeForAllAccounts()
			db.GenerateAlertsForAllAccounts()
		}
		runHourlyJobs()
		for range time.Tick(time.Hour) {
			runHourlyJobs()
		}
	}()

	// Start server
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Printf("Bêre Bietjie server starting on port %s with full API", port)
	if err := http.ListenAndServe(":"+port, r); err != nil {
		log.Fatal("Server failed to start:", err)
	}
}
