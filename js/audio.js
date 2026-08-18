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
    await loop.play();          // 사용자 제스처 안에서 불려야 iOS를 통과한다
    loop.currentTime = 0;       // 재생 성공 뒤에만 되감는다 — 첫 재생이면 어차피 0이라 동작은 같다.
                                 // 메타데이터가 없어 이 대입이 실패해도 "소리 못 냄"으로 오인하지 않게.
    unlockBell();
    setupMediaSession();
    return true;
  } catch {
    return false;
  }
}

function unlockBell() {
  // iOS는 미디어 요소마다 각각 사용자 제스처 안에서 최초 play()가 불려야
  // 이후 제스처 밖 재생(타이머가 끝나 부르는 ringBell())을 허용한다.
  // 루프가 막 재생을 시작한 지금, 같은 제스처 흐름 안에서 종을 무음으로
  // 한 번 재생했다가 즉시 멈추고 되감아 "잠금 해제"해 둔다. 실패해도 무시한다.
  bell.play().then(() => {
    bell.pause();
    bell.currentTime = 0;
  }).catch(() => {});
}

export function stopLoop() {
  if (!loop) return;
  loop.pause();
  loop.currentTime = 0;

  // 세션이 끝났으니 잠금 화면 컨트롤도 치운다. 남겨두면 잠금화면에서
  // 재생 버튼을 눌러 loop=true인 소리가 무한 재생될 수 있다.
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.setActionHandler('play', null);
      navigator.mediaSession.setActionHandler('pause', null);
    } catch {
      // MediaMetadata가 없는 브라우저 — 무시한다
    }
  }
}

export function ringBell() {
  prepare();
  bell.currentTime = 0;
  bell.play().catch(() => {});
}
