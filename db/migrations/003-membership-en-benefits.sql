-- Update English benefits for membership plans
-- Date: 2026-04-05

-- Trial Package (体验套餐)
UPDATE membership_plan_translations 
SET benefits = JSON_ARRAY(
  'Single health checkup experience in China (7 days)',
  'Standard accommodation arrangement',
  '1 standard health checkup package',
  'Airport pickup service',
  'Chinese/English coordination service',
  'Checkup report interpretation'
),
excluded = JSON_ARRAY(
  'Medical insurance',
  'TCM therapy',
  'Green channel',
  'Escort service'
)
WHERE planId = (SELECT id FROM membershipPlans WHERE code = 'TRIAL') AND locale = 'en';

-- Basic Membership (基础会员)
UPDATE membership_plan_translations 
SET benefits = JSON_ARRAY(
  'Annual 15-day health and wellness stay',
  '1 trip to China (up to 15 days)',
  '1 bed in standard room',
  '1 standard checkup package',
  'Airport pickup service',
  'Medical coordination service',
  '$50,000 medical insurance',
  'Chinese/English coordination service',
  'Checkup report interpretation'
),
excluded = JSON_ARRAY(
  'TCM therapy',
  'Green channel',
  'Escort service',
  'Second opinion',
  'Family sharing'
)
WHERE planId = (SELECT id FROM membershipPlans WHERE code = 'BASIC') AND locale = 'en';

-- Premium Membership (中级会员)
UPDATE membership_plan_translations 
SET benefits = JSON_ARRAY(
  'Annual 30-day health and wellness stay',
  '2 trips to China (up to 15 days each)',
  '1 bed in standard room',
  '1 comprehensive checkup package',
  '1 TCM therapy session',
  'Airport pickup service',
  'Medical pathway coordination',
  '1 second opinion',
  'Green channel (5 days)',
  '3 days escort service',
  '$100,000 medical insurance',
  'Dedicated health advisor',
  'Chinese/English coordination service'
),
excluded = JSON_ARRAY(
  'Surgery coordination',
  'Multi-department consultation',
  'Post-operative rehabilitation',
  'Private butler',
  'Family sharing'
)
WHERE planId = (SELECT id FROM membershipPlans WHERE code = 'PREMIUM') AND locale = 'en';

-- VIP Membership (高级会员)
UPDATE membership_plan_translations 
SET benefits = JSON_ARRAY(
  'Annual 60-day health and wellness stay',
  '4 trips to China (up to 15 days each)',
  'Suite accommodation',
  '2 comprehensive checkup packages',
  '2 TCM therapy sessions',
  'Airport pickup service',
  'Unlimited medical pathway coordination',
  'Unlimited second opinions',
  'Unlimited green channel',
  'Full escort service',
  'Surgery arrangement coordination',
  'Multi-department consultation',
  'Post-operative rehabilitation tracking',
  '$500,000 medical insurance',
  'Dedicated health advisor',
  '24/7 dedicated customer service',
  'Private butler',
  'Top-tier medical resource access',
  '5-person family sharing (self + 4 family members)'
),
excluded = JSON_ARRAY()
WHERE planId = (SELECT id FROM membershipPlans WHERE code = 'VIP') AND locale = 'en';

-- Verify updates
SELECT 'English benefits updated successfully!' AS status;
SELECT p.code, t.locale, JSON_LENGTH(t.benefits) AS benefit_count 
FROM membershipPlans p 
JOIN membership_plan_translations t ON p.id = t.planId 
WHERE t.locale = 'en';
