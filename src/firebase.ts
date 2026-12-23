import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  reload,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  AccountRole,
  AgeGroup,
  BloodGroup,
  ConsultationRecord,
  ExperienceLevel,
  ExpertAgent,
  GenderOption,
  ProfileEditableFields,
  SignupProfileDefaults,
  SupportedLanguage,
  ThemePreference,
  TrainingExample,
  TranscriptMessage,
  UserProfile,
} from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface FormattedAuthError {
  message: string;
  needsConsoleSetup?: boolean;
}

export function formatAuthError(error: unknown): FormattedAuthError {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { message: 'Incorrect email or password. Please check your credentials and try again.' };
    case 'auth/email-already-in-use':
      return { message: 'An account with this email already exists. Try signing in instead.' };
    case 'auth/invalid-email':
      return { message: 'Please enter a valid email address.' };
    case 'auth/weak-password':
      return { message: 'Password must be at least 6 characters long.' };
    case 'auth/too-many-requests':
      return { message: 'Too many attempts. Please wait a moment and try again.' };
    case 'auth/popup-closed-by-user':
      return { message: 'Google sign-in window was closed before finishing. Please try again.' };
    case 'auth/popup-blocked':
      return { message: 'Pop-up was blocked by your browser. Please allow pop-ups for this site.' };
    case 'auth/network-request-failed':
      return { message: 'Network error. Please check your connection and try again.' };
    case 'auth/operation-not-allowed':
      return {
        message:
          'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Enable it there, or continue with Google right now.',
        needsConsoleSetup: true,
      };
    case 'auth/unauthorized-domain':
      return {
        message:
          'This domain is not authorized for Firebase sign-in yet. Add this app domain under Firebase Console → Authentication → Settings → Authorized domains.',
        needsConsoleSetup: true,
      };
    default:
      return {
        message: error instanceof Error ? error.message.replace(/^Firebase:\s*/i, '') : 'Authentication failed. Please try again.',
      };
  }
}

export interface LoginEmailAlertResponse {
  sent: boolean;
  configured: boolean;
  skipped?: boolean;
  to?: string;
  reason?: string;
}

export async function requestLoginAlertEmail(
  user: User,
  method: 'email' | 'google' | 'test'
): Promise<LoginEmailAlertResponse> {
  const idToken = await user.getIdToken();
  const res = await fetch('/api/auth/login-alert', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ method }),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string; reason?: string };
    return {
      sent: false,
      configured: false,
      reason: errBody.reason || errBody.error || 'Unable to trigger login email alert.',
    };
  }

  return (await res.json()) as LoginEmailAlertResponse;
}

export async function signInWithGoogle(): Promise<User> {
  await setPersistence(auth, browserLocalPersistence);
  const result = await signInWithPopup(auth, googleProvider);
  void requestLoginAlertEmail(result.user, 'google').catch(() => {
    // Non-blocking: never prevent sign-in if email relay is temporarily unavailable
  });
  return result.user;
}

export async function signInWithEmail(
  email: string,
  password: string,
  rememberMe: boolean
): Promise<User> {
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  void requestLoginAlertEmail(result.user, 'email').catch(() => {
    // Non-blocking: never prevent sign-in if email relay is temporarily unavailable
  });
  return result.user;
}

export async function signUpWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<User> {
  await setPersistence(auth, browserLocalPersistence);
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = fullName.trim().slice(0, 100);
  if (cleanName) {
    await updateProfile(result.user, { displayName: cleanName });
  }
  await sendEmailVerification(result.user);
  return result.user;
}

export async function resetPasswordWithEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function refreshCurrentUser(user: User): Promise<User> {
  await reload(user);
  return auth.currentUser ?? user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function buildSanitizedProfileFields(
  source: Partial<ProfileEditableFields>,
  fallback: Partial<UserProfile> = {}
) {
  return {
    phone: (source.phone ?? fallback.phone ?? '').trim().slice(0, 30),
    accountRole: (source.accountRole ?? fallback.accountRole ?? 'Both (Health & Career)') as AccountRole,
    organization: (source.organization ?? fallback.organization ?? '').trim().slice(0, 120),
    city: (source.city ?? fallback.city ?? '').trim().slice(0, 100),
    ageGroup: (source.ageGroup ?? fallback.ageGroup ?? 'Prefer not to say') as AgeGroup,
    dateOfBirth: (source.dateOfBirth ?? fallback.dateOfBirth ?? '').trim().slice(0, 20),
    gender: (source.gender ?? fallback.gender ?? 'Prefer not to say') as GenderOption,
    jobTitle: (source.jobTitle ?? fallback.jobTitle ?? '').trim().slice(0, 100),
    experienceLevel: (source.experienceLevel ?? fallback.experienceLevel ?? 'Not specified') as ExperienceLevel,
    addressLine: (source.addressLine ?? fallback.addressLine ?? '').trim().slice(0, 200),
    state: (source.state ?? fallback.state ?? '').trim().slice(0, 80),
    postalCode: (source.postalCode ?? fallback.postalCode ?? '').trim().slice(0, 20),
    country: (source.country ?? fallback.country ?? 'India').trim().slice(0, 80),
    secondaryLanguage: (source.secondaryLanguage ?? fallback.secondaryLanguage ?? 'None').trim().slice(0, 40),
    bloodGroup: (source.bloodGroup ?? fallback.bloodGroup ?? 'Unknown') as BloodGroup,
    knownAllergies: (source.knownAllergies ?? fallback.knownAllergies ?? '').trim().slice(0, 240),
    medicalConditions: (source.medicalConditions ?? fallback.medicalConditions ?? '').trim().slice(0, 300),
    emergencyContactName: (source.emergencyContactName ?? fallback.emergencyContactName ?? '').trim().slice(0, 100),
    emergencyContactPhone: (source.emergencyContactPhone ?? fallback.emergencyContactPhone ?? '').trim().slice(0, 30),
    consultationGoals: (source.consultationGoals ?? fallback.consultationGoals ?? '').trim().slice(0, 400),
    marketingOptIn: Boolean(source.marketingOptIn ?? fallback.marketingOptIn ?? false),
    themePreference: (source.themePreference ?? fallback.themePreference) === 'dark' ? 'dark' : 'light' as ThemePreference,
  };
}

export async function ensureUserProfile(
  user: User,
  defaults?: SignupProfileDefaults
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const extra = buildSanitizedProfileFields(defaults || {});
    const profilePayload = {
      uid: user.uid,
      displayName: (
        defaults?.displayName?.trim() ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'User'
      ).slice(0, 100),
      email: (user.email || 'user@example.com').slice(0, 200),
      preferredLanguage: (defaults?.preferredLanguage || 'Auto-Detect') as SupportedLanguage,
      ...extra,
      acceptedTerms: defaults?.acceptedTerms ?? true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    return {
      uid: profilePayload.uid,
      displayName: profilePayload.displayName,
      email: profilePayload.email,
      preferredLanguage: profilePayload.preferredLanguage,
      ...extra,
      acceptedTerms: profilePayload.acceptedTerms,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  current: UserProfile,
  updates: ProfileEditableFields
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const cleanName = updates.displayName.trim().slice(0, 100) || current.displayName;
    const extra = buildSanitizedProfileFields(updates, current);

    await setDoc(
      ref,
      {
        uid,
        displayName: cleanName,
        email: current.email,
        preferredLanguage: updates.preferredLanguage,
        ...extra,
        createdAt: current.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return {
      ...current,
      displayName: cleanName,
      preferredLanguage: updates.preferredLanguage,
      ...extra,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserThemePreference(
  uid: string,
  current: UserProfile,
  themePreference: ThemePreference
): Promise<UserProfile> {
  return updateUserProfile(uid, current, {
    displayName: current.displayName,
    preferredLanguage: current.preferredLanguage,
    themePreference,
  });
}

export async function loadCustomAgents(uid: string): Promise<ExpertAgent[]> {
  const path = `users/${uid}/agents`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExpertAgent);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCustomAgent(
  uid: string,
  agent: Omit<ExpertAgent, 'updatedAt'> & { createdAt?: unknown },
  isExisting: boolean
): Promise<ExpertAgent> {
  const agentId = sanitizeId(agent.id);
  const path = `users/${uid}/agents/${agentId}`;
  const ref = doc(db, 'users', uid, 'agents', agentId);
  try {
    const existingSnap = isExisting ? await getDoc(ref) : null;
    const payload = {
      id: agentId,
      ownerId: uid,
      name: agent.name.trim().slice(0, 80),
      title: agent.title.trim().slice(0, 100),
      domain: agent.domain,
      specialty: agent.specialty.trim().slice(0, 120),
      description: agent.description.trim().slice(0, 500),
      voiceName: agent.voiceName.slice(0, 40) || 'Zephyr',
      defaultLanguage: agent.defaultLanguage.slice(0, 40) || 'Auto-Detect',
      tone: agent.tone.trim().slice(0, 60) || 'Clear and empathetic',
      systemInstruction: agent.systemInstruction.trim().slice(0, 3000),
      avatarUrl: (agent.avatarUrl || '').slice(0, 300),
      isBuiltInOverride: Boolean(agent.isBuiltInOverride),
      createdAt: existingSnap?.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...agent,
      id: agentId,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCustomAgent(uid: string, agentId: string): Promise<void> {
  const path = `users/${uid}/agents/${agentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'agents', sanitizeId(agentId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadTrainingExamples(uid: string): Promise<TrainingExample[]> {
  const path = `users/${uid}/trainingExamples`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TrainingExample);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addTrainingExample(
  uid: string,
  input: Omit<TrainingExample, 'id' | 'ownerId' | 'createdAt'>
): Promise<TrainingExample> {
  const exampleId = sanitizeId(`ex_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `users/${uid}/trainingExamples/${exampleId}`;
  try {
    const payload = {
      id: exampleId,
      ownerId: uid,
      agentId: sanitizeId(input.agentId),
      domain: input.domain,
      text: input.text.trim().slice(0, 500),
      intentLabel: input.intentLabel.trim().slice(0, 80),
      urgencyOrLevel: input.urgencyOrLevel.trim().slice(0, 40) || 'Routine',
      guidance: input.guidance.trim().slice(0, 600),
      language: input.language.trim().slice(0, 40) || 'English',
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'trainingExamples', exampleId), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTrainingExample(uid: string, exampleId: string): Promise<void> {
  const path = `users/${uid}/trainingExamples/${exampleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'trainingExamples', sanitizeId(exampleId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadConsultations(uid: string): Promise<ConsultationRecord[]> {
  const path = `users/${uid}/consultations`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as ConsultationRecord & { createdAt?: { toDate?: () => Date } };
      const dateStr = data.createdAt?.toDate
        ? data.createdAt.toDate().toLocaleString()
        : new Date().toLocaleString();
      return {
        ...data,
        createdAtDisplay: dateStr,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveConsultationWithTranscript(
  uid: string,
  record: Omit<ConsultationRecord, 'id' | 'ownerId' | 'status' | 'createdAt' | 'createdAtDisplay'>,
  messages: TranscriptMessage[]
): Promise<ConsultationRecord> {
  const consultationId = sanitizeId(`con_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `users/${uid}/consultations/${consultationId}`;
  try {
    const batch = writeBatch(db);
    const consultationRef = doc(db, 'users', uid, 'consultations', consultationId);

    const consultationPayload = {
      id: consultationId,
      ownerId: uid,
      agentId: sanitizeId(record.agentId),
      agentName: record.agentName.slice(0, 80),
      agentTitle: record.agentTitle.slice(0, 100),
      domain: record.domain,
      language: record.language.slice(0, 40),
      durationSeconds: Math.max(0, Math.min(86400, Math.round(record.durationSeconds))),
      chiefConcern: record.chiefConcern.slice(0, 300) || 'Consultation Session',
      summary: record.summary.slice(0, 3000) || 'Consultation completed.',
      keyFindings: record.keyFindings.slice(0, 12).map((s) => s.slice(0, 300)),
      recommendations: record.recommendations.slice(0, 12).map((s) => s.slice(0, 300)),
      detectedIntents: record.detectedIntents.slice(0, 10).map((s) => s.slice(0, 100)),
      status: 'completed' as const,
      createdAt: serverTimestamp(),
    };

    batch.set(consultationRef, consultationPayload);

    const boundedMessages = messages.slice(0, 200);
    boundedMessages.forEach((msg, index) => {
      const msgId = sanitizeId(`msg_${index}_${Date.now()}`);
      const msgRef = doc(db, 'users', uid, 'consultations', consultationId, 'messages', msgId);
      batch.set(msgRef, {
        id: msgId,
        ownerId: uid,
        role: msg.role,
        text: msg.text.slice(0, 4000) || ' ',
        mlIntent: (msg.mlIntent || '').slice(0, 100),
        sequence: index,
        createdAt: serverTimestamp(),
      });
    });

    await batch.commit();

    return {
      ...consultationPayload,
      createdAtDisplay: new Date().toLocaleString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadConsultationMessages(
  uid: string,
  consultationId: string
): Promise<TranscriptMessage[]> {
  const path = `users/${uid}/consultations/${consultationId}/messages`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('sequence', 'asc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TranscriptMessage);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteConsultationRecord(uid: string, consultationId: string): Promise<void> {
  const path = `users/${uid}/consultations/${consultationId}`;
  try {
    // Delete child messages first if present, then parent doc
    const messagesSnap = await getDocs(
      query(
        collection(db, `users/${uid}/consultations/${consultationId}/messages`),
        where('ownerId', '==', uid),
        limit(200)
      )
    );
    const batch = writeBatch(db);
    messagesSnap.docs.forEach((m) => batch.delete(m.ref));
    batch.delete(doc(db, 'users', uid, 'consultations', sanitizeId(consultationId)));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
