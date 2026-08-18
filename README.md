# 명상

아이폰 홈 화면에서 쓰는 명상 타이머 겸 기록 앱. 서버도 계정도 없고, 기록은 폰 안에만 쌓인다.

## 쓰는 법

배포된 주소를 아이폰 사파리에서 열고 **공유 → 홈 화면에 추가**. 그 다음부터는 앱 아이콘으로 연다.

## 개발

빌드 단계가 없다. 파일을 고치고 새로고침하면 된다.

```bash
npm test                      # 순수 함수 테스트 (37개)
python3 -m http.server 8000   # 서비스 워커 확인용 (file://에서는 안 된다)
node tools/make-icons.mjs     # 아이콘 다시 생성
```

## 문서

- 설계: `docs/superpowers/specs/2026-08-17-meditation-note-design.md`
- 구현 계획: `docs/superpowers/plans/2026-08-18-meditation-note.md`
- 음원 출처: `sounds/CREDITS.md`

## 배포

GitHub Pages, main 브랜치 루트. 푸시하면 올라간다.
`sw.js`를 고칠 때는 `CACHE_NAME`의 버전을 올려야 갱신된다.
