package com.crescentcafe.app.core

/** Why a native Google sign-in did not produce a token. The text is shown to the customer on the login page. */
enum class GoogleFailure(val message: String) {
    NOT_CONFIGURED("Google sign-in is not set up in this app build. Please use email and password."),
    CANCELLED("Google sign-in was cancelled."),
    NO_ACCOUNT("No Google account was found on this phone. Add one in Settings or use email and password."),
    FAILED("Google sign-in failed. Please try again or use email and password."),
}

/**
 * Builds the two JavaScript snippets the app runs in the page after the native Google step.
 * The page registers window.__crescentGoogle {ok, fail}. The app never exposes a JavaScript interface to the web page.
 * The token is only injected when it looks exactly like a JWT, so nothing else can ever be placed inside the script.
 */
object GoogleBridge {
    private val jwt = Regex("^[A-Za-z0-9_-]{4,3000}\\.[A-Za-z0-9_-]{4,3000}\\.[A-Za-z0-9_-]{4,3000}$")

    fun isWellFormedIdToken(token: String): Boolean = token.length <= 8192 && jwt.matches(token)

    /** Null when the token is not a well-formed JWT (nothing is injected in that case). */
    fun okScript(idToken: String): String? =
        if (isWellFormedIdToken(idToken)) "window.__crescentGoogle&&window.__crescentGoogle.ok('$idToken')" else null

    fun failScript(failure: GoogleFailure): String =
        "window.__crescentGoogle&&window.__crescentGoogle.fail('${failure.message}')"
}
