import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  updateEmail,
  updateProfile,
  sendEmailVerification,
  reauthenticateWithCredential,
  deleteUser,
  EmailAuthProvider,
  type User,
} from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { OperationType, handleFirestoreError } from './firebase';

export interface EmailAuthResult {
  success: boolean;
  user?: User;
  error?: string;
}

export interface UserProfileData {
  uid: string;
  displayName?: string;
  email?: string;
  phoneNumber?: string;
  photoURL?: string;
  provider: string;
  role: 'customer' | 'admin';
  createdAt: string;
  updatedAt: string;
}

/**
 * Create a new email/password account and sync profile to Firestore
 */
export async function createEmailAccount(
  email: string,
  password: string,
  displayName: string
): Promise<EmailAuthResult> {
  try {
    // Validate email format
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, error: 'Invalid email format.' };
    }
    if (password.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters.' };
    }
    if (displayName.trim().length < 2) {
      return { success: false, error: 'Display name must be at least 2 characters.' };
    }

    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await sendEmailVerification(cred.user);

    const nowIso = new Date().toISOString();
    const profile: UserProfileData = {
      uid: cred.user.uid,
      displayName: displayName.trim().slice(0, 120),
      email: cred.user.email?.slice(0, 180) || '',
      phoneNumber: '',
      photoURL: '',
      provider: 'password',
      role: 'customer',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await setDoc(doc(db, 'users', cred.user.uid), profile);
    return { success: true, user: cred.user };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') return { success: false, error: 'An account with this email already exists.' };
    if (code === 'auth/invalid-email') return { success: false, error: 'Invalid email address.' };
    if (code === 'auth/weak-password') return { success: false, error: 'Password is too weak. Use 8+ chars with mixed case, numbers, symbols.' };
    if (code === 'auth/too-many-requests') return { success: false, error: 'Too many attempts. Please wait a moment.' };
    return { success: false, error: err instanceof Error ? err.message : 'Account creation failed.' };
  }
}

/**
 * Sign in with email and password
 */
export async function signInWithEmail(
  email: string,
  password: string
): Promise<EmailAuthResult> {
  try {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, error: 'Invalid email format.' };
    }
    if (password.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters.' };
    }

    const cred = await signInWithEmailAndPassword(auth, email, password);

    if (!cred.user.emailVerified) {
      await sendEmailVerification(cred.user);
      return { success: false, error: 'Email not verified. A new verification link has been sent.', user: cred.user };
    }

    return { success: true, user: cred.user };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/user-not-found' || code === 'auth/wrong-password') {
      return { success: false, error: 'Invalid email or password.' };
    }
    if (code === 'auth/invalid-email') return { success: false, error: 'Invalid email address.' };
    if (code === 'auth/too-many-requests') return { success: false, error: 'Too many attempts. Please wait a moment.' };
    return { success: false, error: err instanceof Error ? err.message : 'Sign in failed.' };
  }
}

/**
 * Send password reset email
 */
export async function sendPasswordReset(email: string): Promise<EmailAuthResult> {
  try {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, error: 'Invalid email format.' };
    }
    await sendPasswordResetEmail(auth, email);
    return { success: true };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/user-not-found') return { success: false, error: 'No account found with this email.' };
    if (code === 'auth/invalid-email') return { success: false, error: 'Invalid email format.' };
    if (code === 'auth/too-many-requests') return { success: false, error: 'Too many requests. Please wait a moment.' };
    return { success: false, error: err instanceof Error ? err.message : 'Could not send reset email.' };
  }
}

/**
 * Change password (requires current password for re-authentication)
 */
export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<EmailAuthResult> {
  try {
    const user = auth.currentUser;
    if (!user || !user.email) return { success: false, error: 'No authenticated user.' };
    if (newPassword.length < 8) return { success: false, error: 'New password must be at least 8 characters.' };

    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
    return { success: true, user };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/wrong-password') return { success: false, error: 'Current password is incorrect.' };
    if (code === 'auth/requires-recent-login') return { success: false, error: 'Please sign in again to change your password.' };
    if (code === 'auth/weak-password') return { success: false, error: 'New password is too weak.' };
    return { success: false, error: err instanceof Error ? err.message : 'Password change failed.' };
  }
}

/**
 * Update user email (requires re-authentication)
 */
export async function changeEmail(
  newEmail: string,
  currentPassword: string
): Promise<EmailAuthResult> {
  try {
    const user = auth.currentUser;
    if (!user || !user.email) return { success: false, error: 'No authenticated user.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return { success: false, error: 'Invalid email format.' };
    }

    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updateEmail(user, newEmail);
    await sendEmailVerification(user);

    // Update Firestore profile
    await updateDoc(doc(db, 'users', user.uid), {
      email: newEmail.slice(0, 180),
      updatedAt: new Date().toISOString(),
    });

    return { success: true, user };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') return { success: false, error: 'This email is already in use.' };
    if (code === 'auth/wrong-password') return { success: false, error: 'Current password is incorrect.' };
    if (code === 'auth/requires-recent-login') return { success: false, error: 'Please sign in again to change your email.' };
    if (code === 'auth/invalid-email') return { success: false, error: 'Invalid email format.' };
    return { success: false, error: err instanceof Error ? err.message : 'Email change failed.' };
  }
}

/**
 * Update display name and/or photo URL
 */
export async function updateUserProfile(
  updates: { displayName?: string; photoURL?: string }
): Promise<EmailAuthResult> {
  try {
    const user = auth.currentUser;
    if (!user) return { success: false, error: 'No authenticated user.' };

    const profileUpdates: Record<string, unknown> = { updatedAt: new Date().toISOString() };

    if (updates.displayName !== undefined) {
      const name = updates.displayName.trim().slice(0, 120);
      if (name.length < 2) return { success: false, error: 'Display name must be at least 2 characters.' };
      await updateProfile(user, { displayName: name });
      profileUpdates.displayName = name;
    }

    if (updates.photoURL !== undefined) {
      const url = updates.photoURL.trim().slice(0, 500);
      await updateProfile(user, { photoURL: url });
      profileUpdates.photoURL = url;
    }

    if (Object.keys(profileUpdates).length > 1) {
      await updateDoc(doc(db, 'users', user.uid), profileUpdates);
    }

    return { success: true, user };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Profile update failed.' };
  }
}

/**
 * Resend email verification
 */
export async function resendVerificationEmail(): Promise<EmailAuthResult> {
  try {
    const user = auth.currentUser;
    if (!user) return { success: false, error: 'No authenticated user.' };
    await sendEmailVerification(user);
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Could not send verification email.' };
  }
}

/**
 * Delete user account (requires recent login)
 */
export async function deleteAccount(): Promise<EmailAuthResult> {
  try {
    const user = auth.currentUser;
    if (!user) return { success: false, error: 'No authenticated user.' };

    // Delete Firestore profile first
    await deleteDoc(doc(db, 'users', user.uid));
    // Then delete Auth user
    await deleteUser(user);
    return { success: true };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/requires-recent-login') {
      return { success: false, error: 'Please sign in again to confirm account deletion.' };
    }
    return { success: false, error: err instanceof Error ? err.message : 'Account deletion failed.' };
  }
}

/**
 * Get user profile from Firestore
 */
export async function getUserProfile(uid: string): Promise<UserProfileData | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return snap.data() as UserProfileData;
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    return null;
  }
}

/**
 * Sync current user profile to Firestore (called on auth state change)
 */
export async function syncUserProfileToFirestore(
  firebaseUser: User,
  explicitProvider?: string
): Promise<void> {
  const userPath = `users/${firebaseUser.uid}`;
  const userRef = doc(db, 'users', firebaseUser.uid);
  const nowIso = new Date().toISOString();
  const provider = explicitProvider || firebaseUser.providerData?.[0]?.providerId || 'password';

  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as UserProfileData;
      const updated: UserProfileData = {
        uid: firebaseUser.uid,
        provider,
        role: existing.role || 'customer',
        createdAt: existing.createdAt || nowIso,
        updatedAt: nowIso,
        ...(firebaseUser.displayName ? { displayName: firebaseUser.displayName.slice(0, 120) } : existing.displayName ? { displayName: existing.displayName } : {}),
        ...(firebaseUser.email ? { email: firebaseUser.email.slice(0, 180) } : existing.email ? { email: existing.email } : {}),
        ...(firebaseUser.phoneNumber ? { phoneNumber: firebaseUser.phoneNumber.slice(0, 32) } : existing.phoneNumber ? { phoneNumber: existing.phoneNumber } : {}),
        ...(firebaseUser.photoURL ? { photoURL: firebaseUser.photoURL.slice(0, 500) } : existing.photoURL ? { photoURL: existing.photoURL } : {}),
      };
      await setDoc(userRef, updated);
    } else {
      const created: UserProfileData = {
        uid: firebaseUser.uid,
        provider,
        role: 'customer',
        createdAt: nowIso,
        updatedAt: nowIso,
        ...(firebaseUser.displayName ? { displayName: firebaseUser.displayName.slice(0, 120) } : {}),
        ...(firebaseUser.email ? { email: firebaseUser.email.slice(0, 180) } : {}),
        ...(firebaseUser.phoneNumber ? { phoneNumber: firebaseUser.phoneNumber.slice(0, 32) } : {}),
        ...(firebaseUser.photoURL ? { photoURL: firebaseUser.photoURL.slice(0, 500) } : {}),
      };
      await setDoc(userRef, created);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}