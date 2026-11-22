package com.crescentcafe.app.auth

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.crescentcafe.app.core.GoogleFailure
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException

/**
 * Native "Sign in with Google" for the WebView app. Google blocks its own sign-in page inside WebViews,
 * so the account picker is shown by Android (Credential Manager) and only the signed Google ID token
 * is handed to the website, which sends it to POST /auth/customer/google exactly like the browser flow.
 *
 * [webClientId] must be the WEB OAuth client ID (the same one in the backend GOOGLE_CLIENT_IDS), so the token's audience matches.
 * An ANDROID OAuth client (package name + SHA-1) must also exist in the same Google Cloud project; see docs/GOOGLE_SETUP.md.
 */
object GoogleSignInHelper {
    sealed interface Outcome {
        data class Token(val idToken: String) : Outcome
        data class Failed(val reason: GoogleFailure) : Outcome
    }

    suspend fun fetchIdToken(activity: Activity, webClientId: String): Outcome {
        if (webClientId.isBlank()) return Outcome.Failed(GoogleFailure.NOT_CONFIGURED)
        return try {
            val option = GetSignInWithGoogleOption.Builder(webClientId).build()
            val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
            val credential = CredentialManager.create(activity).getCredential(activity, request).credential
            if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                Outcome.Token(GoogleIdTokenCredential.createFrom(credential.data).idToken)
            } else Outcome.Failed(GoogleFailure.FAILED)
        } catch (_: GetCredentialCancellationException) { Outcome.Failed(GoogleFailure.CANCELLED)
        } catch (_: NoCredentialException) { Outcome.Failed(GoogleFailure.NO_ACCOUNT)
        } catch (_: GoogleIdTokenParsingException) { Outcome.Failed(GoogleFailure.FAILED)
        } catch (_: GetCredentialException) { Outcome.Failed(GoogleFailure.FAILED) }
    }
}
