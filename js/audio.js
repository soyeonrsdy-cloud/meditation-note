// iOS 사파리는 audio.volume 설정을 무시한다. 그래서 페이드가 없다.
// 루프 파일 자체가 이음새 없이 이어지도록 가공되어 있다(-0.2dB).

let loop = null;
let bell = null;

function prepare() {
  if (loop) return;

  loop = new Audio('sounds/bowl-loop.mp3');
  loop.loop = true;
  loop.preload = 'auto';

  bell = new Audio('sounds/bell.mp3');
  bell.preload = 'auto';
}

function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: '명상',
      artist: '싱잉볼',
    });
    // 잠금 화면 컨트롤은 소리만 제어한다. 타이머는 끝날 시각으로 계산되므로 영향이 없다.
    navigator.mediaSession.setActionHandler('play', () => { loop?.play().catch(() => {}); });
    navigator.mediaSession.setActionHandler('pause', () => { loop?.pause(); });
  } catch {
    // MediaMetadata가 없는 브라우저 — 무시한다
  }
}

export async function startLoop() {
  prepare();
  try {
    loop.currentTime = 0;
    await loop.play();          // 사용자 제스처 안에서 불려야 iOS를 통과한다
    setupMediaSession();
    return true;
  } catch {
    return false;
  }
}

export function stopLoop() {
  if (!loop) return;
  loop.pause();
  loop.currentTime = 0;
}

export function ringBell() {
  prepare();
  bell.currentTime = 0;
  bell.play().catch(() => {});
}
