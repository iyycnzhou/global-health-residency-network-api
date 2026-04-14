-- Migration: Membership Plans Multi-language Support
-- Date: 2026-04-05
-- Description: Add multi-language support for membership plans

-- ============================================
-- 1. Create supported_locales table
-- ============================================
CREATE TABLE IF NOT EXISTS supported_locales (
  code VARCHAR(10) PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  nativeName VARCHAR(50),
  region VARCHAR(50),
  isActive BOOLEAN DEFAULT TRUE,
  sortOrder INT DEFAULT 0,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert supported locales
INSERT INTO supported_locales (code, name, nativeName, region, sortOrder) VALUES
('zh-CN', 'Chinese', '中文', 'East Asia', 1),
('en', 'English', 'English', 'Global', 2),
('fr', 'French', 'Français', 'Europe/Africa', 3),
('ru', 'Russian', 'Русский', 'Russia/Central Asia', 4),
('ja', 'Japanese', '日本語', 'East Asia', 5),
('ko', 'Korean', '한국어', 'East Asia', 6),
('ar', 'Arabic', 'العربية', 'Middle East', 7),
('es', 'Spanish', 'Español', 'Latin America/Spain', 8),
('th', 'Thai', 'ไทย', 'Southeast Asia', 9),
('id', 'Indonesian', 'Bahasa Indonesia', 'Southeast Asia', 10),
('vi', 'Vietnamese', 'Tiếng Việt', 'Southeast Asia', 11)
ON DUPLICATE KEY UPDATE updatedAt = CURRENT_TIMESTAMP;

-- ============================================
-- 2. Create membership_plan_translations table
-- ============================================
CREATE TABLE IF NOT EXISTS membership_plan_translations (
  id VARCHAR(36) PRIMARY KEY,
  planId VARCHAR(36) NOT NULL,
  locale VARCHAR(10) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  benefits JSON,
  excluded JSON,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  FOREIGN KEY (planId) REFERENCES membershipPlans(id) ON DELETE CASCADE,
  UNIQUE KEY unique_plan_locale (planId, locale),
  INDEX idx_locale (locale),
  INDEX idx_plan_locale (planId, locale)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 3. Migrate existing data from membershipPlans to translations
-- ============================================
-- Insert Chinese translations (zh-CN) from existing name field
INSERT INTO membership_plan_translations (id, planId, locale, name, benefits, excluded)
SELECT 
  UUID(),
  id,
  'zh-CN',
  name,
  benefits,
  excluded
FROM membershipPlans
WHERE id NOT IN (SELECT planId FROM membership_plan_translations WHERE locale = 'zh-CN')
ON DUPLICATE KEY UPDATE updatedAt = CURRENT_TIMESTAMP;

-- Insert English translations (en) from existing nameEn field
INSERT INTO membership_plan_translations (id, planId, locale, name, benefits, excluded)
SELECT 
  UUID(),
  id,
  'en',
  COALESCE(nameEn, name),
  benefits,  -- Using same benefits for now (will need manual translation)
  excluded
FROM membershipPlans
WHERE id NOT IN (SELECT planId FROM membership_plan_translations WHERE locale = 'en')
ON DUPLICATE KEY UPDATE updatedAt = CURRENT_TIMESTAMP;

-- ============================================
-- 4. Update membershipPlans table structure
-- ============================================
-- Add description field for non-language specific description
ALTER TABLE membershipPlans 
ADD COLUMN description VARCHAR(500) AFTER period;

-- Note: We keep name and nameEn for backward compatibility
-- New code should use membership_plan_translations table

-- ============================================
-- 5. Create view for easy querying (optional)
-- ============================================
CREATE OR REPLACE VIEW membership_plans_with_translations AS
SELECT 
  mp.id,
  mp.code,
  mp.price,
  mp.currency,
  mp.period,
  mp.services,
  mp.sortOrder,
  mp.isActive,
  zh.name AS name_zh,
  zh.benefits AS benefits_zh,
  zh.excluded AS excluded_zh,
  en.name AS name_en,
  en.benefits AS benefits_en,
  en.excluded AS excluded_en
FROM membershipPlans mp
LEFT JOIN membership_plan_translations zh ON mp.id = zh.planId AND zh.locale = 'zh-CN'
LEFT JOIN membership_plan_translations en ON mp.id = en.planId AND en.locale = 'en'
WHERE mp.isActive = TRUE;

-- ============================================
-- 6. Verify migration
-- ============================================
SELECT 'Migration completed successfully!' AS status;
SELECT COUNT(*) AS total_plans FROM membershipPlans;
SELECT COUNT(*) AS zh_translations FROM membership_plan_translations WHERE locale = 'zh-CN';
SELECT COUNT(*) AS en_translations FROM membership_plan_translations WHERE locale = 'en';
