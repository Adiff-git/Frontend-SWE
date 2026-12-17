import { useState } from 'react';
import useAuth from '../../../hooks/useAuth';
import useProfileForm from './useProfileForm';
import { getInitials } from './accountUtils';
import Button from '../../../components/Button';
import AvatarControls from './AvatarControls';
import AccountSecurity from './AccountSecurity';
import './ProfileScreen.css';

const GENDER_LABELS = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};

function formatDateDisplay(value) {
  if (!value) return 'Chưa cập nhật';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export default function ProfileScreen() {
  const { user } = useAuth();
  const [failedImageUrl, setFailedImageUrl] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const {
    draft,
    baseline,
    errors,
    isDirty,
    isPending,
    statusMessage,
    handleChange,
    handleBlur,
    handleSubmit,
    resetDraft,
  } = useProfileForm();

  const displayName = user?.displayName || user?.username || 'Người dùng';
  const initials = getInitials(displayName);
  const accountSubtext = user?.email || (user?.username ? `@${user.username}` : '');

  function openEdit() {
    resetDraft();
    setIsEditing(true);
  }

  function cancelEdit() {
    if (isPending) return;
    resetDraft();
    setIsEditing(false);
  }

  async function onFormSubmit(event) {
    const saved = await handleSubmit(event);
    if (saved) {
      setIsEditing(false);
    }
  }

  return (
    <div className="profile-screen">
      <div className="profile-screen__header">
        <h1 className="profile-screen__title">Hồ sơ của tôi</h1>
      </div>

      {/* Main Profile Card */}
      <div className="profile-screen__card">
        <div className="profile-screen__user-summary">
          <div className="profile-screen__avatar">
            <div className="profile-screen__avatar-wrap">
              {user?.profileImageUrl && user.profileImageUrl !== failedImageUrl ? (
                <img
                  src={user.profileImageUrl}
                  alt=""
                  className="profile-screen__avatar-img"
                  onError={() => setFailedImageUrl(user.profileImageUrl)}
                />
              ) : (
                <span className="profile-screen__avatar-text">{initials}</span>
              )}
            </div>
          </div>

          <div className="profile-screen__user-info">
            <h2 className="profile-screen__user-name">{displayName}</h2>
            {accountSubtext && <p className="profile-screen__user-welcome">{accountSubtext}</p>}
            <AvatarControls />
          </div>

          {!isEditing && (
            <div className="profile-screen__summary-action">
              <Button emphasis="outline" size="compact" onClick={openEdit}>
                Chỉnh sửa
              </Button>
            </div>
          )}
        </div>

        {statusMessage && (
          <div
            className={`profile-screen__alert profile-screen__alert--${statusMessage.type}`}
            role="status"
            aria-live="polite"
          >
            {statusMessage.text}
          </div>
        )}

        {!isEditing ? (
          <dl className="profile-screen__details">
            <div className="profile-screen__detail-item">
              <dt className="profile-screen__detail-label">Họ và tên</dt>
              <dd className="profile-screen__detail-value">
                {baseline.displayName || 'Chưa cập nhật'}
              </dd>
            </div>

            <div className="profile-screen__detail-item">
              <dt className="profile-screen__detail-label">Số điện thoại</dt>
              <dd className="profile-screen__detail-value">
                {baseline.phoneNumber || 'Chưa cập nhật'}
              </dd>
            </div>

            <div className="profile-screen__detail-item">
              <dt className="profile-screen__detail-label">Giới tính</dt>
              <dd className="profile-screen__detail-value">
                {GENDER_LABELS[baseline.gender] || 'Chưa cập nhật'}
              </dd>
            </div>

            <div className="profile-screen__detail-item">
              <dt className="profile-screen__detail-label">Ngày sinh</dt>
              <dd className="profile-screen__detail-value">
                {formatDateDisplay(baseline.dateOfBirth)}
              </dd>
            </div>
          </dl>
        ) : (
          <form className="profile-screen__form" onSubmit={onFormSubmit} noValidate>
            <div className="profile-screen__form-row">
              <div className="profile-screen__field">
                <label htmlFor="profile-displayName" className="profile-screen__label">
                  Họ và tên
                </label>
                <div
                  className={`profile-screen__input-wrap ${
                    errors.displayName ? 'profile-screen__input-wrap--error' : ''
                  }`}
                >
                  <input
                    id="profile-displayName"
                    type="text"
                    className="profile-screen__input"
                    value={draft.displayName}
                    onChange={(e) => handleChange('displayName', e.target.value)}
                    onBlur={() => handleBlur('displayName')}
                    placeholder="Nhập họ và tên"
                    disabled={isPending}
                    aria-invalid={Boolean(errors.displayName)}
                    aria-describedby={errors.displayName ? 'profile-displayName-error' : undefined}
                  />
                </div>
                {errors.displayName && (
                  <span id="profile-displayName-error" className="profile-screen__error-text">
                    {errors.displayName}
                  </span>
                )}
              </div>

              <div className="profile-screen__field">
                <label htmlFor="profile-phoneNumber" className="profile-screen__label">
                  Số điện thoại
                </label>
                <div
                  className={`profile-screen__input-wrap ${
                    errors.phoneNumber ? 'profile-screen__input-wrap--error' : ''
                  }`}
                >
                  <input
                    id="profile-phoneNumber"
                    type="tel"
                    className="profile-screen__input"
                    value={draft.phoneNumber}
                    onChange={(e) => handleChange('phoneNumber', e.target.value)}
                    onBlur={() => handleBlur('phoneNumber')}
                    placeholder="0988 123 456"
                    disabled={isPending}
                    aria-invalid={Boolean(errors.phoneNumber)}
                    aria-describedby={errors.phoneNumber ? 'profile-phoneNumber-error' : undefined}
                  />
                </div>
                {errors.phoneNumber && (
                  <span id="profile-phoneNumber-error" className="profile-screen__error-text">
                    {errors.phoneNumber}
                  </span>
                )}
              </div>
            </div>

            <div className="profile-screen__form-row">
              <div className="profile-screen__field">
                <span className="profile-screen__label">Giới tính</span>
                <div className="profile-screen__radio-group" role="radiogroup" aria-label="Giới tính">
                  {[
                    { value: 'MALE', label: 'Nam' },
                    { value: 'FEMALE', label: 'Nữ' },
                    { value: 'OTHER', label: 'Khác' },
                  ].map((option) => (
                    <label
                      key={option.value}
                      className={`profile-screen__radio-item ${
                        draft.gender === option.value ? 'profile-screen__radio-item--selected' : ''
                      }`}
                    >
                      <input
                        type="radio"
                        name="gender"
                        value={option.value}
                        checked={draft.gender === option.value}
                        onChange={() => handleChange('gender', option.value)}
                        disabled={isPending}
                        className="profile-screen__radio-input"
                      />
                      <span className="profile-screen__radio-control" />
                      <span className="profile-screen__radio-label">{option.label}</span>
                    </label>
                  ))}
                </div>
                {errors.gender && (
                  <span className="profile-screen__error-text">{errors.gender}</span>
                )}
              </div>

              <div className="profile-screen__field">
                <label htmlFor="profile-dateOfBirth" className="profile-screen__label">
                  Ngày sinh
                </label>
                <div
                  className={`profile-screen__input-wrap ${
                    errors.dateOfBirth ? 'profile-screen__input-wrap--error' : ''
                  }`}
                >
                  <input
                    id="profile-dateOfBirth"
                    type="date"
                    className="profile-screen__input"
                    value={draft.dateOfBirth}
                    onChange={(e) => handleChange('dateOfBirth', e.target.value)}
                    onBlur={() => handleBlur('dateOfBirth')}
                    disabled={isPending}
                    aria-invalid={Boolean(errors.dateOfBirth)}
                    aria-describedby={errors.dateOfBirth ? 'profile-dateOfBirth-error' : undefined}
                  />
                </div>
                {errors.dateOfBirth && (
                  <span id="profile-dateOfBirth-error" className="profile-screen__error-text">
                    {errors.dateOfBirth}
                  </span>
                )}
              </div>
            </div>

            <div className="profile-screen__actions">
              <Button
                type="button"
                emphasis="outline"
                size="compact"
                disabled={isPending}
                onClick={cancelEdit}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                size="compact"
                className="profile-screen__submit-btn"
                disabled={!isDirty || isPending}
                loading={isPending}
              >
                {isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Email verification, Google connection, password & account deactivation */}
      {user && <AccountSecurity />}
    </div>
  );
}
