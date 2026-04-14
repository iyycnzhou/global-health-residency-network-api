-- Health Residency Database Schema
-- MySQL 8.0+ / MariaDB 10.5+

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ============================================
-- Users - Multi-provider auth support
-- ============================================
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(255) UNIQUE,
  phone VARCHAR(50),
  passwordHash VARCHAR(255),
  name VARCHAR(100),
  avatar VARCHAR(500),
  role ENUM('CLIENT', 'STAFF', 'ADMIN') DEFAULT 'CLIENT',
  language ENUM('ZH', 'EN') DEFAULT 'ZH',
  providers JSON DEFAULT ('[]'),
  providerIds JSON DEFAULT ('{}'),
  emailVerified BOOLEAN DEFAULT FALSE,
  emailVerifiedAt DATETIME,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  lastLoginAt DATETIME,
  lastLoginProvider VARCHAR(50),
  countryCode VARCHAR(10),
  isActive BOOLEAN DEFAULT TRUE
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_role ON users(role);

-- ============================================
-- Reset Tokens - Password reset flow
-- ============================================
CREATE TABLE IF NOT EXISTS resetTokens (
  id VARCHAR(36) PRIMARY KEY,
  userId VARCHAR(36) NOT NULL,
  token VARCHAR(255) NOT NULL,
  expiresAt DATETIME NOT NULL,
  usedAt DATETIME,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_resetTokens_token ON resetTokens(token);
CREATE INDEX idx_resetTokens_user ON resetTokens(userId);

-- ============================================
-- Consultations
-- ============================================
CREATE TABLE IF NOT EXISTS consultations (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  country VARCHAR(100),
  region VARCHAR(100),
  identityType ENUM('PASSPORT', 'ID_CARD', 'OTHER'),
  preferredContact ENUM('EMAIL', 'PHONE', 'WECHAT') DEFAULT 'EMAIL',
  serviceType ENUM('HEALTH_CHECKUP', 'TCM_WELLNESS', 'MEDICAL_TREATMENT', 'POST_OP_CARE'),
  budget ENUM('BUDGET_1', 'BUDGET_2', 'BUDGET_3', 'BUDGET_4', 'BUDGET_5'),
  duration ENUM('DURATION_1', 'DURATION_2', 'DURATION_3', 'DURATION_4'),
  configuratorData JSON,
  consentGiven BOOLEAN DEFAULT FALSE,
  consentTimestamp DATETIME,
  message TEXT,
  status ENUM('PENDING', 'REPLIED', 'CLOSED') DEFAULT 'PENDING',
  notes TEXT,
  notesArr JSON DEFAULT ('[]'),
  assignedTo VARCHAR(100),
  userId VARCHAR(36),
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  repliedAt DATETIME,
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_consultations_status ON consultations(status);
CREATE INDEX idx_consultations_email ON consultations(email);
CREATE INDEX idx_consultations_user ON consultations(userId);

-- ============================================
-- Memberships
-- ============================================
CREATE TABLE IF NOT EXISTS memberships (
  id VARCHAR(36) PRIMARY KEY,
  userId VARCHAR(36) NOT NULL,
  tier ENUM('TRIAL', 'BASIC', 'PREMIUM', 'VIP') NOT NULL,
  status ENUM('APPLIED', 'ACTIVE', 'EXPIRED', 'CANCELLED') DEFAULT 'APPLIED',
  notes TEXT,
  startDate DATE,
  endDate DATE,
  adminNotes TEXT,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  approvedAt DATETIME,
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_memberships_user ON memberships(userId);
CREATE INDEX idx_memberships_status ON memberships(status);
CREATE INDEX idx_memberships_tier ON memberships(tier);

-- ============================================
-- Membership Plans
-- ============================================
CREATE TABLE IF NOT EXISTS membership_plans (
  id VARCHAR(36) PRIMARY KEY,
  code ENUM('TRIAL', 'BASIC', 'PREMIUM', 'VIP') NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  nameEn VARCHAR(100),
  price DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'USD',
  period ENUM('TRIAL', 'MONTH', 'QUARTER', 'YEAR') DEFAULT 'YEAR',
  description TEXT,
  services JSON,
  benefits JSON DEFAULT ('[]'),
  excluded JSON DEFAULT ('[]'),
  sortOrder INT DEFAULT 0,
  isActive BOOLEAN DEFAULT TRUE,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE INDEX idx_membership_plans_code ON membership_plans(code);
CREATE INDEX idx_membership_plans_active ON membership_plans(isActive);

-- ============================================
-- Partners
-- ============================================
CREATE TABLE IF NOT EXISTS partners (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  type ENUM('HOSPITAL', 'WELLNESS_CENTER', 'TCM_CLINIC', 'HOTEL', 'AIRPORT') NOT NULL,
  country VARCHAR(100),
  region VARCHAR(100),
  city VARCHAR(100),
  address TEXT,
  description TEXT,
  facilities JSON DEFAULT ('[]'),
  images JSON DEFAULT ('[]'),
  rating DECIMAL(3, 2) DEFAULT 0,
  isActive BOOLEAN DEFAULT TRUE,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE INDEX idx_partners_type ON partners(type);
CREATE INDEX idx_partners_country ON partners(country);
CREATE INDEX idx_partners_active ON partners(isActive);

-- ============================================
-- Services
-- ============================================
CREATE TABLE IF NOT EXISTS services (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  nameEn VARCHAR(100),
  category ENUM('HEALTH_CHECKUP', 'TCM_WELLNESS', 'MEDICAL_TREATMENT', 'POST_OP_CARE', 'CONSULTATION', 'OTHER') NOT NULL,
  description TEXT,
  descriptionEn TEXT,
  price DECIMAL(10, 2),
  currency VARCHAR(10) DEFAULT 'USD',
  duration INT,
  partnerId VARCHAR(36),
  isActive BOOLEAN DEFAULT TRUE,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (partnerId) REFERENCES partners(id) ON DELETE SET NULL
);

CREATE INDEX idx_services_category ON services(category);
CREATE INDEX idx_services_partner ON services(partnerId);
CREATE INDEX idx_services_active ON services(isActive);

-- ============================================
-- Packages
-- ============================================
CREATE TABLE IF NOT EXISTS packages (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  nameEn VARCHAR(100),
  description TEXT,
  descriptionEn TEXT,
  price DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'USD',
  duration INT,
  services JSON DEFAULT ('[]'),
  images JSON DEFAULT ('[]'),
  isActive BOOLEAN DEFAULT TRUE,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE INDEX idx_packages_active ON packages(isActive);

-- ============================================
-- Orders
-- ============================================
CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(36) PRIMARY KEY,
  userId VARCHAR(36) NOT NULL,
  type ENUM('MEMBERSHIP', 'SERVICE', 'PACKAGE') NOT NULL,
  itemId VARCHAR(36) NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'USD',
  status ENUM('PENDING', 'PAID', 'CANCELLED', 'REFUNDED') DEFAULT 'PENDING',
  paymentMethod VARCHAR(50),
  paymentId VARCHAR(255),
  notes TEXT,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_orders_user ON orders(userId);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_type ON orders(type);

-- ============================================
-- Content Messages (System messages, announcements)
-- ============================================
CREATE TABLE IF NOT EXISTS content_messages (
  id VARCHAR(36) PRIMARY KEY,
  type ENUM('ANNOUNCEMENT', 'FAQ', 'POLICY', 'GUIDE', 'OTHER') NOT NULL,
  title VARCHAR(255) NOT NULL,
  titleEn VARCHAR(255),
  content TEXT NOT NULL,
  contentEn TEXT,
  locale ENUM('zh-CN', 'en-US') DEFAULT 'zh-CN',
  category VARCHAR(100),
  sortOrder INT DEFAULT 0,
  isActive BOOLEAN DEFAULT TRUE,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE INDEX idx_content_messages_type ON content_messages(type);
CREATE INDEX idx_content_messages_locale ON content_messages(locale);
CREATE INDEX idx_content_messages_active ON content_messages(isActive);

SET FOREIGN_KEY_CHECKS = 1;