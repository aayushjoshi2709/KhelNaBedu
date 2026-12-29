# Keep the sign-in error names readable in a shrunk build: they are how a failed
# sign-in is told apart in "adb logcat -s KhelGoogleSignIn".
-keepnames class androidx.credentials.exceptions.**
