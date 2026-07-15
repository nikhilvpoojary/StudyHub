import { GoogleAuthProvider, signInWithPopup, type User } from 'firebase/auth'
import { auth } from '../firebase/firebase'

const googleProvider = new GoogleAuthProvider()

// Prompt the user to select an account every time
googleProvider.setCustomParameters({ prompt: 'select_account' })

/**
 * Sign in with Google via popup.
 *
 * - Opens the Google account chooser immediately.
 * - If the user is new, creates a profile document in Firestore.
 * - If the user already exists, simply signs them in (no duplicate writes).
 * - Never stores passwords.
 *
 * @returns An object with user (User object on success) and error (string on error).
 */
export const signInWithGoogle = async (): Promise<{ user: User | null; error: string | null }> => {
  try {
    console.log('[Google Auth] Starting Google Sign-In process')
    console.log('[Google Auth] Auth Instance:', auth)
    console.log('[Google Auth] Auth Config App:', auth?.app)
    console.log('[Google Auth] Provider Instance:', googleProvider)

    if (!auth) {
      throw new Error('Firebase Auth instance is not initialized or is undefined.')
    }
    if (!googleProvider) {
      throw new Error('GoogleAuthProvider instance is undefined.')
    }

    const result = await signInWithPopup(auth, googleProvider)
    console.log('[Google Auth] Sign-In successful. User:', result.user)
    return { user: result.user, error: null }
  } catch (error: unknown) {
    console.error('[Google Auth] Error during Google Sign-In:', error)
    if (error instanceof Error) {
      console.error('[Google Auth] Error stack trace:', error.stack)
    }

    const firebaseError = error as { code?: string; message?: string }

    let message = 'Unable to sign in with Google.'
    switch (firebaseError.code) {
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        message = 'Sign-in was cancelled.'
        break

      case 'auth/popup-blocked':
        message = 'Popup was blocked by the browser. Please allow popups and try again.'
        break

      case 'auth/network-request-failed':
        message = 'Network error. Please check your connection and try again.'
        break

      case 'auth/account-exists-with-different-credential':
        message = 'An account already exists with the same email but a different sign-in method.'
        break

      case 'auth/internal-error':
        message = 'An internal authentication error occurred. Please try again.'
        break

      default:
        message = firebaseError.message ?? 'Unable to sign in with Google.'
        break
    }
    return { user: null, error: message }
  }
}
