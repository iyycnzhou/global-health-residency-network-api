# Auth API 契约 - Header 登录弹窗对接指南

## 1. 统一响应结构

所有 auth 接口返回统一结构，便于前端统一处理：

```typescript
interface AuthResponse {
  success: boolean
  message?: string      // 成功/失败提示文案
  error?: string        // 错误简述
  code?: string         // 错误代码（用于前端多语言映射）
  field?: string        // 出错的字段名（用于高亮）
  user?: UserProfile    // 用户信息
  token?: string        // JWT token
}

interface UserProfile {
  id: string
  name: string
  email: string | null
  phone: string | null
  avatar: string | null
  language: 'ZH' | 'EN'
  role: 'CLIENT' | 'STAFF' | 'ADMIN'
  providers: ('EMAIL' | 'GOOGLE' | 'WECHAT' | 'ALIPAY')[]
  emailVerified: boolean
  createdAt?: string
  lastLoginAt?: string
}
```

---

## 2. Provider 模式

Header auth modal 支持以下 provider：

| Provider | 登录方式 | 必填字段 |
|----------|----------|----------|
| `EMAIL` | 邮箱密码 | email, password |
| `GOOGLE` | Google OAuth | providerId (Google user ID) |
| `WECHAT` | 微信扫码/授权 | providerId (openid) |
| `ALIPAY` | 支付宝授权 | providerId (user_id) |

---

## 3. 接口详解

### 3.1 注册 `/api/auth/register`

**Request:**
```typescript
// Email 注册
{
  provider: 'EMAIL',
  name: string,
  email: string,
  password: string,
  language?: 'ZH' | 'EN',
  phone?: string
}

// 第三方注册 (Google/微信/支付宝)
{
  provider: 'GOOGLE' | 'WECHAT' | 'ALIPAY',
  name: string,
  providerId: string,           // 第三方平台用户ID
  email?: string,               // 可选，来自第三方
  phone?: string,
  language?: 'ZH' | 'EN',
  providerData?: {              // 第三方附加数据
    avatar?: string,
    email?: string
  }
}
```

**Response Codes:**
| Code | 说明 | 前端处理 |
|------|------|----------|
| `ACCOUNT_EXISTS` | 账号已存在 | 切换到登录模式 |
| `INVALID_EMAIL` | 邮箱格式错误 | 高亮 email 字段 |
| `INVALID_PASSWORD` | 密码太短 | 高亮 password 字段 |
| `MISSING_FIELDS` | 缺少必填 | 高亮对应字段 |

---

### 3.2 登录 `/api/auth/login`

**Request:**
```typescript
// Email 登录
{
  provider: 'EMAIL',
  email: string,
  password: string
}

// 第三方登录
{
  provider: 'GOOGLE' | 'WECHAT' | 'ALIPAY',
  providerId: string,
  providerData?: {
    avatar?: string,
    email?: string
  }
}
```

**Response Codes:**
| Code | 说明 | 前端处理 |
|------|------|----------|
| `ACCOUNT_NOT_FOUND` | 账号不存在 | 提示注册 |
| `INVALID_PASSWORD` | 密码错误 | 高亮 password |
| `MISSING_CREDENTIALS` | 缺少凭证 | 高亮字段 |

---

### 3.3 忘记密码 `/api/auth/forgot-password`

**Request:**
```typescript
{
  email: string
}
```

**Response:**
```typescript
{
  success: true,
  message: 'If an account exists...',
  code: 'RESET_EMAIL_SENT',
  devToken?: string  // 仅开发环境返回，用于测试
}
```

**前端流程:**
1. 用户输入邮箱 → 调用接口
2. 显示"邮件已发送"提示
3. 切换到等待状态或关闭弹窗

---

### 3.4 重置密码 `/api/auth/reset-password`

**Request:**
```typescript
{
  token: string,        // 邮件链接中的 reset token
  password: string,
  confirmPassword: string
}
```

**Response Codes:**
| Code | 说明 |
|------|------|
| `INVALID_TOKEN` | Token 过期/已使用 |
| `PASSWORD_MISMATCH` | 两次密码不一致 |
| `INVALID_PASSWORD` | 密码格式错误 |

---

### 3.5 验证重置 Token `/api/auth/verify-reset-token`

在打开重置密码页前先验证 token 是否有效：

**Request:**
```typescript
{
  token: string
}
```

---

### 3.6 获取用户信息 `/api/auth/profile`

需要 Authorization header: `Bearer <token>`

---

### 3.7 更新资料 `/api/auth/profile` (PUT)

**Request:**
```typescript
{
  name?: string,
  phone?: string,
  language?: 'ZH' | 'EN',
  avatar?: string
}
```

---

### 3.8 修改密码 `/api/auth/change-password`

**Request:**
```typescript
{
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
}
```

---

### 3.9 关联第三方账号 `/api/auth/link-provider`

已登录用户可关联多个第三方账号：

**Request:**
```typescript
{
  provider: 'GOOGLE' | 'WECHAT' | 'ALIPAY',
  providerId: string,
  providerData?: {
    avatar?: string
  }
}
```

---

## 4. 前端调用示例

### 4.1 Header Auth Modal 状态管理

```typescript
// 建议的状态结构
const authModalState = {
  mode: 'login' | 'register' | 'reset',   // 当前模式
  provider: 'EMAIL' | 'GOOGLE' | 'WECHAT' | 'ALIPAY',
  loading: boolean,
  error: { code: string, field: string } | null
}
```

### 4.2 登录流程

```typescript
async function handleLogin(formData) {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: currentProvider,
        ...formData
      })
    })
    
    const data = await res.json()
    
    if (data.success) {
      // 存储 token
      localStorage.setItem('token', data.token)
      // 更新全局用户状态
      userStore.setUser(data.user)
      // 关闭弹窗
      closeAuthModal()
    } else {
      // 显示错误
      showError(data.error, data.field)
      
      // 特殊处理：账号不存在 → 建议注册
      if (data.code === 'ACCOUNT_NOT_FOUND') {
        suggestRegister()
      }
    }
  } catch (err) {
    showError('网络错误，请稍后重试')
  }
}
```

### 4.3 第三方登录 (Google)

```typescript
// 使用 Google Identity Services
async function handleGoogleLogin() {
  // 1. 调用 Google OAuth
  const googleUser = await googleAuth.signIn()
  
  // 2. 发送到后端
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      provider: 'GOOGLE',
      providerId: googleUser.id,
      providerData: {
        avatar: googleUser.picture,
        email: googleUser.email
      }
    })
  })
  
  // 3. 处理响应...
}
```

---

## 5. 前端组件建议

### 5.1 AuthModal.vue 结构

```
<template>
  <div class="auth-modal">
    <!-- 模式切换标签 -->
    <div class="auth-tabs">
      <button @click="mode = 'login'" :active="mode === 'login'">登录</button>
      <button @click="mode = 'register'" :active="mode === 'register'">注册</button>
    </div>
    
    <!-- Provider 选择 -->
    <div class="provider-buttons">
      <button @click="provider = 'GOOGLE'" class="google-btn">
        <GoogleIcon /> Google 登录
      </button>
      <button @click="provider = 'WECHAT'" class="wechat-btn">
        <WechatIcon /> 微信登录
      </button>
      <button @click="provider = 'ALIPAY'" class="alipay-btn">
        <AlipayIcon /> 支付宝登录
      </button>
    </div>
    
    <!-- Email 表单 (provider = EMAIL 时显示) -->
    <form v-if="provider === 'EMAIL'" @submit="handleSubmit">
      <input v-if="mode === 'register'" name="name" placeholder="姓名" />
      <input name="email" :error="error?.field === 'email'" />
      <input name="password" type="password" :error="error?.field === 'password'" />
      <input v-if="mode === 'register'" name="confirmPassword" type="password" />
      
      <button type="submit">
        {{ mode === 'login' ? '登录' : '注册' }}
      </button>
      
      <!-- 忘记密码链接 -->
      <a v-if="mode === 'login'" @click="mode = 'reset'">忘记密码？</a>
    </form>
    
    <!-- 重置密码模式 -->
    <form v-if="mode === 'reset'" @submit="handleReset">
      <input name="email" placeholder="输入邮箱" />
      <button type="submit">发送重置链接</button>
      <a @click="mode = 'login'">返回登录</a>
    </form>
    
    <!-- 错误提示 -->
    <div v-if="error" class="error-message">
      {{ error.message }}
    </div>
  </div>
</template>
```

### 5.2 设计建议

- **配色**: 深色/浅色主题适配
- **Provider 按钮**: 使用官方品牌色
  - Google: #4285F4
  - 微信: #07C160
  - 支付宝: #1677FF
- **动画**: 模式切换时平滑过渡
- **国际化**: 根据 `language` 显示中/英文文案
- **错误映射**: 用 `code` 字段做多语言映射

---

## 6. 第三方登录实现路径

### Google OAuth
1. 前端集成 Google Identity Services (GIS)
2. 获取 credential / user ID
3. 调用 `/api/auth/login` 或 `/api/auth/register`

### 微信登录
1. **扫码登录**: 前端生成二维码，用户扫码后获取 openid
2. **移动端**: 使用微信 SDK 获取授权码
3. 调用 `/api/auth/login` 或 `/api/auth/register`

### 支付宝登录
1. 使用支付宝 SDK 获取 auth_code
2. 后端可对接支付宝 API换取 user_id
3. 调用 `/api/auth/login` 或 `/api/auth/register`

---

## 7. 开发测试

当前 API 已实现完整流程，可直接测试：

```bash
# 1. Email 注册
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"provider":"EMAIL","name":"测试用户","email":"test@test.com","password":"test123456"}'

# 2. Email 登录
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"provider":"EMAIL","email":"test@test.com","password":"test123456"}'

# 3. 忘记密码
curl -X POST http://localhost:3000/api/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com"}'

# 4. 重置密码 (使用返回的 devToken)
curl -X POST http://localhost:3000/api/auth/reset-password \
  -H "Content-Type: application/json" \
  -d '{"token":"<devToken>","password":"newpass123","confirmPassword":"newpass123"}'

# 5. 获取用户信息
curl http://localhost:3000/api/auth/profile \
  -H "Authorization: Bearer <token>"
```

---

## 8. 后续完善清单

在真实第三方接入前需要补齐：

1. **Google OAuth**: 配置 Google Client ID，验证 token
2. **微信**: 对接微信开放平台，获取 openid
3. **支付宝**: 对接支付宝开放平台
4. **邮件发送**: 替换 console.log 为真实邮件服务
5. **验证码**: 可选增加图形验证码防止滥用
6. **设备记录**: 记录登录设备/IP 用于安全审计