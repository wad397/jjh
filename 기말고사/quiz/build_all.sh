#!/bin/sh
# 문제 데이터 → 풀이자료 PDF(쪽 번호 계산) → 쪽 번호를 넣어 문제 데이터 다시 → 퀴즈 페이지
set -e
cd "$(dirname "$0")"
rm -f data/pagemap.json
node build_data.js > /dev/null
node build_ref_pdf.js
node build_data.js > /dev/null
node build_page.js
