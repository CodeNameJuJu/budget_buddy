package auth

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/cloudinary/cloudinary-go/v2"
	"github.com/cloudinary/cloudinary-go/v2/api"
	"github.com/cloudinary/cloudinary-go/v2/api/admin"
)

type DeleteAccountRequest struct {
	Password string `json:"password"`
}

// DeleteAccount permanently deletes the signed-in user. Their password is
// asked for again so a borrowed, signed-in device cannot delete the account.
// Accounts only they use are deleted with all their data; on a shared account
// they are removed and their partner keeps the budget.
func (h *AuthHandler) DeleteAccount(w http.ResponseWriter, r *http.Request) {
	user, ok := GetUserFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req DeleteAccountRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.Password == "" || !h.authService.VerifyPassword(req.Password, user.PasswordHash) {
		helpers.RespondError(w, http.StatusForbidden, "That password is not correct")
		return
	}

	result, err := db.DeleteUserAndData(int64(user.ID))
	if err != nil {
		log.Printf("Account deletion failed for user %d: %v", user.ID, err)
		helpers.RespondError(w, http.StatusInternalServerError, "Could not delete your account. Nothing was deleted; please try again.")
		return
	}

	deleteProfilePictures(user.ID)

	helpers.RespondData(w, result, 1)
}

// deleteProfilePictures removes every profile picture the user uploaded to
// Cloudinary. The account is already deleted by now, so a failure is logged
// rather than reported to the user.
func deleteProfilePictures(userID int) {
	cloudName := os.Getenv("CLOUDINARY_CLOUD_NAME")
	apiKey := os.Getenv("CLOUDINARY_API_KEY")
	apiSecret := os.Getenv("CLOUDINARY_API_SECRET")
	if cloudName == "" || apiKey == "" || apiSecret == "" {
		return
	}

	cld, err := cloudinary.NewFromParams(cloudName, apiKey, apiSecret)
	if err != nil {
		log.Printf("Account deletion: could not connect to Cloudinary for user %d: %v", userID, err)
		return
	}

	// Uploads use the profile_pictures folder and a public ID that starts with
	// the folder too, so both prefixes are covered
	userPrefix := fmt.Sprintf("profile_pictures/user_%d_", userID)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	_, err = cld.Admin.DeleteAssetsByPrefix(ctx, admin.DeleteAssetsByPrefixParams{
		Prefix: api.CldAPIArray{userPrefix, "profile_pictures/" + userPrefix},
	})
	if err != nil {
		log.Printf("Account deletion: could not delete profile pictures for user %d: %v", userID, err)
	}
}
