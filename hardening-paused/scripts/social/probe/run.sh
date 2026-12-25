#!/bin/bash
# usage: run.sh <dist> ; extra PROBE_* come from the environment
S=/tmp/claude-0/s/438329747010/scratchpad; D=$(mktemp -d /dev/shm/hq-probe-social-XXXX)
env -u NODE_OPTIONS HQ_USER_DATA_DIR=$D HQ_QUALIFY_PREVIEW=1 PROBE_DIST=$1 timeout 240 xvfb-run -a $S/host/electron-dist/electron --no-sandbox $S/social/probe/${2:-probe.mjs} 2>&1 | grep PROBE
rm -rf "$D"
