<template>
  <div class="adm-root">
    <div v-if="!isAuthenticated" class="login-page">
      <div class="login-card">
        <div class="login-card__brand">
          <span class="login-card__logo" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="26"
              height="26"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
            >
              <path
                d="M6 4h12a2 2 0 012 2v9a3 3 0 01-3 3H7a3 3 0 01-3-3V6a2 2 0 012-2zM4 11h16M8 8h2M14 8h2M8 15h.01M16 15h.01"
              />
            </svg>
          </span>
          <div>
            <h1 class="login-card__title">后台管理</h1>
            <p class="adm-muted">广州/佛山地铁报站模拟器 · 线路与报站内容维护</p>
          </div>
        </div>

        <div v-if="errorMessage" class="adm-alert adm-alert--error" role="alert">
          <AdminIcon name="warning" />
          <span>{{ errorMessage }}</span>
        </div>

        <form class="login-form" @submit.prevent="handleLogin">
          <label class="adm-field">
            <span class="adm-field__label">管理密码</span>
            <div class="login-password-row">
              <input
                v-model="password"
                class="adm-input"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="请输入管理密码（ADMIN_PASSWORD）"
                required
              />
              <button
                type="button"
                class="adm-icon-btn"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                @click="showPassword = !showPassword"
              >
                <AdminIcon name="eye" />
              </button>
            </div>
          </label>

          <label class="adm-check-row">
            <input v-model="remember" type="checkbox" />
            <span>在本机保持登录（关闭浏览器后仍有效，会话 7 天过期）</span>
          </label>

          <button
            type="submit"
            class="adm-btn adm-btn--primary login-submit"
            :disabled="submitting"
          >
            {{ submitting ? '正在验证…' : '登录后台' }}
          </button>
        </form>

        <div class="login-footer">
          <router-link to="/" class="adm-btn">
            <AdminIcon name="home" />
            返回前台首页
          </router-link>
        </div>
      </div>
    </div>

    <AdminLayout v-else @logout="handleLogout" />
  </div>
</template>

<script setup>
import { onUnmounted, ref } from 'vue';
import AdminIcon from './AdminIcon.vue';
import AdminLayout from './AdminLayout.vue';
import { adminLogin, adminLogout, getAdminToken, onAdminUnauthorized } from '@/api/admin-api';
import './admin.css';

const isAuthenticated = ref(Boolean(getAdminToken()));
const password = ref('');
const remember = ref(false);
const showPassword = ref(false);
const submitting = ref(false);
const errorMessage = ref('');

const handleLogin = async () => {
  if (!password.value) return;
  submitting.value = true;
  errorMessage.value = '';
  try {
    await adminLogin(password.value, remember.value);
    password.value = '';
    isAuthenticated.value = true;
  } catch (error) {
    errorMessage.value = error?.message || '登录失败，请稍后重试';
  } finally {
    submitting.value = false;
  }
};

const handleLogout = async () => {
  await adminLogout();
  isAuthenticated.value = false;
};

const stopUnauthorizedListener = onAdminUnauthorized((error) => {
  isAuthenticated.value = false;
  errorMessage.value = error?.message || '登录状态已失效，请重新登录';
});

onUnmounted(stopUnauthorizedListener);
</script>

<style lang="scss" scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  background:
    radial-gradient(600px 320px at 20% 0%, rgb(29 78 216 / 10%), transparent 70%), #f3f5f9;
}

.login-card {
  width: 100%;
  max-width: 440px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 18px;
  padding: 32px;
  box-shadow: 0 16px 40px rgb(15 23 42 / 8%);
}

.login-card__brand {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 26px;
}

.login-card__logo {
  width: 50px;
  height: 50px;
  border-radius: 14px;
  background: #1d4ed8;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.login-card__title {
  margin: 0 0 4px;
  font-size: 1.4rem;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.login-password-row {
  display: flex;
  gap: 8px;
}

.login-submit {
  width: 100%;
  min-height: 42px;
  font-size: 0.95rem;
}

.login-footer {
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px solid #f1f5f9;
  display: flex;
  justify-content: center;
}
</style>
