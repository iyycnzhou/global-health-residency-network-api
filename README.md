# Global Health Residency Network API

## 快速启动

```bash
# 安装依赖
npm install

# 初始化数据库
node prisma/seed.js

# 启动开发服务器
npm run dev
```

服务启动在 http://localhost:3000

---

## API 概览

### 认证接口 `/api/auth`
完整的多 Provider 登录支持，详见 [AUTH_API.md](docs/AUTH_API.md)

| 接口 | 方法 | 说明 |
|------|------|------|
| `/register` | POST | 注册 (支持 EMAIL/GOOGLE/WECHAT/ALIPAY) |
| `/login` | POST | 登录 (支持多种 Provider) |
| `/forgot-password` | POST | 忘记密码 - 发送重置邮件 |
| `/reset-password` | POST | 重置密码 |
| `/verify-reset-token` | POST | 验证重置 Token |
| `/profile` | GET | 获取当前用户信息 |
| `/profile` | PUT | 更新用户资料 |
| `/change-password` | POST | 修改密码 |
| `/link-provider` | POST | 关联第三方账号 |

### 业务接口 `/api`
| 接口 | 方法 | 说明 |
|------|------|------|
| `/consultations` | POST | 提交咨询服务申请 |
| `/consultations` | GET | 获取咨询列表 (管理员) |
| `/memberships` | POST | 申请会员 |
| `/memberships` | GET | 获取会员列表 (管理员) |
| `/users` | GET | 获取用户列表 (管理员) |

---

## 多 Provider 登录设计

### 支持的 Provider

```
EMAIL     - 邮箱密码登录
GOOGLE    - Google OAuth
WECHAT    - 微信扫码/授权登录  
ALIPAY    - 支付宝授权登录
```

### 登录流程

```
┌─────────────────┐
│  Header Modal   │
│  ┌───────────┐  │
│  │ Provider  │  │  ← 选择登录方式
│  │ Buttons   │  │
│  └───────────┘  │
│                 │
│  ┌───────────┐  │
│  │  Form     │  │  ← 输入凭证
│  │  Fields   │  │
│  └───────────┘  │
│                 │
│  [Submit]       │  → 调用 /api/auth/login 或 /register
└─────────────────┘
        ↓
   JWT Token + User Profile
        ↓
   存储到 localStorage / Vuex
        ↓
   关闭 Modal，显示用户状态
```

### 统一响应结构

所有 auth 接口返回统一结构：

```json
{
  "success": true/false,
  "message": "提示文案",
  "error": "错误简述",
  "code": "错误代码",
  "field": "出错字段",
  "user": { ... },
  "token": "JWT"
}
```

前端可直接根据 `success` 判断结果，用 `code` 做多语言映射，用 `field` 高亮输入框。

---

## Header Auth Modal 对接指南

### 1. 模式切换

```javascript
// Modal 有三个模式
mode: 'login' | 'register' | 'reset'

// 切换逻辑
- 登录失败 + ACCOUNT_NOT_FOUND → 建议切换到 register
- 登录页点击"忘记密码" → 切换到 reset
- 注册页已有账号 → 切换到 login
```

### 2. Provider 切换

```javascript
provider: 'EMAIL' | 'GOOGLE' | 'WECHAT' | 'ALIPAY'

// EMAIL 模式：显示邮箱/密码表单
// 第三方模式：调用对应 OAuth SDK，获取 providerId 后调用 API
```

### 3. 请求示例

```javascript
// Email 登录
const res = await fetch('/api/auth/login', {
  method: 'POST',
  body: JSON.stringify({
    provider: 'EMAIL',
    email: 'user@example.com',
    password: 'password123'
  })
})

// Google 登录 (前端先完成 OAuth)
const googleUser = await googleAuth.signIn()
const res = await fetch('/api/auth/login', {
  method: 'POST',
  body: JSON.stringify({
    provider: 'GOOGLE',
    providerId: googleUser.id,
    providerData: { avatar: googleUser.picture }
  })
})

// 注册
const res = await fetch('/api/auth/register', {
  method: 'POST',
  body: JSON.stringify({
    provider: 'EMAIL',
    name: '用户名',
    email: 'user@example.com',
    password: 'password123',
    language: 'ZH'
  })
})

// 忘记密码
const res = await fetch('/api/auth/forgot-password', {
  method: 'POST',
  body: JSON.stringify({ email: 'user@example.com' })
})

// 重置密码
const res = await fetch('/api/auth/reset-password', {
  method: 'POST',
  body: JSON.stringify({
    token: 'reset-token-from-email',
    password: 'newpassword',
    confirmPassword: 'newpassword'
  })
})
```

---

## 数据库说明

当前使用 **JSON 文件数据库**（开发原型），数据存储在 `prisma/data.json`。

### 数据结构

```javascript
{
  users: [{
    id, email, phone, passwordHash, name, avatar, role, language,
    providers: ['EMAIL', 'GOOGLE', ...],
    providerIds: { google: 'xxx', wechat: 'openid' },
    emailVerified, emailVerifiedAt,
    createdAt, updatedAt, lastLoginAt, lastLoginProvider
  }],
  
  resetTokens: [{
    id, userId, token, expiresAt, usedAt, createdAt
  }],
  
  consultations: [{ ... }],
  memberships: [{ ... }]
}
```

### 生产迁移路径

详见 `prisma/schema.prisma` - 设计了完整的 PostgreSQL schema，可直接使用 Prisma 迁移。

---

## 测试账号

```bash
node prisma/seed.js

# 输出测试账号:
test@example.com    - Client (密码: test123456)
admin@example.com   - Admin (密码: test123456)
staff@example.com   - Staff (密码: test123456)
```

---

## 环境变量

```bash
# .env
JWT_SECRET=your-secret-key
PORT=3000
DATABASE_TYPE=json
NODE_ENV=development
```

---

## 错误代码映射表

前端可根据 `code` 字段显示对应多语言文案：

| Code | 中文 | 英文 |
|------|------|------|
| ACCOUNT_EXISTS | 该账号已存在，请直接登录 | Account already exists, please login |
| ACCOUNT_NOT_FOUND | 账号不存在，请先注册 | Account not found, please register |
| INVALID_EMAIL | 邮箱格式不正确 | Invalid email format |
| INVALID_PASSWORD | 密码至少需要6位 | Password must be at least 6 characters |
| INVALID_TOKEN | 重置链接已过期或失效 | Reset link expired or invalid |
| MISSING_FIELDS | 请填写完整信息 | Please fill all required fields |
| PASSWORD_MISMATCH | 两次密码不一致 | Passwords do not match |
| RESET_EMAIL_SENT | 重置邮件已发送 | Reset email sent |

---

## 后续完善清单

真实第三方 OAuth 接入前需要补齐：

1. Google OAuth - 配置 Client ID，验证 JWT
2. 微信开放平台 - 获取 openid 流程
3. 支付宝开放平台 - 对接授权
4. 邮件发送服务 - 替换开发环境的 console.log
5. 可选：图形验证码防滥用
6. 可选：登录设备/IP 记录