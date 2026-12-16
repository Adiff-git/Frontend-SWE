import { useState } from 'react';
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

export default function AccountSecurity() {
  const { user, generation, refreshProfile, clearSession } = useAuth();
  const navigate = useNavigate();
  const [googleProof, setGoogleProof] = useState(takeGoogleProof);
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
    queryFn: ({ signal }) => getGoogleConnection({ signal }), retry: false,
  });

  async function proofFor(operation) {
    if (user.hasLocalPassword) {
      const invalidCurrent = validateCurrentPassword(password);
      if (invalidCurrent) throw new Error(invalidCurrent);
      return (await reauthenticate(operation, password)).recentAuthProof;
    }
    if (googleProof?.operation !== operation || googleProof.sessionMarker !== tokens.getSessionMarker() || !(Date.parse(googleProof.expiresAt) > Date.now())) {
      throw new Error('Vui lòng xác thực lại bằng Google cho thao tác này.');
    }
    return googleProof.recentAuthProof;
  }

  const action = useMutation({
    retry: false, gcTime: 0,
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
        setPurpose(nextPurpose);
        setChallenge(result);
        setCode('');
        setNotice('Đã tạo yêu cầu xác nhận. Trạng thái gửi email được hiển thị bên dưới.');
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

  return (
    <section className="account-security" aria-labelledby="account-security-title">
      <h2 id="account-security-title">Email và bảo mật</h2>
      <p>Email hiện tại: <strong>{user.email || 'Chưa có email'}</strong> — {user.emailVerified ? 'Đã xác thực' : 'Chưa xác thực'}</p>
      {notice && <p role="status" className="account-security__notice">{notice}</p>}
      <Button emphasis="outline" onClick={() => refreshProfile().catch(() => setNotice('Chưa tải được hồ sơ.'))} disabled={pending}>Tải lại trạng thái tài khoản</Button>
      <fieldset disabled={pending} className="account-security__fields">
        <legend>Xác nhận / thay đổi email</legend>
        {!user.emailVerified && user.email && <Button emphasis="outline" onClick={() => action.mutate('verify')}>Xác thực email hiện tại</Button>}
        <FormField label="Email mới" type="email" value={destination} onChange={(event) => {
          setDestination(event.target.value);
          setChallenge(null);
          setCode('');
          setNotice(null);
        }} />
        <Button emphasis="outline" onClick={() => action.mutate('challenge')}>Gửi mã tới email mới</Button>
        {challenge && <>
          <p role="status">{deliveryLabels[challenge.deliveryStatus] || 'Chưa rõ trạng thái'} · Hết hạn: {new Date(challenge.expiresAt).toLocaleString('vi-VN')}</p>
          <Button emphasis="outline" onClick={() => action.mutate('status')}>Kiểm tra trạng thái gửi</Button>
          <FormField label="Mã xác nhận email" inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} onChange={(event) => setCode(event.target.value)} />
          {purpose === 'EMAIL_CHANGE' && !user.hasLocalPassword && <Button emphasis="outline" onClick={() => action.mutate('reauth:EMAIL_CHANGE')}>Xác thực lại bằng Google để đổi email</Button>}
          <Button onClick={() => action.mutate('confirm')}>Xác nhận email</Button>
        </>}
      </fieldset>
      <fieldset disabled={pending} className="account-security__fields">
        <legend>Xác thực tài khoản</legend>
        {user.hasLocalPassword ? <PasswordField label="Mật khẩu hiện tại" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" hint="Nhập để xác nhận thao tác đổi email, mật khẩu hoặc liên kết Google." />
          : <p>Tài khoản dùng Google. Xác thực lại bằng tài khoản Google đã liên kết trước thao tác nhạy cảm.</p>}
        <p>{connection.isPending ? 'Đang tải kết nối Google…' : connection.isError ? 'Chưa tải được trạng thái Google.' : connection.data.connected ? 'Đã liên kết Google' : 'Chưa liên kết Google'}</p>
        {connection.isError && <Button emphasis="outline" onClick={() => connection.refetch()}>Tải lại kết nối</Button>}
        {connection.data?.connected === false && <>
          {!user.hasLocalPassword && <Button emphasis="outline" onClick={() => action.mutate('reauth:CONNECT_GOOGLE')}>Xác thực Google để liên kết</Button>}
          <Button emphasis="outline" onClick={() => action.mutate('link')}>Liên kết Google</Button>
        </>}
        {googleProof && <p role="status">Đã xác thực cho thao tác {googleProof.operation}. Hoàn tất trước {new Date(googleProof.expiresAt).toLocaleTimeString('vi-VN')}.</p>}
      </fieldset>
      <form onSubmit={(event) => { event.preventDefault(); if (!pending) action.mutate('password'); }}>
        <fieldset disabled={pending} className="account-security__fields">
          <legend>{user.hasLocalPassword ? 'Đổi mật khẩu' : 'Tạo mật khẩu đăng nhập'}</legend>
          <PasswordField label="Mật khẩu mới" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" />
          <PasswordField label="Xác nhận mật khẩu mới" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" />
          {!user.hasLocalPassword && <Button emphasis="outline" onClick={() => action.mutate('reauth:INITIAL_PASSWORD')}>Xác thực Google để tạo mật khẩu</Button>}
          <p>Đổi hoặc tạo mật khẩu thành công sẽ đăng xuất tất cả phiên. Bạn cần đăng nhập lại.</p>
          <Button type="submit" loading={action.isPending}>Lưu mật khẩu</Button>
        </fieldset>
      </form>

      <fieldset disabled={pending} className="account-security__fields account-security__fields--danger">
        <legend>Vô hiệu hóa tài khoản</legend>
        <p>
          Khi vô hiệu hóa, tài khoản sẽ tạm ngừng hoạt động và đăng xuất khỏi mọi thiết bị. Bạn có thể đăng nhập lại
          bằng mật khẩu để khôi phục trước khi hết thời hạn lưu giữ. Sau thời hạn này, dữ liệu hồ sơ sẽ bị xóa vĩnh viễn.
        </p>
        {!user.hasLocalPassword && (
          <p className="account-security__notice">
            Tài khoản đăng nhập bằng Google cần tạo mật khẩu ở mục phía trên trước khi vô hiệu hóa tài khoản.
          </p>
        )}
        <div>
          <Button
            type="button"
            emphasis="outline"
            intent="danger"
            disabled={pending || !user.hasLocalPassword}
            onClick={openDeactivateDialog}
          >
            Vô hiệu hóa tài khoản
          </Button>
        </div>
      </fieldset>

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
