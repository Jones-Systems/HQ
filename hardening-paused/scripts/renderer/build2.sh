#!/bin/bash
for t in dd dd333 ddfix2; do TREE=$t /home/user/hq-wt/renderer/node_modules/.bin/vite build --config /tmp/claude-0/s/438329747010/scratchpad/renderer/dd2-page/vite.config.mjs || exit 1; done
