#!/bin/sh
# Runs a command while holding the shared HQ check lock (nonblocking flock, released by the kernel
# on exit). If the lock is busy this exits 75 without waiting: do other work and retry later.
set -eu
# The lock file is configured externally; no host path is recorded in this source.
LOCK="${HQ_CHECK_LOCK:?set HQ_CHECK_LOCK to the shared check lock file}"
exec flock -n -E 75 "$LOCK" env HQ_CHECK_LOCK_HELD=1 "$@"
