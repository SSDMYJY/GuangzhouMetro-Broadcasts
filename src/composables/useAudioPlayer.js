import { getCurrentInstance, onUnmounted, ref, shallowRef } from 'vue';

export function useAudioPlayer({ audioFactory } = {}) {
  const audioRef = shallowRef(null);
  const isPlaying = ref(false);
  const errorMessage = ref('');

  const createAudio = () => {
    if (typeof audioFactory === 'function') return audioFactory();
    return new globalThis.Audio();
  };

  const getAudio = () => {
    if (!audioRef.value) {
      const audio = createAudio();
      if (typeof audio.addEventListener === 'function') {
        audio.addEventListener('ended', () => {
          isPlaying.value = false;
        });
      }
      audioRef.value = audio;
    }
    return audioRef.value;
  };

  const play = async (src) => {
    if (!src) return;
    const audio = getAudio();
    errorMessage.value = '';
    audio.pause();
    audio.src = src;
    try {
      await audio.play();
      isPlaying.value = true;
    } catch (error) {
      isPlaying.value = false;
      errorMessage.value = '音频播放失败，请检查网络或稍后重试';
      console.error('Error playing audio:', error);
    }
  };

  const stop = () => {
    if (audioRef.value) {
      audioRef.value.pause();
    }
    isPlaying.value = false;
  };

  const dispose = () => {
    isPlaying.value = false;
    if (audioRef.value) {
      audioRef.value.pause();
      if (typeof audioRef.value.removeAttribute === 'function') {
        audioRef.value.removeAttribute('src');
        if (typeof audioRef.value.load === 'function') audioRef.value.load();
      }
      audioRef.value = null;
    }
  };

  if (getCurrentInstance()) {
    onUnmounted(dispose);
  }

  return { isPlaying, errorMessage, play, stop, dispose };
}
