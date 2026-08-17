#!/bin/bash
#
# 연속음 녹음을 이음새 없는 루프 파일로 가공한다.
#
#   사용법: tools/make-loop.sh 입력파일 출력파일 [시작초] [끝초]
#   예:     tools/make-loop.sh raw/bowl.wav sounds/bowl-loop.mp3 0 60
#
# 원리: 끝 X초를 앞부분에 겹쳐 교차 페이드하면, 겹치는 두 구간이 원본에서
#       서로 이어지는 지점이므로 마지막이 처음으로 자연스럽게 이어진다.
#
# 주의: 음량 정렬에 loudnorm 필터를 그대로 쓰면 구간마다 게인이 변해서
#       이음새가 벌어진다. 그래서 1단계에서 라우드니스를 측정만 하고
#       2단계에서 고정 게인(volume)으로 적용한다.
#
set -euo pipefail

SRC=${1:?입력 파일이 필요합니다}
OUT=${2:?출력 파일이 필요합니다}
START=${3:-0}
END=${4:-}

X=3            # 교차 페이드 길이(초)
TARGET=-20     # 목표 라우드니스 (LUFS)

command -v ffmpeg >/dev/null || { echo "ffmpeg이 필요합니다: brew install ffmpeg"; exit 1; }

if [ -z "$END" ]; then
  END=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$SRC")
fi

echo "== 무음 구간 확인 =="
ffmpeg -hide_banner -i "$SRC" -af "silencedetect=noise=-50dB:d=0.3" -f null - 2>&1 \
  | grep -i "silence_start\|silence_duration" || echo "  무음 없음 — 루프에 적합"

echo
echo "== 1단계: 라우드니스 측정 =="
LI=$(ffmpeg -hide_banner -i "$SRC" -af "atrim=${START}:${END},loudnorm=I=${TARGET}:print_format=json" \
     -f null - 2>&1 | grep '"input_i"' | grep -oE '\-?[0-9]+\.[0-9]+')
[ -n "$LI" ] || { echo "측정 실패"; exit 1; }
DELTA=$(awk "BEGIN{printf \"%.2f\", $TARGET - ($LI)}")
echo "  현재 ${LI} LUFS → 고정 게인 ${DELTA}dB 적용"

USABLE=$(awk "BEGIN{printf \"%.3f\", $END - $START}")
BODY=$(awk "BEGIN{printf \"%.3f\", $USABLE - $X}")

echo
echo "== 2단계: 고정 게인 + 교차 페이드 =="
mkdir -p "$(dirname "$OUT")"
ffmpeg -y -hide_banner -v error -i "$SRC" -filter_complex \
"[0:a]atrim=${START}:${END},asetpts=N/SR/TB,volume=${DELTA}dB,asplit=2[s1][s2];\
[s1]atrim=0:${BODY},asetpts=N/SR/TB[body];\
[s2]atrim=${BODY}:${USABLE},asetpts=N/SR/TB[tail];\
[tail][body]acrossfade=d=${X}:c1=tri:c2=tri[out]" \
  -map "[out]" -ac 1 -ar 44100 -c:a libmp3lame -b:a 128k "$OUT"

echo
echo "== 검증: 시작과 끝의 음량이 맞는지 =="
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
rms() { ffmpeg -hide_banner -i "$OUT" -af "atrim=$1:$2,astats=measure_perchannel=none" -f null - 2>&1 \
        | grep "RMS level" | awk '{print $NF}'; }
S=$(rms 0 1.5)
T=$(rms "$(awk "BEGIN{printf \"%.2f\", $D - 1.5}")" "$D")
DIFF=$(awk "BEGIN{printf \"%+.1f\", $T - $S}")

printf "  길이 %.1f초 · %dKB\n" "$D" "$(( $(stat -f%z "$OUT") / 1024 ))"
printf "  시작 %s dB · 끝 %s dB · 이음새 %s dB\n" "$S" "$T" "$DIFF"
echo
awk "BEGIN{ d=$DIFF; if (d<0) d=-d; \
  print (d <= 1.0) ? \"  좋음 — 이음새가 들리지 않을 것\" \
      : (d <= 3.0) ? \"  보통 — 조용한 환경에서 들릴 수 있음\" \
      : \"  나쁨 — 다른 구간을 잘라보거나 다른 음원을 쓸 것\" }"
