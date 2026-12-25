import { describe, expect, it, vi } from 'vite-plus/test';
import { useAudioPlayer } from '../src/composables/useAudioPlayer.js';

const createFakeAudio = () => {
  const listeners = {};
  return {
    src: '',
    pause: vi.fn(),
    play: vi.fn(async function () {
      this.played = true;
    }),
    removeAttribute: vi.fn(),
    load: vi.fn(),
    addEventListener: vi.fn((name, cb) => {
      listeners[name] = cb;
    }),
    emitEnded: () => listeners.ended?.(),
  };
};

describe('useAudioPlayer', () => {
  it('plays new src after pausing previous audio and supports stop/dispose', async () => {
    const fake = createFakeAudio();
    const player = useAudioPlayer({ audioFactory: () => fake });

    await player.play('a.mp3');
    expect(fake.src).toBe('a.mp3');
    expect(player.isPlaying.value).toBe(true);

    await player.play('b.mp3');
    expect(fake.src).toBe('b.mp3');
    expect(fake.pause.mock.calls.length).toBeGreaterThanOrEqual(2);

    player.stop();
    expect(player.isPlaying.value).toBe(false);

    await player.play('c.mp3');
    player.dispose();
    expect(player.isPlaying.value).toBe(false);
    expect(fake.removeAttribute).toHaveBeenCalledWith('src');
  });

  it('surfaces playback failures to the page', async () => {
    const fake = createFakeAudio();
    fake.play = vi.fn(async () => {
      throw new Error('NotAllowedError');
    });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const player = useAudioPlayer({ audioFactory: () => fake });
    await player.play('denied.mp3');
    expect(player.errorMessage.value).toContain('音频播放失败');
    spy.mockRestore();
  });
});
