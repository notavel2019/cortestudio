import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  evaluateTrialStatus,
  getPlanPriceBrl,
  PRIMARY_DOMAIN,
  sanitizeDisplayName,
  sanitizePhotoUrl,
  SubscriptionPlanId,
  TRIAL_DURATION_DAYS,
  TrialEvaluation,
  UserAccountRecord,
} from '../editor/subscription';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';

export interface AuthTrialState {
  authReady: boolean;
  user: User | null;
  account: UserAccountRecord | null;
  trial: TrialEvaluation | null;
  loadingAccount: boolean;
  signingIn: boolean;
  updatingPlan: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  selectPaidPlan: (plan: 'monthly' | 'annual') => Promise<boolean>;
  clearAuthError: () => void;
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function parseUserAccountDoc(uid: string, data: Record<string, unknown>): UserAccountRecord {
  const plan: SubscriptionPlanId =
    data.plan === 'monthly' || data.plan === 'annual' ? data.plan : 'trial';
  return {
    uid,
    email: typeof data.email === 'string' ? data.email : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : 'Criador',
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
    plan,
    planPriceBrl: getPlanPriceBrl(plan),
    trialDays: TRIAL_DURATION_DAYS,
    domain: typeof data.domain === 'string' ? data.domain : PRIMARY_DOMAIN,
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

export function useAuthTrial(): AuthTrialState {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccountRecord | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [updatingPlan, setUpdatingPlan] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setAccount(null);
        setLoadingAccount(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid || !user) return;

    let cancelled = false;
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);

    const ensureUserDocument = async () => {
      setLoadingAccount(true);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const email = (user.email ?? '').trim().slice(0, 254);
          if (!email) {
            setAuthError('Sua conta Google precisa ter um e-mail verificado para iniciar o teste grátis.');
            setLoadingAccount(false);
            return;
          }
          const displayName = sanitizeDisplayName(user.displayName, email);
          const photoURL = sanitizePhotoUrl(user.photoURL);
          const payload: Record<string, unknown> = {
            uid,
            email,
            displayName,
            plan: 'trial',
            planPriceBrl: 0,
            trialDays: TRIAL_DURATION_DAYS,
            domain: PRIMARY_DOMAIN,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (photoURL) {
            payload.photoURL = photoURL;
          }
          try {
            await setDoc(userRef, payload);
          } catch (createErr) {
            handleFirestoreError(createErr, OperationType.CREATE, userPath);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError('Não foi possível sincronizar sua conta agora. Tente novamente.');
        }
        handleFirestoreError(err, OperationType.GET, userPath);
      } finally {
        if (!cancelled) {
          setLoadingAccount(false);
        }
      }
    };

    void ensureUserDocument();

    const unsubscribe = onSnapshot(
      userRef,
      (snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          setAccount(parseUserAccountDoc(uid, snap.data() as Record<string, unknown>));
          setLoadingAccount(false);
        }
      },
      (error) => {
        if (!cancelled) {
          setLoadingAccount(false);
        }
        handleFirestoreError(error, OperationType.GET, userPath);
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, uid, user]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Login cancelado. Clique novamente para entrar com sua conta Google.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('O navegador bloqueou a janela do Google. Libere pop-ups e tente novamente.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Domínio ainda não autorizado no Firebase Auth. Adicione ${PRIMARY_DOMAIN} nos domínios autorizados.`,
        );
      } else {
        setAuthError('Não foi possível entrar com o Google agora. Tente novamente em instantes.');
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const selectPaidPlan = useCallback(
    async (plan: 'monthly' | 'annual'): Promise<boolean> => {
      if (!auth.currentUser) {
        setAuthError('Faça login com o Google antes de ativar um plano.');
        return false;
      }
      setUpdatingPlan(true);
      setAuthError(null);
      const userPath = `users/${auth.currentUser.uid}`;
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          plan,
          planPriceBrl: getPlanPriceBrl(plan),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        setAuthError('Não foi possível atualizar seu plano agora.');
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      } finally {
        setUpdatingPlan(false);
      }
    },
    [],
  );

  const trial = useMemo<TrialEvaluation | null>(() => {
    if (!account) return null;
    return evaluateTrialStatus(account);
  }, [account]);

  return {
    authReady,
    user,
    account,
    trial,
    loadingAccount,
    signingIn,
    updatingPlan,
    authError,
    signInWithGoogle,
    signOutUser,
    selectPaidPlan,
    clearAuthError: () => setAuthError(null),
  };
}
