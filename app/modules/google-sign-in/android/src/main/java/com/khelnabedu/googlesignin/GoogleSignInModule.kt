package com.khelnabedu.googlesignin

import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val TAG = "KhelGoogleSignIn"

// "Continue with Google" through Android's Credential Manager: Google's own
// account sheet, no browser. The ID token is issued for the web client ID, which
// is what the server checks. Google Cloud must also hold an Android client with
// this app's package name and signing fingerprint, or Google refuses.
class GoogleSignInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KhelGoogleSignIn")

    // Resolves to the ID token, or null if the person closed the sheet.
    AsyncFunction("signIn") Coroutine { webClientId: String ->
      val activity = appContext.throwingActivity
      val request = GetCredentialRequest.Builder()
        .addCredentialOption(GetSignInWithGoogleOption.Builder(webClientId).build())
        .build()
      try {
        val credential = withContext(Dispatchers.Main) {
          CredentialManager.create(activity).getCredential(activity, request).credential
        }
        if (credential !is CustomCredential ||
          credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
        ) {
          throw CodedException("ERR_GOOGLE_SIGN_IN", "Unexpected credential: ${credential.type}", null)
        }
        return@Coroutine GoogleIdTokenCredential.createFrom(credential.data).idToken
      } catch (e: GetCredentialCancellationException) {
        // Android also reports a refusal as a cancellation, for example when
        // this build's fingerprint is not registered, so it is always logged.
        Log.w(TAG, "${e.javaClass.simpleName}: ${e.message}")
        if (e.message?.contains("reauth", ignoreCase = true) == true) {
          throw CodedException("ERR_GOOGLE_SIGN_IN", e.message, e)
        }
        return@Coroutine null
      } catch (e: GetCredentialException) {
        Log.w(TAG, "${e.javaClass.simpleName}: ${e.message}")
        throw CodedException("ERR_GOOGLE_SIGN_IN", "${e.javaClass.simpleName}: ${e.message}", e)
      }
    }

    // Forgets which account was last used here, for logging out.
    AsyncFunction("signOut") Coroutine { ->
      val context = appContext.reactContext ?: return@Coroutine
      try {
        CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
      } catch (e: ClearCredentialException) {
        Log.w(TAG, "${e.javaClass.simpleName}: ${e.message}")
      }
    }
  }
}
