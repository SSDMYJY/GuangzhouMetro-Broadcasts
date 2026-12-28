<template>
  <div class="home-page">
    <NoticeBar v-if="noticeText" :text="noticeText" />

    <section class="hero" aria-labelledby="hero-heading">
      <div class="hero__inner">
        <div class="hero__content">
          <p class="hero__eyebrow">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
              <path
                d="M6 4h12a2 2 0 012 2v9a3 3 0 01-3 3H7a3 3 0 01-3-3V6a2 2 0 012-2zM4 11h16M8 8h2M14 8h2M8 15h.01M16 15h.01"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            GUANGZHOU · FOSHAN METRO
          </p>

          <h1 id="hero-heading" class="hero__title">
            <span class="hero__title-line">广州/佛山地铁</span>
            <span class="hero__title-accent">报站模拟器</span>
          </h1>

          <p class="hero__lead">
            在线试听广州地铁与广肇城际的真实报站音频，覆盖普通话、粤语与英语三种版本，按线路选择方向后即可逐站播放。
          </p>

          <div class="hero__actions">
            <a class="btn btn--primary" href="#lines">
              选择线路
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
                <path
                  d="M12 5v14M6 13l6 6 6-6"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </a>
            <a class="btn btn--ghost" href="#contribute">投稿报站资源</a>
          </div>

          <dl class="hero__stats">
            <div class="hero__stat">
              <dt>已上线线路</dt>
              <dd>{{ liveCount }}<small>条</small></dd>
            </div>
            <div class="hero__stat">
              <dt>报站语言</dt>
              <dd>3<small>种</small></dd>
            </div>
            <div class="hero__stat">
              <dt>整理中线路</dt>
              <dd>{{ upcomingCount }}<small>条</small></dd>
            </div>
          </dl>
        </div>

        <div class="hero__visual">
          <div class="hero-map">
            <div class="hero-map__top">
              <img class="hero-map__logo" :src="logoUrl" alt="广州地铁标志" />
              <span class="hero-map__live">
                <span class="hero-map__pulse" aria-hidden="true" />
                在线试听
              </span>
            </div>

            <HomeNetworkMap />

            <p class="hero-map__caption">
              普通话 · 粤语 · 英语
              <span>线网示意</span>
            </p>
          </div>
        </div>
      </div>
    </section>

    <section id="lines" class="lines-section" aria-labelledby="lines-heading">
      <div class="section-head">
        <div>
          <p class="section-eyebrow">线路总览</p>
          <h2 id="lines-heading" class="section-title">选择线路，开始试听</h2>
        </div>

        <div class="search-box">
          <svg
            class="search-box__icon"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.8" />
            <path d="M16 16l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
          <input
            v-model="keyword"
            class="search-box__input"
            type="search"
            placeholder="搜索线路，例如 3、广肇"
            aria-label="搜索线路"
            autocomplete="off"
          />
          <button
            v-if="keyword"
            type="button"
            class="search-box__clear"
            aria-label="清除搜索"
            @click="keyword = ''"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </div>
      </div>

      <div class="filters">
        <div class="filter-tabs" role="group" aria-label="按线路类型筛选">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            class="filter-tab"
            :class="{ 'filter-tab--active': activeCategory === tab.key }"
            :aria-pressed="activeCategory === tab.key"
            @click="activeCategory = tab.key"
          >
            {{ tab.label }}
            <span class="filter-tab__count">{{ tab.count }}</span>
          </button>
        </div>

        <p class="result-summary" aria-live="polite">
          已上线 <strong>{{ filteredLiveCount }}</strong> 条
          <span v-if="filteredUpcomingCount"> · 整理中 {{ filteredUpcomingCount }} 条</span>
        </p>
      </div>

      <div v-if="filteredLines.length" class="line-groups">
        <div v-if="filteredMetroLines.length" class="line-grid line-grid--metro">
          <HomeLineCard v-for="line in filteredMetroLines" :key="line.id" :line="line" />
        </div>
        <div v-if="filteredIntercityLines.length" class="line-grid line-grid--intercity">
          <HomeLineCard v-for="line in filteredIntercityLines" :key="line.id" :line="line" />
        </div>
      </div>

      <div v-if="!filteredLines.length" class="empty-state">
        <svg
          class="empty-state__icon"
          viewBox="0 0 24 24"
          width="34"
          height="34"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.6" />
          <path d="M16 16l4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
        <p class="empty-state__title">没有找到匹配“{{ keyword }}”的线路</p>
        <p class="empty-state__desc">可以尝试线路编号或名称，例如“3 号线”“广肇城际”。</p>
        <button type="button" class="empty-state__btn" @click="resetFilters">清空筛选条件</button>
      </div>
    </section>

    <section id="contribute" class="contribute-section" aria-labelledby="contribute-heading">
      <div class="contribute-card">
        <div class="contribute-card__content">
          <p class="section-eyebrow">资源与投稿</p>
          <h2 id="contribute-heading" class="section-title">报站资源由 @红茶w 提供</h2>
          <p class="contribute-card__desc">
            如果你手中有更多线路的报站录音，欢迎通过投稿表单分享，一起补全这份广佛地铁的声音地图。
          </p>
          <div class="contribute-card__actions">
            <a
              class="btn btn--dark"
              :href="indexFormLink"
              target="_blank"
              rel="noopener noreferrer"
            >
              前往投稿表单
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
                <path
                  d="M8 16L16 8M9 8h7v7"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </a>
            <a
              class="btn btn--outline"
              :href="indexAuthorLink"
              target="_blank"
              rel="noopener noreferrer"
            >
              访问 @红茶w
            </a>
          </div>
        </div>

        <a
          class="contribute-card__qr"
          :href="indexFormLink"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="前往投稿表单"
        >
          <img :src="qrcodeUrl" alt="投稿二维码" width="132" height="132" loading="lazy" />
          <span>扫码投稿</span>
        </a>
      </div>
    </section>

    <footer class="home-footer">
      <p>广州/佛山地铁报站模拟器 · 爱好者非官方项目，仅供学习与交流使用</p>
    </footer>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import NoticeBar from '@/components/NoticeBar.vue';
import HomeLineCard from './components/HomeLineCard.vue';
import HomeNetworkMap from './components/HomeNetworkMap.vue';
import { LINE_CATEGORIES, LINE_STATUS } from '@/data/home-lines';
import { useCatalog } from '@/composables/useCatalog';
import { INDEX_AUTHOR_LINK, INDEX_FORM_LINK } from '@/utils/env-config';

const logoUrl = '/static/images/Guangzhou_Metro_logo.svg';
const qrcodeUrl = '/static/images/QRCode.png';
const indexAuthorLink = INDEX_AUTHOR_LINK;
const indexFormLink = INDEX_FORM_LINK;

const { lines, loadCatalog, notice } = useCatalog();

onMounted(() => {
  loadCatalog();
});

const metroLines = computed(() =>
  lines.value.filter((line) => line.category === LINE_CATEGORIES.METRO),
);
const intercityLines = computed(() =>
  lines.value.filter((line) => line.category === LINE_CATEGORIES.INTERCITY),
);

const liveCount = computed(
  () => lines.value.filter((line) => line.status === LINE_STATUS.LIVE).length,
);
const upcomingCount = computed(() => lines.value.length - liveCount.value);

const autoNoticeText = computed(() => {
  const liveMetroNumbers = metroLines.value
    .filter((line) => line.status === LINE_STATUS.LIVE && line.num)
    .map((line) => line.num);
  const liveIntercityNames = intercityLines.value
    .filter((line) => line.status === LINE_STATUS.LIVE)
    .map((line) => line.nameZh);
  const metroPart = liveMetroNumbers.length ? `${liveMetroNumbers.join('、')} 号线` : '';
  const parts = [metroPart, ...liveIntercityNames].filter(Boolean);
  return `欢迎投稿更多线路！目前已上线 ${parts.join('及') || '多条线路'}，更多线路持续整理中。`;
});

// 后台「公告设置」可自定义文案并控制显示；未配置文案时沿用自动生成的线路提示
const noticeText = computed(() => {
  if (notice.value?.enabled === false) return '';
  const customText = String(notice.value?.content || '').trim();
  return customText || autoNoticeText.value;
});

const tabs = computed(() => [
  { key: 'all', label: '全部', count: lines.value.length },
  {
    key: LINE_CATEGORIES.METRO,
    label: '地铁',
    count: metroLines.value.length,
  },
  {
    key: LINE_CATEGORIES.INTERCITY,
    label: '城际',
    count: intercityLines.value.length,
  },
]);

const activeCategory = ref('all');
const keyword = ref('');

const normalizedKeyword = computed(() => keyword.value.trim().toLowerCase());

const matchesFilter = (line) => {
  if (activeCategory.value !== 'all' && line.category !== activeCategory.value) {
    return false;
  }
  const kw = normalizedKeyword.value;
  if (!kw) return true;
  const haystack = [line.num, line.emblem, line.nameZh, line.nameEn, line.tileEn, line.unit]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(kw);
};

const filteredLines = computed(() => lines.value.filter(matchesFilter));
const filteredMetroLines = computed(() =>
  filteredLines.value.filter((line) => line.category === LINE_CATEGORIES.METRO),
);
const filteredIntercityLines = computed(() =>
  filteredLines.value.filter((line) => line.category === LINE_CATEGORIES.INTERCITY),
);
const filteredLiveCount = computed(
  () => filteredLines.value.filter((line) => line.status === LINE_STATUS.LIVE).length,
);
const filteredUpcomingCount = computed(() => filteredLines.value.length - filteredLiveCount.value);

const resetFilters = () => {
  activeCategory.value = 'all';
  keyword.value = '';
};
</script>

<style lang="scss" scoped>
.home-page {
  background: #f4f6fb;
  color: #0f172a;
}

#lines,
#contribute {
  scroll-margin-top: 72px;
}

/* ============ Hero ============ */
.hero {
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(760px 420px at 88% -10%, rgb(96 165 250 / 38%), transparent 65%),
    radial-gradient(520px 300px at 0% 110%, rgb(255 209 102 / 20%), transparent 65%),
    linear-gradient(135deg, #0a2440 0%, #0f3968 52%, #1b5ea6 100%);
  color: #ffffff;
}

.hero::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgb(255 255 255 / 5%) 1px, transparent 1px),
    linear-gradient(90deg, rgb(255 255 255 / 5%) 1px, transparent 1px);
  background-size: 44px 44px;
  mask-image: radial-gradient(ellipse at center, #000 20%, transparent 78%);
  pointer-events: none;
}

.hero__inner {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  gap: 44px;
  align-items: center;
  max-width: 1180px;
  margin: 0 auto;
  padding: 58px 24px 62px;
}

.hero__content,
.hero__visual {
  min-width: 0;
}

.hero__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 6px 14px;
  border: 1px solid rgb(255 255 255 / 18%);
  border-radius: 999px;
  background: rgb(255 255 255 / 10%);
  color: #dbeafe;
  font-family: Arial, 'Helvetica Neue', sans-serif;
  font-size: 0.76rem;
  font-weight: 600;
  letter-spacing: 0.14em;
}

.hero__title {
  margin: 20px 0 16px;
  font-size: clamp(2.05rem, 4.2vw, 3.2rem);
  font-weight: 800;
  line-height: 1.16;
  letter-spacing: -0.01em;
}

.hero__title-line,
.hero__title-accent {
  display: block;
}

.hero__title-accent {
  color: #ffd166;
}

.hero__lead {
  max-width: 540px;
  margin: 0 0 28px;
  color: rgb(219 234 254 / 88%);
  font-size: 1.02rem;
  line-height: 1.85;
}

.hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 46px;
  padding: 0 22px;
  border-radius: 999px;
  font-size: 0.95rem;
  font-weight: 700;
  transition:
    transform 0.18s ease,
    background-color 0.18s ease,
    border-color 0.18s ease,
    color 0.18s ease,
    box-shadow 0.18s ease;
}

.btn:hover {
  transform: translateY(-1px);
}

.btn:focus-visible {
  outline: 3px solid #ffd166;
  outline-offset: 3px;
}

.btn--primary {
  background: #ffd166;
  color: #12263f;
  box-shadow: 0 10px 24px -10px rgb(255 209 102 / 70%);
}

.btn--primary:hover {
  background: #ffdd85;
}

.btn--ghost {
  border: 1px solid rgb(255 255 255 / 35%);
  background: rgb(255 255 255 / 6%);
  color: #ffffff;
}

.btn--ghost:hover {
  background: rgb(255 255 255 / 14%);
}

.hero__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 40px;
  margin: 34px 0 0;
  padding-top: 24px;
  border-top: 1px solid rgb(255 255 255 / 14%);
}

.hero__stat dt {
  color: rgb(219 234 254 / 78%);
  font-size: 0.8rem;
}

.hero__stat dd {
  margin: 4px 0 0;
  color: #ffffff;
  font-family: Arial, 'Helvetica Neue', sans-serif;
  font-size: 1.85rem;
  font-weight: 800;
  line-height: 1;
}

.hero__stat dd small {
  margin-left: 4px;
  color: rgb(219 234 254 / 78%);
  font-family: inherit;
  font-size: 0.82rem;
  font-weight: 500;
}

.hero__visual {
  display: flex;
  justify-content: flex-end;
}

.hero-map {
  width: 100%;
  max-width: 470px;
  min-width: 0;
  padding: 18px 20px 14px;
  border-radius: 24px;
  background: #ffffff;
  box-shadow:
    0 30px 70px -22px rgb(2 12 27 / 65%),
    0 0 0 1px rgb(255 255 255 / 16%);
  color: #0f172a;
}

.hero-map__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid #eef2f8;
}

.hero-map__logo {
  width: auto;
  height: 34px;
  max-width: 190px;
  object-fit: contain;
}

.hero-map__live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #ecfdf5;
  color: #047857;
  font-size: 0.74rem;
  font-weight: 700;
  white-space: nowrap;
}

.hero-map__pulse {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  animation: hero-pulse 2.2s ease-in-out infinite;
}

@keyframes hero-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 3px rgb(16 185 129 / 20%);
  }

  50% {
    box-shadow: 0 0 0 7px rgb(16 185 129 / 4%);
  }
}

.hero-map__svg {
  display: block;
  width: 100%;
  max-width: 100%;
  height: auto;
  margin: 6px 0 2px;
}

.hero-map__caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
  padding-top: 8px;
  border-top: 1px solid #eef2f8;
  color: #64748b;
  font-size: 0.78rem;
}

.hero-map__caption span {
  color: #94a3b8;
  font-size: 0.72rem;
}

/* ============ 线路总览 ============ */
.lines-section,
.contribute-section {
  max-width: 1180px;
  margin: 0 auto;
  padding: 52px 24px 0;
}

.contribute-section {
  padding-top: 28px;
  padding-bottom: 36px;
}

.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 20px;
}

.section-eyebrow {
  margin: 0 0 8px;
  color: #2563eb;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.14em;
}

.section-title {
  margin: 0;
  color: #0f172a;
  font-size: clamp(1.45rem, 2.4vw, 1.9rem);
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: -0.01em;
}

.search-box {
  position: relative;
  display: flex;
  align-items: center;
  width: min(320px, 100%);
}

.search-box__icon {
  position: absolute;
  left: 14px;
  color: #94a3b8;
  pointer-events: none;
}

.search-box__input {
  width: 100%;
  height: 44px;
  padding: 0 40px 0 42px;
  border: 1px solid #dbe3ee;
  border-radius: 999px;
  background: #ffffff;
  color: #0f172a;
  font-size: 0.92rem;
  outline: none;
  box-shadow: 0 2px 8px rgb(15 23 42 / 4%);
  transition:
    border-color 0.18s ease,
    box-shadow 0.18s ease;
  appearance: none;
}

.search-box__input::placeholder {
  color: #94a3b8;
}

.search-box__input::-webkit-search-cancel-button {
  display: none;
}

.search-box__input:focus {
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgb(37 99 235 / 15%);
}

.search-box__clear {
  position: absolute;
  right: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: #eef2f7;
  color: #64748b;
}

.search-box__clear:hover {
  background: #e2e8f0;
  color: #0f172a;
}

.search-box__clear:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
}

.filter-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px;
  border-radius: 999px;
  background: #e8edf5;
}

.filter-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #475569;
  font-size: 0.9rem;
  font-weight: 600;
  transition:
    background-color 0.18s ease,
    color 0.18s ease,
    box-shadow 0.18s ease;
}

.filter-tab:hover {
  color: #0f172a;
}

.filter-tab--active {
  background: #ffffff;
  color: #0f172a;
  box-shadow: 0 2px 8px rgb(15 23 42 / 10%);
}

.filter-tab:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}

.filter-tab__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 999px;
  background: rgb(15 23 42 / 8%);
  font-family: Arial, sans-serif;
  font-size: 0.74rem;
  font-weight: 700;
}

.filter-tab--active .filter-tab__count {
  background: #2563eb;
  color: #ffffff;
}

.result-summary {
  margin: 0;
  color: #64748b;
  font-size: 0.86rem;
}

.result-summary strong {
  color: #0f172a;
}

.line-groups {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-width: 833.5px;
}

.line-grid {
  display: grid;
  column-gap: 24px;
  row-gap: 10px;
}

.line-grid--metro {
  grid-template-columns: repeat(5, 147.5px);
  justify-content: space-between;
}

.line-grid--intercity {
  grid-template-columns: repeat(2, 327.5px);
  justify-content: space-between;
}

@media screen and (max-width: 880px) {
  .line-grid--metro {
    grid-template-columns: repeat(4, 147.5px);
  }
}

@media screen and (max-width: 768px) {
  .line-grid--metro {
    grid-template-columns: repeat(3, 147.5px);
  }
}

@media screen and (max-width: 740px) {
  .line-grid--intercity {
    grid-template-columns: 327.5px;
    justify-content: center;
  }
}

@media screen and (max-width: 640px) {
  .line-grid {
    column-gap: 12px;
  }

  .line-grid--metro {
    grid-template-columns: repeat(2, 147.5px);
  }
}

/* ============ 空状态 ============ */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 46px 20px;
  border: 1px dashed #d5deea;
  border-radius: 20px;
  background: #ffffff;
  color: #64748b;
  text-align: center;
}

.empty-state__icon {
  margin-bottom: 12px;
  color: #94a3b8;
}

.empty-state__title {
  margin: 0 0 6px;
  color: #0f172a;
  font-size: 1.05rem;
  font-weight: 700;
}

.empty-state__desc {
  margin: 0 0 18px;
  font-size: 0.9rem;
}

.empty-state__btn {
  padding: 9px 20px;
  border: 0;
  border-radius: 999px;
  background: #0f172a;
  color: #ffffff;
  font-size: 0.88rem;
  font-weight: 600;
}

.empty-state__btn:hover {
  background: #1e293b;
}

.empty-state__btn:focus-visible {
  outline: 3px solid #2563eb;
  outline-offset: 3px;
}

/* ============ 资源与投稿 ============ */
.contribute-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  padding: 34px 38px;
  border: 1px solid #e4eaf3;
  border-radius: 24px;
  background: linear-gradient(120deg, #ffffff 0%, #eef4ff 100%);
  box-shadow: 0 10px 30px -18px rgb(15 23 42 / 25%);
}

.contribute-card__content {
  max-width: 620px;
}

.contribute-card__desc {
  margin: 12px 0 22px;
  color: #475569;
  font-size: 0.96rem;
  line-height: 1.8;
}

.contribute-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.btn--dark {
  background: #0f172a;
  color: #ffffff;
}

.btn--dark:hover {
  background: #1e293b;
}

.btn--dark:focus-visible,
.btn--outline:focus-visible,
.contribute-card__qr:focus-visible {
  outline-color: #2563eb;
}

.btn--outline {
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
}

.btn--outline:hover {
  border-color: #94a3b8;
  background: #f8fafc;
}

.contribute-card__qr {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px 14px 12px;
  border: 1px solid #e4eaf3;
  border-radius: 18px;
  background: #ffffff;
  box-shadow: 0 8px 22px -14px rgb(15 23 42 / 35%);
  color: #475569;
  font-size: 0.82rem;
  font-weight: 600;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease;
}

.contribute-card__qr:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 28px -14px rgb(15 23 42 / 40%);
}

.contribute-card__qr img {
  display: block;
  width: 132px;
  height: 132px;
  border-radius: 8px;
  object-fit: contain;
}

.home-footer {
  padding: 0 24px 36px;
  color: #94a3b8;
  font-size: 0.8rem;
  text-align: center;
}

.home-footer p {
  margin: 0;
}

/* ============ 响应式 ============ */
@media screen and (max-width: 960px) {
  .hero__inner {
    grid-template-columns: minmax(0, 1fr);
    gap: 34px;
    padding: 46px 22px 50px;
  }

  .hero__visual {
    justify-content: center;
  }

  .hero-map {
    max-width: 500px;
    min-width: 0;
  }
}

@media screen and (max-width: 640px) {
  .hero__inner {
    padding: 38px 18px 42px;
  }

  .hero__stats {
    gap: 12px 28px;
    margin-top: 28px;
    padding-top: 20px;
  }

  .hero__stat dd {
    font-size: 1.6rem;
  }

  .lines-section {
    padding: 38px 16px 0;
  }

  .contribute-section {
    padding: 20px 16px 28px;
  }

  .section-head {
    align-items: stretch;
  }

  .search-box {
    width: 100%;
  }

  .filter-tabs {
    width: 100%;
    justify-content: space-between;
  }

  .filter-tab {
    flex: 1;
    justify-content: center;
    padding: 8px 10px;
  }

  .contribute-card {
    flex-direction: column;
    align-items: flex-start;
    gap: 22px;
    padding: 26px 22px;
  }

  .contribute-card__qr {
    align-self: center;
  }

  .home-footer {
    padding: 0 16px 28px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .btn,
  .filter-tab,
  .contribute-card__qr {
    transition: none;
  }

  .btn:hover,
  .contribute-card__qr:hover {
    transform: none;
  }

  .hero-map__pulse {
    animation: none;
  }
}
</style>
