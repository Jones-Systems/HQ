#!/bin/bash
# usage: run.sh <spinners> <runs>
S=/tmp/claude-0/s/438329747010/scratchpad; W=$S/wiki/dis; cd /home/user/hq-wt/wiki; export TMPDIR=/dev/shm; pids=()
for ((i=0;i<$1;i++)); do taskset -c 2 node -e 'const end=Date.now()+100000; while(Date.now()<end);' & pids+=($!); done
trap 'kill "${pids[@]}" 2>/dev/null' EXIT
for ((r=1;r<=$2;r++)); do
  timeout 120 taskset -c 2 node_modules/.bin/vitest run --config $W/vitest.config.ts ${FILES:-compose/test/return-comparison-journey.test.tsx} > $W/out.log 2>&1
  echo "== ${TAG:-base} spinners=$1 run=$r exit=$?"; sed 's/\x1b\[[0-9;]*m//g' $W/out.log | grep -aE 'SECTION|✓|×|Unable to find|Duration|Error:' | sort -u | cut -c1-150
done
