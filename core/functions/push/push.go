package push

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	webpush "github.com/SherClockHolmes/webpush-go"
)

// Phone notifications need a VAPID key pair in the environment:
// VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (generate them once, see the
// README), and optionally VAPID_SUBJECT (a mailto: contact for push services).
// Without the keys, notifications are switched off and the app hides them.
func vapidKeys() (string, string, string) {
	subject := strings.TrimSpace(os.Getenv("VAPID_SUBJECT"))
	if subject == "" {
		subject = "mailto:julianstone98@gmail.com"
	}
	return strings.TrimSpace(os.Getenv("VAPID_PUBLIC_KEY")), strings.TrimSpace(os.Getenv("VAPID_PRIVATE_KEY")), subject
}

func isConfigured() bool {
	publicKey, privateKey, _ := vapidKeys()
	return publicKey != "" && privateKey != ""
}

// notification is what the service worker shows
type notification struct {
	Title string `json:"title"`
	Body  string `json:"body"`
	Link  string `json:"link,omitempty"`
	Tag   string `json:"tag,omitempty"`
	// Buttons on the notification; the service worker opens the action's link
	Actions []notificationAction `json:"actions,omitempty"`
}

type notificationAction struct {
	Action string `json:"action"`
	Title  string `json:"title"`
	Link   string `json:"link"`
}

// NotifyAlert sends a new alert to every device on its account that turned
// notifications on. It is registered as db.OnAlertCreated and runs in the
// background, so failures are logged.
func NotifyAlert(alert types.Alert) {
	if !isConfigured() {
		return
	}
	subscriptions, err := db.PushSubscriptionsForAccount(alert.AccountID)
	if err != nil {
		log.Printf("Push: could not load devices for account %d: %v", alert.AccountID, err)
		return
	}
	if len(subscriptions) == 0 {
		return
	}

	payload := notification{Title: alert.Title, Body: alert.Message, Link: "/"}
	if alert.Link != nil {
		payload.Link = *alert.Link
	}
	if alert.DedupeKey != nil {
		payload.Tag = *alert.DedupeKey
	}
	// A bill reminder can be captured straight from the notification
	if (alert.Type == types.AlertBillDue || alert.Type == types.AlertBillMissed) && alert.ReferenceID != nil {
		payload.Actions = []notificationAction{{
			Action: "capture",
			Title:  "Mark paid",
			Link:   fmt.Sprintf("/budgets?tab=bills&capture=%d", *alert.ReferenceID),
		}}
	}
	message, _ := json.Marshal(payload)

	publicKey, privateKey, subject := vapidKeys()
	for _, subscription := range subscriptions {
		response, err := webpush.SendNotification(message, &webpush.Subscription{
			Endpoint: subscription.Endpoint,
			Keys:     webpush.Keys{P256dh: subscription.P256dh, Auth: subscription.Auth},
		}, &webpush.Options{
			Subscriber:      subject,
			VAPIDPublicKey:  publicKey,
			VAPIDPrivateKey: privateKey,
			TTL:             60 * 60 * 24,
			Urgency:         webpush.UrgencyNormal,
		})
		if err != nil {
			log.Printf("Push: sending to a device on account %d failed: %v", alert.AccountID, err)
			continue
		}
		io.Copy(io.Discard, response.Body)
		response.Body.Close()
		// The browser unsubscribed or the device is gone
		if response.StatusCode == http.StatusGone || response.StatusCode == http.StatusNotFound {
			if err := db.RemoveExpiredPushSubscription(subscription.Endpoint); err != nil {
				log.Printf("Push: could not remove an expired device: %v", err)
			}
		}
	}
}

// GETPushConfig tells the app whether notifications are available and gives
// it the public key browsers need to subscribe
func GETPushConfig(w http.ResponseWriter, r *http.Request) {
	publicKey, _, _ := vapidKeys()
	helpers.RespondData(w, map[string]interface{}{"enabled": isConfigured(), "public_key": publicKey}, 1)
}

type subscriptionRequest struct {
	Endpoint string `json:"endpoint"`
	Keys     struct {
		P256dh string `json:"p256dh"`
		Auth   string `json:"auth"`
	} `json:"keys"`
}

// POSTPushSubscription turns notifications on for this device
func POSTPushSubscription(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.GetUserIDFromContext(r)
	accountID, hasAccount := auth.GetAccountIDFromContext(r)
	if !ok || !hasAccount {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	if !isConfigured() {
		helpers.RespondError(w, http.StatusServiceUnavailable, "Notifications are not available yet")
		return
	}

	var req subscriptionRequest
	if err := helpers.DecodeBody(r, &req); err != nil || !strings.HasPrefix(req.Endpoint, "https://") || req.Keys.P256dh == "" || req.Keys.Auth == "" {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid notification subscription")
		return
	}

	userAgent := r.UserAgent()
	err := db.SavePushSubscription(db.PushSubscription{
		UserID:    int64(userID),
		AccountID: accountID,
		Endpoint:  req.Endpoint,
		P256dh:    req.Keys.P256dh,
		Auth:      req.Keys.Auth,
		UserAgent: &userAgent,
	})
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not turn on notifications")
		return
	}
	helpers.RespondData(w, nil, 0)
}

// DELETEPushSubscription turns notifications off for this device
func DELETEPushSubscription(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.GetUserIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	var req subscriptionRequest
	if err := helpers.DecodeBody(r, &req); err != nil || req.Endpoint == "" {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid notification subscription")
		return
	}
	if err := db.RemovePushSubscription(req.Endpoint, int64(userID)); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not turn off notifications")
		return
	}
	helpers.RespondData(w, nil, 0)
}
