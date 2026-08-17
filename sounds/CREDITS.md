# 음원 출처

두 파일 모두 **CC0 (퍼블릭 도메인 기부)** 이므로 출처 표기 의무는 없다.
어디서 왔고 어떻게 가공했는지 기록으로만 남긴다.

## bowl-loop.mp3

- 원본: [Freesound #48325 — `SingingBowl.wav`](https://freesound.org/s/48325/) (Monkay, CC0)
- 원본은 60초 연속 녹음. 무음 구간 없음, 60초 내내 음량 변화 1.4dB 이내
- 가공: 고정 게인으로 −20 LUFS 정렬(+5.05dB) → 끝 3초를 앞에 겹쳐 교차 페이드 → 57초 루프
- 결과: 모노 128kbps 44.1kHz, 891KB, 이음새 −0.2dB

## bell.mp3

- 원본: [Freesound #841989 — `Sing bowl ring`](https://freesound.org/s/841989/) (Tpkmusic, CC0)
- 가공: 앞쪽 무음 제거 → −18 LUFS 정렬 → 모노 128kbps
- 결과: 1.4초, 23KB

## 다시 만들려면

`tools/make-loop.sh`를 참고한다. ffmpeg이 필요하다 (`brew install ffmpeg`).

주의: 음량 정렬에 `loudnorm`을 그대로 쓰면 구간마다 게인이 흔들려 이음새가 벌어진다
(이 파일도 처음엔 +2.9dB로 어긋났다). 반드시 **측정 후 고정 게인**으로 적용한다.
