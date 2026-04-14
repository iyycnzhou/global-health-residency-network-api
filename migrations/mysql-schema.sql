-- MySQL Schema for Health Residency API
-- Created: 2026-04-05
-- Database: health_residency

-- ============================================
-- Users Table - Multi-provider auth support
-- ============================================
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(255) DEFAULT NULL,
  phone VARCHAR(50) DEFAULT NULL,
  passwordHash VARCHAR(255) DEFAULT NULL,
  name VARCHAR(255) NOT NULL,
  avatar VARCHAR(500) DEFAULT NULL,
  role ENUM('CLIENT', 'STAFF', 'ADMIN') DEFAULT 'CLIENT',
  language ENUM('ZH', 'EN') DEFAULT 'ZH',
  providers JSON DEFAULT NULL,  -- ['EMAIL', 'GOOGLE', 'WECHAT', 'ALIPAY']
  providerIds JSON DEFAULT NULL, -- { google: 'xxx', wechat: 'openid' }
  emailVerified BOOLEAN DEFAULT FALSE,
  emailVerifiedAt DATETIME DEFAULT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  lastLoginAt DATETIME DEFAULT NULL,
  lastLoginProvider VARCHAR(50) DEFAULT NULL,
  INDEX idx_email (email),
  INDEX idx_phone (phone),
  INDEX idx_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- Reset Tokens Table - Password reset flow
-- ============================================
CREATE TABLE IF NOT EXISTS resetTokens (
  id VARCHAR(36) PRIMARY KEY,
  userId VARCHAR(36) NOT NULL,
  token VARCHAR(100) NOT NULL UNIQUE,
  expiresAt DATETIME NOT NULL,
  usedAt DATETIME DEFAULT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_token (token),
  INDEX idx_userId (userId),
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- Register Codes Table - Email verification
-- ============================================
CREATE TABLE IF NOT EXISTS registerCodes (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  code VARCHAR(10) NOT NULL,
  name VARCHAR(255) DEFAULT NULL,
  phone VARCHAR(50) DEFAULT NULL,
  passwordHash VARCHAR(255) DEFAULT NULL,
  language ENUM('ZH', 'EN') DEFAULT 'ZH',
  attempts INT DEFAULT 0,
  resendCount INT DEFAULT 0,
  expiresAt DATETIME NOT NULL,
  verifiedAt DATETIME DEFAULT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  sentAt DATETIME DEFAULT NULL,
  INDEX idx_email (email),
  UNIQUE KEY unique_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- Consultations Table
-- ============================================
CREATE TABLE IF NOT EXISTS consultations (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) DEFAULT NULL,
  country VARCHAR(50) DEFAULT NULL,
  region VARCHAR(100) DEFAULT NULL,
  identityType VARCHAR(50) DEFAULT NULL,
  preferredContact ENUM('EMAIL', 'PHONE', 'WECHAT') DEFAULT 'EMAIL',
  serviceType VARCHAR(50) DEFAULT NULL,
  budget VARCHAR(50) DEFAULT NULL,
  duration VARCHAR(50) DEFAULT NULL,
  configuratorData JSON DEFAULT NULL,
  consentGiven BOOLEAN DEFAULT FALSE,
  consentTimestamp DATETIME DEFAULT NULL,
  message TEXT DEFAULT NULL,
  status ENUM('PENDING', 'REPLIED', 'CLOSED') DEFAULT 'PENDING',
  notes TEXT DEFAULT NULL,
  notesArr JSON DEFAULT NULL,
  assignedTo VARCHAR(36) DEFAULT NULL,
  userId VARCHAR(36) DEFAULT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  repliedAt DATETIME DEFAULT NULL,
  INDEX idx_email (email),
  INDEX idx_status (status),
  INDEX idx_userId (userId),
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (assignedTo) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- Assessments Table - Needs assessment submissions
-- ============================================
CREATE TABLE IF NOT EXISTS assessments (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) DEFAULT NULL,
  type ENUM('PERSONAL', 'FAMILY', 'RECOVERY', 'SENIOR') DEFAULT 'PERSONAL',
  healthStatus TEXT DEFAULT NULL,
  stayDuration ENUM('SHORT', 'MID', 'LONG') DEFAULT 'SHORT',
  familyAccompanied ENUM('ALONE', 'WITH_FAMILY') DEFAULT 'ALONE',
  priorities JSON DEFAULT NULL,
  outputFormat ENUM('REPORT', 'CALL') DEFAULT 'REPORT',
  status ENUM('PENDING', 'REPLIED', 'CLOSED') DEFAULT 'PENDING',
  notes TEXT DEFAULT NULL,
  assignedTo VARCHAR(36) DEFAULT NULL,
  userId VARCHAR(36) DEFAULT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  repliedAt DATETIME DEFAULT NULL,
  INDEX idx_email (email),
  INDEX idx_status (status),
  INDEX idx_userId (userId),
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (assignedTo) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- Memberships Table - User membership records
-- ============================================
CREATE TABLE IF NOT EXISTS memberships (
  id VARCHAR(36) PRIMARY KEY,
  userId VARCHAR(36) NOT NULL,
  tier VARCHAR(50) NOT NULL,  -- TRIAL, BASIC, PREMIUM, VIP
  status ENUM('APPLIED', 'ACTIVE', 'EXPIRED', 'CANCELLED') DEFAULT 'APPLIED',
  notes TEXT DEFAULT NULL,
  startDate DATETIME DEFAULT NULL,
  endDate DATETIME DEFAULT NULL,
  adminNotes TEXT DEFAULT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  approvedAt DATETIME DEFAULT NULL,
  INDEX idx_userId (userId),
  INDEX idx_tier (tier),
  INDEX idx_status (status),
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- Membership Plans Table - Configurable membership tiers
-- ============================================
CREATE TABLE IF NOT EXISTS membershipPlans (
  id VARCHAR(36) PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE, -- TRIAL, BASIC, PREMIUM, VIP
  name VARCHAR(100) NOT NULL,
  nameEn VARCHAR(100) DEFAULT NULL,
  price DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'USD',
  period ENUM('TRIAL', 'MONTH', 'YEAR') DEFAULT 'YEAR',
  
  -- Core services configuration (JSON for flexibility)
  services JSON NOT NULL,
  
  -- Detailed benefits (array for frontend display)
  benefits JSON DEFAULT NULL,
  
  -- Excluded services (for comparison display)
  excluded JSON DEFAULT NULL,
  
  -- Sorting weight
  sortOrder INT DEFAULT 0,
  
  -- Status
  isActive BOOLEAN DEFAULT TRUE,
  
  -- Timestamps
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  INDEX idx_code (code),
  INDEX idx_sortOrder (sortOrder),
  INDEX idx_isActive (isActive)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- Partners Table (Reserved for future)
-- ============================================
CREATE TABLE IF NOT EXISTS partners (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  nameEn VARCHAR(255) DEFAULT NULL,
  type ENUM('HOSPITAL', 'HOTEL', 'WELLNESS', 'TRANSPORT', 'OTHER') NOT NULL,
  city VARCHAR(100) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  website VARCHAR(500) DEFAULT NULL,
  contact VARCHAR(255) DEFAULT NULL,
  isActive BOOLEAN DEFAULT TRUE,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_type (type),
  INDEX idx_city (city),
  INDEX idx_isActive (isActive)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- Orders Table - User orders management
-- ============================================
CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(36) PRIMARY KEY,
  userId VARCHAR(36) NOT NULL,
  orderNumber VARCHAR(50) NOT NULL UNIQUE,
  serviceType ENUM('CONSULTATION', 'MEMBERSHIP', 'ASSESSMENT', 'CUSTOM') DEFAULT 'CONSULTATION',
  serviceName VARCHAR(255) DEFAULT NULL,
  serviceId VARCHAR(36) DEFAULT NULL,
  status ENUM('pending', 'confirmed', 'in-progress', 'completed', 'cancelled') DEFAULT 'pending',
  amount DECIMAL(10, 2) DEFAULT 0,
  currency VARCHAR(10) DEFAULT 'CNY',
  metadata JSON DEFAULT NULL,
  notes TEXT DEFAULT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completedAt DATETIME DEFAULT NULL,
  cancelledAt DATETIME DEFAULT NULL,
  INDEX idx_userId (userId),
  INDEX idx_orderNumber (orderNumber),
  INDEX idx_status (status),
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;