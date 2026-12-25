S=/tmp/claude-0/s/438329747010/scratchpad
N=$(node $S/wiki/patho1.ts list 1)
for kb in "$@"; do for i in $(seq 0 $((N-1))); do $S/bin/memcap 1500 timeout 60 node $S/wiki/patho1.ts $i $kb || echo "case $i at $kb KB: exit $?"; done; done
