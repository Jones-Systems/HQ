#!/bin/bash
# usage: run.sh <spinners> <runs>. Pins the test and N busy loops to one core, so the load stays on that core.
S=/tmp/claude-0/s/438329747010/scratchpad; cd /home/user/hq-wt/design-app
export TMPDIR=/dev/shm
pids=()
for ((i=0;i<$1;i++)); do taskset -c ${CORE:-3} node -e 'const end=Date.now()+150000; while(Date.now()<end);' & pids+=($!); done
trap 'kill "${pids[@]}" 2>/dev/null' EXIT
for ((r=1;r<=$2;r++)); do
  taskset -c ${CORE:-3} node_modules/.bin/vitest run --config $S/design-app/flake/vitest.config.ts ${FILES:-compose/test/return-comparison-journey.test.tsx} > $S/design-app/flake/out.${TAG:-base}.$1.$r.log 2>&1
  echo "spinners=$1 run=$r exit=$?"; grep -aE 'SECTION|✓|×|Unable to find|Duration|Error:' $S/design-app/flake/out.${TAG:-base}.$1.$r.log | sort -u | cut -c1-170
done
