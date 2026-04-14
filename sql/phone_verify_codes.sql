-- 手机验证码表
CREATE TABLE IF NOT EXISTS phoneVerifyCodes (
  id VARCHAR(36) PRIMARY KEY,
  phone VARCHAR(20) NOT NULL UNIQUE,
  code VARCHAR(6) NOT NULL,
  attempts INT DEFAULT 0,
  resendCount INT DEFAULT 0,
  expiresAt DATETIME NOT NULL,
  verifiedAt DATETIME NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  sentAt DATETIME NOT NULL
);

-- 清理过期验证码的定时任务（可选）
-- DELETE FROM phoneVerifyCodes WHERE expiresAt < NOW();