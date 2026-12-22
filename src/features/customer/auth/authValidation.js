import { countCodePoints } from '../utils/stringUtils.js';

const passwordBytes = (value) => new TextEncoder().encode(value).length;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAuth(values, signup) {
  const errors = {};
  const email = (values.email || '').trim();

  if (!email) {
    errors.email = signup ? 'Vui lòng nhập email.' : 'Vui lòng nhập email hoặc tên đăng nhập.';
  } else if (signup && !EMAIL_REGEX.test(email)) {
    errors.email = 'Email không hợp lệ. Ví dụ: bạn@example.com';
  } else if (countCodePoints(email) > 254) {
    errors.email = 'Email quá dài.';
  }

  if (!values.password) {
    errors.password = 'Vui lòng nhập mật khẩu.';
  } else if (signup && !values.password.trim()) {
    errors.password = 'Mật khẩu không được chỉ gồm khoảng trắng.';
  } else if (signup && countCodePoints(values.password) < 8) {
    errors.password = 'Mật khẩu cần ít nhất 8 ký tự.';
  } else if (passwordBytes(values.password) > 72) {
    errors.password = 'Mật khẩu quá dài (tối đa 72 byte UTF-8).';
  }

  if (signup && values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Mật khẩu xác nhận chưa khớp.';
  }

  if (signup && countCodePoints((values.displayName || '').trim()) > 100) {
    errors.displayName = 'Tên hiển thị không được quá 100 ký tự.';
  }

  return errors;
}

export function authErrorMessage(error, signup) {
  if (error.code === 'REGISTRATION_UNAVAILABLE') return 'Chức năng đăng ký hiện đang tạm ngưng trên máy chủ. Vui lòng thử lại sau.';
  if (error.code === 'ACCOUNT_CONNECTION_REQUIRED') return 'Hãy đăng nhập tài khoản hiện có rồi liên kết Google trong hồ sơ.';
  if (error.code === 'EMAIL_VERIFICATION_REQUIRED') return 'Vui lòng xác thực email để hoàn tất thao tác.';
  if (error.code === 'SESSION_RECOVERY_REQUIRED' || error.code === 'SESSION_CHANGED') return 'Phiên đăng nhập cần được xác nhận lại. Vui lòng đăng nhập.';
  if (error.status === 401) return 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.';
  if (error.status === 409 && signup) return 'Email đã được sử dụng hoặc yêu cầu đang xung đột. Vui lòng kiểm tra lại.';
  if (error.status === 429) return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.';
  if (error.status === 0) {
    return signup
      ? 'Chưa xác nhận được kết quả đăng ký. Nếu đã gửi yêu cầu, hãy thử đăng nhập trước khi đăng ký lại.'
      : 'Không thể kết nối. Vui lòng kiểm tra mạng và thử lại.';
  }
  if (error.status === 400) return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường bên dưới.';
  return 'Hiện chưa thể xử lý yêu cầu. Vui lòng thử lại sau.';
}

export function validatePasswordResetRequest(emailValue) {
  const email = (emailValue || '').trim();
  if (!email) return 'Vui lòng nhập email.';
  if (!EMAIL_REGEX.test(email)) return 'Email không hợp lệ. Ví dụ: bạn@example.com';
  if (countCodePoints(email) > 254) return 'Email quá dài.';
  return null;
}

export function validatePasswordReset({ newPassword = '', confirmPassword = '' } = {}) {
  const errors = {};
  if (!newPassword) {
    errors.newPassword = 'Vui lòng nhập mật khẩu mới.';
  } else if (!newPassword.trim()) {
    errors.newPassword = 'Mật khẩu mới không được chỉ gồm khoảng trắng.';
  } else if (countCodePoints(newPassword) < 8) {
    errors.newPassword = 'Mật khẩu cần ít nhất 8 ký tự.';
  } else if (passwordBytes(newPassword) > 72) {
    errors.newPassword = 'Mật khẩu quá dài (tối đa 72 byte UTF-8).';
  }
  if (confirmPassword !== newPassword) {
    errors.confirmPassword = 'Mật khẩu xác nhận chưa khớp.';
  }
  return errors;
}

export function validateCurrentPassword(currentPassword = '') {
  if (!currentPassword) return 'Vui lòng nhập mật khẩu hiện tại.';
  if (passwordBytes(currentPassword) > 72) return 'Mật khẩu quá dài (tối đa 72 byte UTF-8).';
  return null;
}

export function passwordResetErrorMessage(error, initialPassword = false) {
  if (error?.code === 'RESET_TOKEN_INVALID' || error?.status === 422) {
    return 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu liên kết mới.';
  }
  if (error?.code === 'RATE_LIMITED' || error?.status === 429) {
    return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ít phút.';
  }
  if (error?.status === 0) {
    return 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.';
  }
  if (error?.status === 400) {
    return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại và thử lại.';
  }
  if (initialPassword) return 'Hiện chưa thể tạo mật khẩu. Vui lòng thử lại sau.';
  return 'Hiện chưa thể xử lý yêu cầu đặt lại mật khẩu. Vui lòng thử lại sau.';
}

export function accountSecurityErrorMessage(error) {
  if (!error) return 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.';
  if (error.code === 'ADMIN_CANNOT_DEACTIVATE') {
    return 'Tài khoản quản trị viên không thể tự vô hiệu hóa tại đây.';
  }
  if (error.code === 'PASSWORD_REQUIRED') {
    return 'Bạn cần tạo mật khẩu đăng nhập trước khi vô hiệu hóa tài khoản.';
  }
  if (error.code === 'EMAIL_VERIFICATION_REQUIRED' || error.code === 'VERIFIED_EMAIL_REQUIRED') {
    return 'Vui lòng xác thực email trước khi thực hiện thao tác này.';
  }
  if (error.code === 'EMAIL_UNAVAILABLE') {
    return 'Địa chỉ email này không khả dụng hoặc đã được sử dụng.';
  }
  if (error.code === 'EMAIL_ALREADY_VERIFIED') {
    return 'Địa chỉ email hiện tại đã được xác thực.';
  }
  if (error.code === 'VERIFICATION_FAILED') {
    return 'Mã xác nhận không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại.';
  }
  if (error.code === 'PASSWORD_ALREADY_SET') {
    return 'Tài khoản đã có mật khẩu đăng nhập. Hãy tải lại trang để đổi mật khẩu.';
  }
  if (error.code === 'GOOGLE_CONNECTION_CONFLICT') {
    return 'Tài khoản Google này đã được liên kết với một tài khoản khác.';
  }
  if (error.code === 'RATE_LIMITED' || error.status === 429) {
    return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.';
  }
  if (error.status === 0 || error.status >= 500) {
    return 'Chưa xác định được kết quả yêu cầu. Hãy tải lại trạng thái tài khoản trước khi thử lại thao tác.';
  }
  const raw = String(error.message || '');
  if (/current password is incorrect/i.test(raw)) {
    return 'Mật khẩu hiện tại không đúng. Vui lòng kiểm tra lại.';
  }
  if (/new password must be different/i.test(raw)) {
    return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  }
  if (/at least 8 characters/i.test(raw)) {
    return 'Mật khẩu mới cần ít nhất 8 ký tự và tối đa 72 byte UTF-8.';
  }
  if (error.status === 401) {
    return 'Xác thực thất bại hoặc mật khẩu hiện tại không đúng. Vui lòng thử lại.';
  }
  return raw || 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.';
}

export function googleAuthErrorMessage(error) {
  if (['ACCOUNT_CONNECTION_REQUIRED', 'SESSION_RECOVERY_REQUIRED', 'SESSION_CHANGED'].includes(error.code)) {
    return authErrorMessage(error, false);
  }
  if (error.status === 0) {
    return 'Chưa thể đăng nhập bằng Google. Không thể kết nối dịch vụ xác thực; vui lòng thử lại hoặc đăng nhập bằng email và mật khẩu.';
  }
  return 'Chưa thể đăng nhập bằng Google. Bạn có thể đăng nhập bằng email hoặc tên đăng nhập và mật khẩu, hoặc thử lại sau.';
}
