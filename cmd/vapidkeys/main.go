// Command vapidkeys prints a new key pair for phone notifications. Run it once
// with `go run ./cmd/vapidkeys` and add the two values to the backend's
// environment on Railway as VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY. Keep the
// private key secret and never commit it; changing the keys later means every
// device has to turn notifications on again.
package main

import (
	"fmt"
	"log"

	webpush "github.com/SherClockHolmes/webpush-go"
)

func main() {
	privateKey, publicKey, err := webpush.GenerateVAPIDKeys()
	if err != nil {
		log.Fatalf("Could not generate keys: %v", err)
	}
	fmt.Printf("VAPID_PUBLIC_KEY=%s\nVAPID_PRIVATE_KEY=%s\n", publicKey, privateKey)
}
