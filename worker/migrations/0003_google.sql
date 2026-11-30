-- Đăng nhập Google: mã người dùng Google (sub). Tài khoản chỉ dùng Google có pass_hash rỗng.
ALTER TABLE users ADD COLUMN google_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google ON users(google_sub);
