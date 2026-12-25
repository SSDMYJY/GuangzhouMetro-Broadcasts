<template>
  <header class="site-header">
    <div class="site-header__inner">
      <router-link to="/" class="site-header__brand" aria-label="广佛地铁报站模拟器首页">
        <span class="site-header__mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
            <path
              d="M6 4h12a2 2 0 012 2v9a3 3 0 01-3 3H7a3 3 0 01-3-3V6a2 2 0 012-2zM4 11h16M8 8h2M14 8h2M8 15h.01M16 15h.01"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </span>
        <span class="site-header__brand-text">
          <span class="site-header__name">广佛地铁报站</span>
          <span class="site-header__tagline">METRO BROADCAST</span>
        </span>
      </router-link>

      <nav class="site-header__nav" aria-label="主导航">
        <router-link
          to="/"
          class="site-nav__link"
          :class="{ 'site-nav__link--active': activeNav === 'home' }"
          :aria-current="activeNav === 'home' ? 'page' : undefined"
        >
          首页
        </router-link>
        <router-link
          :to="{ path: '/', hash: '#lines' }"
          class="site-nav__link"
          :class="{ 'site-nav__link--active': activeNav === 'lines' }"
          :aria-current="activeNav === 'lines' ? 'page' : undefined"
        >
          线路总览
        </router-link>
        <router-link
          to="/stations/metro"
          class="site-nav__link"
          :class="{ 'site-nav__link--active': activeNav === 'stations' }"
          :aria-current="activeNav === 'stations' ? 'page' : undefined"
        >
          站点列表
        </router-link>
      </nav>

      <router-link
        :to="{ path: '/', hash: '#contribute' }"
        class="site-header__cta"
        :class="{ 'site-header__cta--active': activeNav === 'contribute' }"
      >
        投稿报站
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
          <path
            d="M8 16L16 8M9 8h7v7"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </router-link>
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';

const route = useRoute();

const activeNav = computed(() => {
  if (route.path === '/') {
    if (route.hash === '#contribute') return 'contribute';
    if (route.hash === '#lines') return 'lines';
    return 'home';
  }
  if (route.path.startsWith('/stations')) return 'stations';
  return 'lines';
});
</script>
