import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import BackupPanel from '../src/pages/admin/panels/BackupPanel.vue';
import { ApiError, apiRequest } from '../src/api/http.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('admin BackupPanel conflict dialog and ApiError payload', () => {
  it('renders backup restore panel offline without runtime errors or emoji', async () => {
    const html = await renderToString(createSSRApp(BackupPanel));
    expect(html).toContain('确认覆盖并恢复备份');
    expect(html).toContain('解析并预览摘要');
    expect(html).toContain('从备份恢复');
    expect(html).toContain('<svg');
    expect(html).not.toContain('⏳');
  });

  it('attaches structured 409 conflict body to ApiError.data', async () => {
    const payload = {
      error: '备份中存在 1 处站点编号冲突',
      code: 'BACKUP_NUMBER_CONFLICT',
      conflictCount: 1,
      conflicts: [
        {
          type: 'duplicate-station-number',
          lineId: 'line-8',
          lineName: '8号线',
          stationNo: 5,
          message: '8号线 的站点编号 5 被多个不同站点使用',
        },
      ],
    };
    globalThis.fetch = async () =>
      new Response(JSON.stringify(payload), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });

    let caught = null;
    try {
      await apiRequest('/api/admin/import', { method: 'POST', token: 't', body: { lines: [] } });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(caught.status).toBe(409);
    expect(caught.message).toBe(payload.error);
    expect(caught.data).toEqual(payload);
    expect(caught.data.conflicts[0].stationNo).toBe(5);
  });
});
