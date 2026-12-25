#!/bin/bash
# usage: base.sh <ids...>
export TMPDIR=/dev/shm VITEST_MAX_WORKERS=2
S=/tmp/claude-0/s/438329747010/scratchpad
cd /home/user/hq-wt/design-library
for id in "$@"; do
  d=modules/design/$id
  t0=$(date +%s.%N)
  case $id in
    components) g=$(ls $d/tests/*.test.ts);;
    references/producer) g=$(ls $d/test/*.test.ts);;
    discovery) g=$(find $d/test -name '*.test.ts');;
    *) g=$(ls $d/test/*.test.ts);;
  esac
  node --test --test-concurrency=2 $g > $S/design-library/$(echo $id|tr / -).node.log 2>&1; r=$?
  t1=$(date +%s.%N)
  echo "$id node rc=$r $(echo "$t1-$t0"|bc)s $(grep -E '^# (tests|pass|fail|skipped)|^ℹ (tests|pass|fail|skipped)' $S/design-library/$(echo $id|tr / -).node.log | tr '\n' ' ')"
  if [ -f $d/vitest.config.ts ]; then
    node_modules/.bin/vitest run --config $d/vitest.config.ts > $S/design-library/$id.vitest.log 2>&1; r=$?
    t2=$(date +%s.%N)
    echo "$id vitest rc=$r $(echo "$t2-$t1"|bc)s $(grep -E 'Tests|Test Files' $S/design-library/$id.vitest.log | tr '\n' ' ')"
  fi
done
