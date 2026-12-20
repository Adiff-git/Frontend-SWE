import { useEffect, useState } from 'react';
import {
  IconAlertTriangle,
  IconBrandGoogle,
  IconLock,
  IconMail,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../../hooks/useAuth';
import { changePassword, deactivateAccount } from '../../../api/auth';
import { assertSession } from '../../../api/client';
import { tokens } from '../../../api/tokenStore';
import { createEmailChallenge, getEmailChallenge, confirmEmailChallenge, reauthenticate, getGoogleConnection, createInitialPassword } from '../../../api/identity';
import { beginGoogle, takeGoogleProof, clearGoogleProof } from '../auth/googleFlow';
import { setAuthFlash } from '../auth/navigation';
import { accountSecurityErrorMessage, validateAuth, validateCurrentPassword } from '../auth/authValidation';
import FormField from '../../../components/FormField';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';
import PasswordField from '../auth/PasswordField';
import './AccountSecurity.css';

const deliveryLabels = { QUEUED: 'Đang chờ gửi', SENT: 'Đã gửi', FAILED: 'Gửi thất bại', EXPIRED: 'Đã hết hạn' };

function panelForOperation(operation) {
  if (operation === 'EMAIL_CHANGE') return 'email';
  if (operation === 'CONNECT_GOOGLE') return 'google';
  if (operation === 'INITIAL_PASSWORD') return 'password';
  return null;
}

export default function AccountSecurity() {
  const { user, generation, refreshProfile, clearSession } = useAuth();
  const navigate = useNavigate();
  const [googleProof, setGoogleProof] = useState(takeGoogleProof);
  const [activePanel, setActivePanel] = useState(() => panelForOperation(takeGoogleProof()?.operation));
  const [destination, setDestination] = useState(() => takeGoogleProof()?.context?.destination || user.email || '');
  const [challenge, setChallenge] = useState(() => takeGoogleProof()?.context?.challenge || null);
  const [purpose, setPurpose] = useState(() => takeGoogleProof()?.context?.purpose || 'EMAIL_CHANGE');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [notice, setNotice] = useState(null);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [deactivateError, setDeactivateError] = useState(null);

  const connection = useQuery({
    queryKey: ['googleConnection', user.id, generation],
    queryFn: ({ signal }) => getGoogleConnection({ signal }),
    retry: false,
  });

  useEffect(() => {
    if (!googleProof) return;
    const timer = setTimeout(() => {
      clearGoogleProof();
      setGoogleProof(null);
    }, Date.parse(googleProof.expiresAt) - Date.now());
    return () => clearTimeout(timer);
  }, [googleProof]);

  function hasProofFor(operation) {
    return (
      googleProof?.operation === operation
      && googleProof.sessionMarker === tokens.getSessionMarker()
      && Boolean(googleProof.recentAuthProof)
    );
  }

  async function proofFor(operation) {
    if (user.hasLocalPassword) {
      const invalidCurrent = validateCurrentPassword(password);
      if (invalidCurrent) throw new Error(invalidCurrent);
      return (await reauthenticate(operation, password)).recentAuthProof;
    }
    if (!hasProofFor(operation) || !(Date.parse(googleProof.expiresAt) > Date.now())) {
      throw new Error('Vui lòng xác thực lại bằng Google cho thao tác này.');
    }
    return googleProof.recentAuthProof;
  }

  function selectPanel(panel) {
    setNotice(null);
    setPassword('');
    setNewPassword('');
    setConfirmation('');
    setActivePanel(panel);
  }

  function togglePanel(panel) {
    selectPanel(activePanel === panel ? null : panel);
  }

  const action = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async (name) => {
      const owner = tokens.getGeneration();
      setNotice(null);
      if (name === 'challenge' || name === 'verify') {
        const nextPurpose = name === 'verify' ? 'REGISTRATION' : 'EMAIL_CHANGE';
        const target = name === 'verify' ? user.email : destination.trim();
        const invalid = validateAuth({ email: target, password: 'password123', confirmPassword: 'password123' }, true).email;
        if (invalid) throw new Error(invalid);
        const result = await createEmailChallenge(nextPurpose, target);
        assertSession(owner);
        setDestination(target);
        setPurpose(nextPurpose);
        setChallenge(result);
        setCode('');
        selectPanel('email');
      } else if (name === 'status') {
        const result = await getEmailChallenge(challenge.id);
        assertSession(owner);
        setChallenge(result);
      } else if (name === 'confirm') {
        if (!/^[0-9]{6}$/.test(code)) throw new Error('Mã xác nhận phải gồm 6 chữ số.');
        const proof = purpose === 'EMAIL_CHANGE' ? await proofFor('EMAIL_CHANGE') : undefined;
        try {
          await confirmEmailChallenge(challenge.id, code, proof);
          clearGoogleProof();
          setGoogleProof(null);
        } catch (err) {
          if (err?.status === 401 || err?.status === 409) {
            clearGoogleProof();
            setGoogleProof(null);
          }
          throw err;
        }
        assertSession(owner);
        await refreshProfile();
        setChallenge(null);
        setActivePanel(null);
        setNotice('Email đã được xác nhận.');
      } else if (name.startsWith('reauth:')) {
        await beginGoogle({ mode: 'REAUTH', operation: name.split(':')[1], context: { challenge, purpose, destination } });
      } else if (name === 'link') {
        const proof = await proofFor('CONNECT_GOOGLE');
        clearGoogleProof();
        setGoogleProof(null);
        await beginGoogle({ mode: 'LINK', recentAuthProof: proof });
      } else if (name === 'password') {
        if (user.hasLocalPassword) {
          const invalidCurrent = validateCurrentPassword(password);
          if (invalidCurrent) throw new Error(invalidCurrent);
        }
        const invalid = validateAuth({ email: 'validation@example.test', password: newPassword, confirmPassword: confirmation }, true);
        if (invalid.password || invalid.confirmPassword) throw new Error(invalid.password || invalid.confirmPassword);
        if (user.hasLocalPassword) await changePassword(password, newPassword);
        else {
          const proof = await proofFor('INITIAL_PASSWORD');
          try {
            await createInitialPassword(newPassword, proof);
            clearGoogleProof();
            setGoogleProof(null);
          } catch (err) {
            if (err?.status === 401 || err?.status === 409) {
              clearGoogleProof();
              setGoogleProof(null);
            }
            throw err;
          }
        }
        assertSession(owner);
        setAuthFlash('passwordChanged');
        clearSession();
        navigate('/login', { replace: true, state: { passwordChanged: true } });
      }
    },
    onError: async (error) => {
      if (error.code === 'SESSION_CHANGED') return;
      setNotice(accountSecurityErrorMessage(error));
      if (error.status === 409) await refreshProfile().catch(() => {});
    },
    onSettled: (_data, _error, name) => {
      if (name === 'password') {
        setPassword('');
        setNewPassword('');
        setConfirmation('');
      } else if (name === 'confirm') {
        setCode('');
        setPassword('');
      } else if (name === 'link') {
        setPassword('');
      }
    },
  });

  const deactivateMutation = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async (currentPwd) => {
      const owner = tokens.getGeneration();
      await deactivateAccount(currentPwd);
      assertSession(owner);
    },
    onSuccess: () => {
      setDeactivatePassword('');
      setDeactivateError(null);
      setDeactivateOpen(false);
      setAuthFlash('accountDeactivated');
      clearSession();
      navigate('/login', { replace: true, state: { accountDeactivated: true } });
    },
    onError: (error) => {
      if (error.code === 'SESSION_CHANGED') return;
      setDeactivateError(accountSecurityErrorMessage(error));
    },
    onSettled: () => {
      setDeactivatePassword('');
    },
  });

  function openDeactivateDialog() {
    setDeactivatePassword('');
    setDeactivateError(null);
    setDeactivateOpen(true);
  }

  function closeDeactivateDialog() {
    if (deactivateMutation.isPending) return;
    setDeactivateOpen(false);
    setDeactivatePassword('');
    setDeactivateError(null);
  }

  function submitDeactivate(event) {
    event.preventDefault();
    if (deactivateMutation.isPending) return;
    const err = validateCurrentPassword(deactivatePassword);
    if (err) {
      setDeactivateError(err);
      return;
    }
    setDeactivateError(null);
    deactivateMutation.mutate(deactivatePassword);
  }

  const pending = action.isPending || deactivateMutation.isPending;
  const emailPanelOpen = activePanel === 'email';
  const verifyingCurrentEmail = challenge && purpose === 'REGISTRATION';
  const googlePanelOpen = activePanel === 'google' && connection.data?.connected === false;
  const passwordPanelOpen = activePanel === 'password';

  return (
    <section className="account-security" aria-labelledby="account-security-title">
      <div className="account-security__header">
        <h2 id="account-security-title" className="account-security__title">
          Email và bảo mật
        </h2>
      </div>

      {notice && (
        <p role="status" className="account-security__notice">
          {notice}
        </p>
      )}

      <div className="account-security__list">
        {/* Row 1: Email */}
        <div className="account-security__item">
          <div className="account-security__row">
            <div className="account-security__row-main">
              <IconMail size={18} className="account-security__row-icon" aria-hidden="true" />
              <div className="account-security__row-text">
                <div className="account-security__row-heading">
                  <span className="account-security__row-title">Email</span>
                  <span className="account-security__status">
                    {user.emailVerified ? 'Đã xác thực' : 'Chưa xác thực'}
                  </span>
                </div>
                <p className="account-security__row-value">{user.email || 'Chưa có email'}</p>
              </div>
            </div>

            <div className="account-security__row-controls">
              {!user.emailVerified && user.email && (
                <Button
                  emphasis="outline"
                  size="compact"
                  disabled={pending}
                  onClick={() => action.mutate('verify')}
                >
                  Xác thực
                </Button>
              )}
              <Button
                emphasis="outline"
                size="compact"
                disabled={pending}
                aria-expanded={emailPanelOpen}
                onClick={() => togglePanel('email')}
              >
                {emailPanelOpen ? 'Đóng' : 'Đổi email'}
              </Button>
            </div>
          </div>

          {emailPanelOpen && (
            <fieldset disabled={pending} className="account-security__panel">
              <div className="account-security__email-row">
                <FormField
                  label={verifyingCurrentEmail ? 'Email hiện tại' : 'Email mới'}
                  type="email"
                  placeholder="name@example.com"
                  value={destination}
                  onChange={(event) => {
                    setDestination(event.target.value);
                    setChallenge(null);
                    setCode('');
                    setNotice(null);
                  }}
                />
                <Button
                  emphasis="outline"
                  size="compact"
                  className="account-security__email-send-btn"
                  onClick={() => action.mutate(verifyingCurrentEmail ? 'verify' : 'challenge')}
                >
                  {verifyingCurrentEmail ? 'Gửi lại mã' : 'Gửi mã tới email mới'}
                </Button>
              </div>

              {challenge && (
                <div className="account-security__challenge-box">
                  <p className="account-security__challenge-meta">
                    {purpose === 'REGISTRATION' ? 'Xác thực email hiện tại' : 'Đổi email'} · Nhận mã tại <strong>{destination}</strong>
                  </p>
                  <p role="status" className="account-security__challenge-meta">
                    {deliveryLabels[challenge.deliveryStatus] || 'Chưa rõ trạng thái'} · Hết hạn:{' '}
                    {new Date(challenge.expiresAt).toLocaleString('vi-VN')}
                  </p>
                  {challenge.deliveryStatus === 'QUEUED' && (
                    <Button emphasis="outline" size="compact" onClick={() => action.mutate('status')}>
                      Kiểm tra trạng thái gửi
                    </Button>
                  )}
                  <FormField
                    label="Mã xác nhận email"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="Nhập 6 chữ số"
                    value={code}
                    maxLength={6}
                    onChange={(event) => setCode(event.target.value)}
                  />
                  {purpose === 'EMAIL_CHANGE' && (
                    user.hasLocalPassword ? (
                      <PasswordField
                        label="Mật khẩu hiện tại"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete="current-password"
                      />
                    ) : hasProofFor('EMAIL_CHANGE') ? (
                      <p role="status" className="account-security__proof-banner">
                        Đã xác thực Google đến {new Date(googleProof.expiresAt).toLocaleTimeString('vi-VN')}.
                      </p>
                    ) : (
                      <div>
                        <Button
                          emphasis="outline"
                          size="compact"
                          onClick={() => action.mutate('reauth:EMAIL_CHANGE')}
                        >
                          Xác thực lại bằng Google để đổi email
                        </Button>
                      </div>
                    )
                  )}
                  <div className="account-security__row-actions">
                    <Button size="compact" onClick={() => action.mutate('confirm')}>
                      Xác nhận email
                    </Button>
                  </div>
                </div>
              )}
            </fieldset>
          )}
        </div>

        {/* Row 2: Google Connection */}
        <div className="account-security__item">
          <div className="account-security__row">
            <div className="account-security__row-main">
              <IconBrandGoogle size={18} className="account-security__row-icon" aria-hidden="true" />
              <div className="account-security__row-text">
                <div className="account-security__row-heading">
                  <span className="account-security__row-title">Tài khoản Google</span>
                  <span className="account-security__status">
                    {connection.isPending
                      ? 'Đang tải…'
                      : connection.isError
                        ? 'Chưa tải được'
                        : connection.data.connected
                          ? 'Đã liên kết'
                          : 'Chưa liên kết'}
                  </span>
                </div>
                <p className="account-security__row-value">
                  {connection.data?.connected
                    ? 'Có thể đăng nhập bằng Google.'
                    : 'Liên kết để đăng nhập bằng Google.'}
                </p>
              </div>
            </div>

            <div className="account-security__row-controls">
              {connection.isError && (
                <Button emphasis="outline" size="compact" onClick={() => connection.refetch()}>
                  Thử lại
                </Button>
              )}
              {connection.data?.connected === false && (
                <Button
                  emphasis="outline"
                  size="compact"
                  disabled={pending}
                  aria-expanded={googlePanelOpen}
                  onClick={() => togglePanel('google')}
                >
                  {googlePanelOpen ? 'Đóng' : 'Liên kết Google'}
                </Button>
              )}
            </div>
          </div>

          {googlePanelOpen && (
            <fieldset disabled={pending} className="account-security__panel">
              {user.hasLocalPassword ? (
                <>
                  <PasswordField
                    label="Mật khẩu hiện tại"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                  />
                  <div className="account-security__row-actions">
                    <Button size="compact" onClick={() => action.mutate('link')}>
                      Xác nhận liên kết Google
                    </Button>
                  </div>
                </>
              ) : hasProofFor('CONNECT_GOOGLE') ? (
                <div className="account-security__row-actions">
                  <p role="status" className="account-security__proof-banner">
                    Đã xác thực Google đến {new Date(googleProof.expiresAt).toLocaleTimeString('vi-VN')}.
                  </p>
                  <Button size="compact" onClick={() => action.mutate('link')}>
                    Hoàn tất liên kết Google
                  </Button>
                </div>
              ) : (
                <div className="account-security__row-actions">
                  <Button
                    emphasis="outline"
                    size="compact"
                    onClick={() => action.mutate('reauth:CONNECT_GOOGLE')}
                  >
                    Xác thực Google để liên kết
                  </Button>
                </div>
              )}
            </fieldset>
          )}
        </div>

        {/* Row 3: Password */}
        <div className="account-security__item">
          <div className="account-security__row">
            <div className="account-security__row-main">
              <IconLock size={18} className="account-security__row-icon" aria-hidden="true" />
              <div className="account-security__row-text">
                <div className="account-security__row-heading">
                  <span className="account-security__row-title">
                    {user.hasLocalPassword ? 'Mật khẩu' : 'Mật khẩu đăng nhập'}
                  </span>
                  <span className="account-security__status">
                    {user.hasLocalPassword ? 'Đã thiết lập' : 'Chưa thiết lập'}
                  </span>
                </div>
                <p className="account-security__row-value">
                  {user.hasLocalPassword
                    ? 'Thay đổi mật khẩu đăng nhập.'
                    : 'Tạo mật khẩu để đăng nhập bằng email.'}
                </p>
              </div>
            </div>

            <div className="account-security__row-controls">
              <Button
                emphasis="outline"
                size="compact"
                disabled={pending}
                aria-expanded={passwordPanelOpen}
                onClick={() => togglePanel('password')}
              >
                {passwordPanelOpen
                  ? 'Đóng'
                  : user.hasLocalPassword
                    ? 'Đổi mật khẩu'
                    : 'Tạo mật khẩu'}
              </Button>
            </div>
          </div>

          {passwordPanelOpen && (
            !user.hasLocalPassword && !hasProofFor('INITIAL_PASSWORD') ? (
              <fieldset disabled={pending} className="account-security__panel">
                <p className="account-security__row-value">
                  Xác thực lại đúng tài khoản Google đang liên kết trước khi tạo mật khẩu đăng nhập.
                </p>
                <div className="account-security__row-actions">
                  <Button
                    type="button"
                    emphasis="outline"
                    size="compact"
                    onClick={() => togglePanel('password')}
                  >
                    Hủy
                  </Button>
                  <Button
                    type="button"
                    size="compact"
                    onClick={() => action.mutate('reauth:INITIAL_PASSWORD')}
                  >
                    Xác thực Google để tạo mật khẩu
                  </Button>
                </div>
              </fieldset>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!pending) action.mutate('password');
                }}
              >
                <fieldset disabled={pending} className="account-security__panel">
                  {user.hasLocalPassword ? (
                    <PasswordField
                      label="Mật khẩu hiện tại"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete="current-password"
                    />
                  ) : (
                    <p role="status" className="account-security__proof-banner">
                      Đã xác thực Google đến {new Date(googleProof.expiresAt).toLocaleTimeString('vi-VN')}.
                    </p>
                  )}
                  <div className="account-security__password-grid">
                    <PasswordField
                      label="Mật khẩu mới"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      autoComplete="new-password"
                    />
                    <PasswordField
                      label="Xác nhận mật khẩu mới"
                      value={confirmation}
                      onChange={(event) => setConfirmation(event.target.value)}
                      autoComplete="new-password"
                    />
                  </div>
                  <div className="account-security__row-actions">
                    <Button
                      type="button"
                      emphasis="outline"
                      size="compact"
                      onClick={() => togglePanel('password')}
                    >
                      Hủy
                    </Button>
                    <Button type="submit" size="compact" loading={action.isPending}>
                      Lưu mật khẩu
                    </Button>
                  </div>
                </fieldset>
              </form>
            )
          )}
        </div>

        {/* Row 4: Deactivate Account */}
        <div className="account-security__item">
          <div className="account-security__row">
            <div className="account-security__row-main">
              <IconAlertTriangle size={18} className="account-security__row-icon" aria-hidden="true" />
              <div className="account-security__row-text">
                <span className="account-security__row-title">Vô hiệu hóa tài khoản</span>
                <p className="account-security__row-value">
                  {!user.hasLocalPassword
                    ? 'Tài khoản đăng nhập bằng Google cần tạo mật khẩu ở mục phía trên trước khi vô hiệu hóa tài khoản.'
                    : 'Tạm ngừng hoạt động tài khoản và đăng xuất khỏi mọi thiết bị.'}
                </p>
              </div>
            </div>

            <div className="account-security__row-controls">
              <Button
                type="button"
                emphasis="outline"
                size="compact"
                disabled={pending || !user.hasLocalPassword}
                onClick={openDeactivateDialog}
              >
                Vô hiệu hóa tài khoản
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Dialog
        open={deactivateOpen}
        title="Xác nhận vô hiệu hóa tài khoản"
        onClose={closeDeactivateDialog}
        dismissible={!deactivateMutation.isPending}
      >
        <form className="account-security__dialog-form" onSubmit={submitDeactivate} noValidate>
          <p>
            Nhập mật khẩu hiện tại để xác nhận vô hiệu hóa tài khoản <strong>{user.email || user.username}</strong>.
            Tất cả phiên đăng nhập hiện có sẽ bị đăng xuất ngay lập tức.
          </p>
          <PasswordField
            name="deactivateCurrentPassword"
            label="Mật khẩu hiện tại"
            placeholder="Nhập mật khẩu hiện tại"
            autoComplete="current-password"
            required
            value={deactivatePassword}
            disabled={deactivateMutation.isPending}
            onChange={(event) => {
              setDeactivatePassword(event.target.value);
              setDeactivateError(null);
            }}
          />
          {deactivateError && (
            <p role="alert" className="account-security__dialog-error">
              {deactivateError}
            </p>
          )}
          <div className="account-security__dialog-actions">
            <Button
              type="button"
              emphasis="outline"
              disabled={deactivateMutation.isPending}
              onClick={closeDeactivateDialog}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              intent="danger"
              loading={deactivateMutation.isPending}
            >
              {deactivateMutation.isPending ? 'Đang xử lý…' : 'Xác nhận vô hiệu hóa'}
            </Button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}
