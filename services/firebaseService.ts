import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  collection,
  where,
  limit,
  getDocs,
  onSnapshot,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { UserProfile, Transaction, TransactionType } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// ============================================================================
// CONNECTION VALIDATION & STRUCTURED ERROR HANDLING
// ============================================================================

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
testConnection();

// ============================================================================
// SANITIZATION HELPERS (Aligned with firebase-blueprint.json)
// ============================================================================

const sanitizeName = (name?: string | null): string => {
  const trimmed = (name || 'User').trim().slice(0, 100);
  return trimmed.length > 0 ? trimmed : 'User';
};

const sanitizeTransactionPayload = (userId: string, tx: Transaction) => {
  const cleanTitle = (tx.title || 'Untitled').trim().slice(0, 120) || 'Untitled';
  const cleanAmount = Math.min(Math.max(Number(tx.amount) || 0, 0.01), 1000000000);
  const cleanType = tx.type === TransactionType.INCOME ? TransactionType.INCOME : TransactionType.EXPENSE;
  const cleanCategory = String(tx.category || 'Others').trim().slice(0, 60) || 'Others';
  const cleanDate = (tx.date || new Date().toISOString()).slice(0, 40);
  const cleanNotes = tx.notes ? tx.notes.trim().slice(0, 500) : '';

  const payload: Record<string, any> = {
    id: tx.id,
    user_id: userId,
    title: cleanTitle,
    amount: cleanAmount,
    type: cleanType,
    category: cleanCategory,
    date: cleanDate,
  };

  if (cleanNotes.length > 0) {
    payload.notes = cleanNotes;
  }

  return payload;
};

// ============================================================================
// AUTHENTICATION (Google Sign-In)
// ============================================================================

export const fbLoginWithGoogle = async (): Promise<{ user: UserProfile | null; error: string | null }> => {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    const profile = await fbGetOrCreateProfile(result.user);
    return { user: profile, error: null };
  } catch (e: any) {
    return { user: null, error: e?.message || 'Google sign-in failed.' };
  }
};

export const fbLogout = async () => {
  await signOut(auth);
};

// ============================================================================
// PROFILES
// ============================================================================

export const fbGetProfile = async (userId: string): Promise<UserProfile | null> => {
  const path = `profiles/${userId}`;
  try {
    const docRef = doc(db, 'profiles', userId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data() as UserProfile;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
};

export const fbGetOrCreateProfile = async (firebaseUser: FirebaseUser): Promise<UserProfile> => {
  const path = `profiles/${firebaseUser.uid}`;
  const docRef = doc(db, 'profiles', firebaseUser.uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    const existingData = existingSnap.data() as UserProfile;
    const now = Date.now();
    try {
      await updateDoc(docRef, { lastLogin: now, cloudConnected: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return { ...existingData, lastLogin: now, cloudConnected: true };
  }

  const newProfile: UserProfile = {
    id: firebaseUser.uid,
    email: (firebaseUser.email || '').slice(0, 254),
    name: sanitizeName(firebaseUser.displayName || firebaseUser.email?.split('@')[0]),
    currency: 'USD',
    theme: 'light',
    privacyMode: false,
    budgetAlerts: true,
    lastLogin: Date.now(),
    cloudConnected: true,
  };

  try {
    await setDoc(docRef, newProfile);
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};

export const fbUpdateProfile = async (userId: string, profile: UserProfile) => {
  const path = `profiles/${userId}`;
  try {
    const docRef = doc(db, 'profiles', userId);
    await updateDoc(docRef, {
      name: sanitizeName(profile.name),
      currency: profile.currency,
      theme: profile.theme,
      privacyMode: Boolean(profile.privacyMode),
      budgetAlerts: profile.budgetAlerts ?? true,
      lastLogin: profile.lastLogin || Date.now(),
      cloudConnected: profile.cloudConnected ?? true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

// ============================================================================
// TRANSACTIONS
// ============================================================================

export const fbSaveTransaction = async (userId: string, tx: Transaction) => {
  const path = `transactions/${tx.id}`;
  try {
    const payload = sanitizeTransactionPayload(userId, tx);
    await setDoc(doc(db, 'transactions', tx.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};

export const fbDeleteTransaction = async (txId: string) => {
  const path = `transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'transactions', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

export const fbLoadTransactions = async (userId: string): Promise<Transaction[]> => {
  const path = 'transactions';
  try {
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId),
      limit(500)
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs
      .map((d) => d.data() as Transaction)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
};

export const fbSubscribeTransactions = (
  userId: string,
  onData: (txs: Transaction[]) => void,
  onError?: (err: Error) => void
): Unsubscribe => {
  const path = 'transactions';
  const q = query(
    collection(db, 'transactions'),
    where('user_id', '==', userId),
    limit(500)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const txs = snapshot.docs
        .map((d) => d.data() as Transaction)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      onData(txs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
};

export const fbPurgeUserTransactions = async (userId: string): Promise<number> => {
  const path = 'transactions';
  try {
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId),
      limit(500)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return 0;

    const batch = writeBatch(db);
    snapshot.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return snapshot.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

// ============================================================================
// TOOLS
// ============================================================================

export const fbSaveToolData = async (userId: string, toolId: string, toolData: any) => {
  const safeToolId = toolId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const rowId = `${userId}_${safeToolId}`.slice(0, 128);
  const path = `tools/${rowId}`;
  try {
    await setDoc(doc(db, 'tools', rowId), {
      user_id: userId,
      tool_id: safeToolId,
      data: toolData,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const fbLoadToolData = async (userId: string, toolId: string): Promise<any | null> => {
  const safeToolId = toolId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const rowId = `${userId}_${safeToolId}`.slice(0, 128);
  const path = `tools/${rowId}`;
  try {
    const docRef = doc(db, 'tools', rowId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data().data;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
};

export const fbLoadAllToolsData = async (userId: string): Promise<Record<string, any>> => {
  const path = 'tools';
  try {
    const q = query(
      collection(db, 'tools'),
      where('user_id', '==', userId),
      limit(100)
    );
    const snapshot = await getDocs(q);
    const result: Record<string, any> = {};
    snapshot.docs.forEach((d) => {
      const data = d.data();
      if (data.tool_id) {
        result[data.tool_id] = data.data;
      }
    });
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
};
