import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthContext } from './authContext';
import { assertSession, getRecoveryGeneration, subscribeSessionRecovery, setSessionExpiredHandler } from '../../../api/client';
import { tokens } from '../../../api/tokenStore';
import { getCurrentUser, login as apiLogin, register, confirmRegistration, revokeToken } from '../../../api/auth';
import { updateProfile as apiUpdateProfile } from '../../../api/profile';
import { clearGoogleProof } from './googleFlow';
import { setAuthFlash } from './navigation';

const privateQuery = (query) => ['profile', 'addresses', 'orders', 'points', 'cart', 'googleConnection', 'admin'].includes(query.queryKey[0]);

function isProtectedPathname(pathname) {
  return (
    pathname === '/profile' ||
    pathname.startsWith('/profile/') ||
    pathname === '/cart' ||
    pathname === '/checkout' ||
    pathname === '/orders' ||
    pathname.startsWith('/orders/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

export default function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);
  const recoveryGeneration = useSyncExternalStore(subscribeSessionRecovery, getRecoveryGeneration);
  const [generation, setGeneration] = useState(() => tokens.getGeneration());
  const [hasStoredSession, setHasStoredSession] = useState(() => tokens.hasSession());
  const [isCompletingAuth, setIsCompletingAuth] = useState(false);

  const clearPrivate = useCallback(() => {
    queryClient.cancelQueries({ predicate: privateQuery });
    queryClient.removeQueries({ predicate: privateQuery });
  }, [queryClient]);

  const clearSession = useCallback(() => {
    clearGoogleProof();
    tokens.clear();
    setGeneration(tokens.getGeneration());
    setHasStoredSession(false);
    setIsCompletingAuth(false);
    clearPrivate();
  }, [clearPrivate]);

  const handleSessionExpired = useCallback(() => {
    const current = locationRef.current;
    const isProtected = isProtectedPathname(current?.pathname || '');
    if (isProtected) setAuthFlash('sessionExpired');
    clearSession();
    if (isProtected) {
      navigate('/login', { replace: true, state: { from: current, sessionExpired: true } });
    }
  }, [clearSession, navigate]);

  useEffect(() => {
    setSessionExpiredHandler(handleSessionExpired);
    return () => setSessionExpiredHandler(null);
  }, [handleSessionExpired]);

  useEffect(() => {
    const handleStorage = (event) => {
      if (!['refreshToken', 'authSessionMarker', null].includes(event.key)) return;
      if (sessionStorage.getItem('refreshToken')) return;
      if (event.key === 'refreshToken' && event.newValue !== null) return;
      tokens.syncExternal();
      sessionStorage.removeItem('googleFlow');
      setGeneration(tokens.getGeneration());
      setHasStoredSession(tokens.hasSession());
      setIsCompletingAuth(false);
      clearPrivate();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [clearPrivate]);

  const profileQuery = useQuery({
    queryKey: ['profile', generation],
    queryFn: ({ signal }) => getCurrentUser({ signal }),
    enabled: hasStoredSession,
    staleTime: 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const acceptSession = useCallback(async (result) => {
    if (!result.committed) throw new Error('Phiên đăng nhập đã thay đổi.');
    assertSession(result.generation);
    clearPrivate();
    setGeneration(result.generation);
    setHasStoredSession(true);
    try {
      const profile = await queryClient.fetchQuery({
        queryKey: ['profile', result.generation],
        queryFn: ({ signal }) => getCurrentUser({ signal }), retry: false,
      });
      assertSession(result.generation);
      return { success: true, profile };
    } catch (error) {
      assertSession(result.generation);
      return { success: true, profile: null, profileError: error };
    }
  }, [queryClient, clearPrivate]);

  const login = useCallback(async (...args) => acceptSession(await apiLogin(...args)), [acceptSession]);
  const confirmSignup = useCallback(async (...args) => acceptSession(await confirmRegistration(...args)), [acceptSession]);
  const logout = useCallback(async () => {
    const secret = tokens.getRefresh();
    clearSession();
    void revokeToken(secret);
  }, [clearSession]);
  const updateProfile = useCallback(async (arg) => {
    const target = tokens.getGeneration();
    const updated = await apiUpdateProfile(typeof arg === 'string' ? { displayName: arg } : arg);
    assertSession(target);
    queryClient.setQueryData(['profile', target], updated);
    return updated;
  }, [queryClient]);
  const refreshProfile = useCallback(async () => {
    const target = tokens.getGeneration();
    const profile = await getCurrentUser();
    assertSession(target);
    queryClient.setQueryData(['profile', target], profile);
    return profile;
  }, [queryClient]);

  const needsRecovery = recoveryGeneration === generation;
  const status = !hasStoredSession ? 'guest' : needsRecovery ? 'error' : profileQuery.isPending ? 'checking'
    : profileQuery.isError ? 'error' : 'authenticated';
  const error = needsRecovery ? {
    status: 409, code: 'SESSION_RECOVERY_REQUIRED', type: 'server',
    message: 'Không xác định được kết quả làm mới phiên. Vui lòng đăng nhập lại.',
  } : profileQuery.error ? {
    status: profileQuery.error.status, code: profileQuery.error.code,
    type: profileQuery.error.status === 403 ? 'forbidden' : 'server',
    message: profileQuery.error.message,
  } : null;

  return <AuthContext.Provider value={{
    user: status === 'authenticated' ? profileQuery.data : null,
    status, error, generation, isAuthenticated: status === 'authenticated',
    isLoading: status === 'checking', isCompletingAuth: isCompletingAuth && !needsRecovery, setCompletingAuth: setIsCompletingAuth,
    login, register, confirmSignup, acceptSession, logout, clearSession,
    updateProfile, refreshProfile, retryBootstrap: () => profileQuery.refetch(),
  }}>{children}</AuthContext.Provider>;
}
