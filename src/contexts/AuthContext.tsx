import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  AuthContext,
  type AuthContextValue,
  type UserProfile,
  type UserRole,
} from './authContextValue'

const validRoles: UserRole[] = [
  'websiteAdmin',
  'school',
  'teacher',
  'student',
]

const isValidRole = (role: unknown): role is UserRole =>
  typeof role === 'string' && validRoles.includes(role as UserRole)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthContextValue['user']>(null)
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)

  useEffect(() => {
    let unsubscribeProfile: (() => void) | undefined
    let unsubscribeAuth: (() => void) | undefined

    const initFirebase = async () => {
      const { onAuthStateChanged } = await import('firebase/auth')
      const { doc, onSnapshot } = await import('firebase/firestore')
      const { auth, db } = await import('../firebase/firebase')

      unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
        unsubscribeProfile?.()
        setUser(currentUser)

        if (!currentUser) {
          setUserProfile(null)
          setAccessDenied(false)
          setLoading(false)
          return
        }

        setLoading(true)
        unsubscribeProfile = onSnapshot(
          doc(db, 'users', currentUser.uid),
          (snapshot) => {
            if (!snapshot.exists()) {
              setUserProfile(null)
              setAccessDenied(false)
              setLoading(false)
              return
            }

            const data = snapshot.data()
            if (!isValidRole(data?.role)) {
              setAccessDenied(true)
              setUserProfile(null)
              setLoading(false)
              return
            }

            setUserProfile({
              email: String(data.email ?? currentUser.email ?? ''),
              fullName: String(
                data.fullName ??
                  data.displayName ??
                  currentUser.displayName ??
                  currentUser.email ??
                  '',
              ),
              role: data.role,
              schoolCode: typeof data.schoolCode === 'string' ? data.schoolCode : undefined,
              schoolId: typeof data.schoolId === 'string' ? data.schoolId : undefined,
              status: data.status === 'pending' || data.status === 'rejected' ? data.status : 'active',
            })
            setAccessDenied(false)
            setLoading(false)
          },
          (error) => {
            console.error('Error loading user profile:', error)
            setAccessDenied(true)
            setUserProfile(null)
            setLoading(false)
          }
        )
      })
    }

    initFirebase()

    return () => {
      unsubscribeProfile?.()
      unsubscribeAuth?.()
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      accessDenied,
      isAdmin: Boolean(user && userProfile?.role === 'websiteAdmin'),
      loading,
      role: userProfile?.role ?? null,
      user,
      userProfile,
    }),
    [accessDenied, loading, user, userProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
