export const ADMIN_TABS = [
  { key: 'overview', label: '概览', icon: 'home' },
  { key: 'notice', label: '公告设置', icon: 'bell' },
  { key: 'lines', label: '线路管理', icon: 'edit' },
  { key: 'directions', label: '方向管理', icon: 'copy' },
  { key: 'stations', label: '车站与音频', icon: 'play' },
  { key: 'sites', label: '站点管理', icon: 'pin' },
  { key: 'backup', label: '备份与恢复', icon: 'download' },
];

export const ADMIN_TAB_KEYS = new Set(ADMIN_TABS.map((tab) => tab.key));
