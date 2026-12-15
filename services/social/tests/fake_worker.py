"""Test-only stand-in for ``social_service.worker``, so run lifecycles never depend on the analyzers.

It is started exactly like the real worker (``<python> <this file> <run_dir>``) and behaves as the run's
``input`` says: ``{"mode": "ok" | "fail" | "sleep" | "block" | "size" | "crash" | ...}``. It never imports
``social_service``; it is plain files, time and exit codes.
"""

import json
import os
import sys


def write(run_dir, text):
    with open(os.path.join(run_dir, 'result.json'), 'w', encoding='utf-8') as stream:
        stream.write(text)


def main():
    run_dir = sys.argv[1]
    with open(os.path.join(run_dir, 'input.json'), encoding='utf-8') as stream:
        payload = json.load(stream)
    tool, data = payload['tool'], payload['input']
    mode = data.get('mode', 'ok')
    pid_tmp = os.path.join(run_dir, 'pid.tmp')
    with open(pid_tmp, 'w', encoding='utf-8') as stream:
        stream.write(str(os.getpid()))
    os.replace(pid_tmp, os.path.join(run_dir, 'pid'))
    if mode == 'ok':
        write(run_dir, json.dumps({'ok': True, 'result': {'tool': tool, 'echo': data}}))
    elif mode == 'fail':
        write(run_dir, json.dumps({'ok': False, 'error': data.get('message', 'Synthetic failure')}))
    elif mode == 'long_error':
        write(run_dir, json.dumps({'ok': False, 'error': 'e' * 5000}))
    elif mode == 'sleep':
        import time

        time.sleep(data.get('seconds', 30))
        write(run_dir, json.dumps({'ok': True, 'result': {}}))
    elif mode == 'late':
        import time

        write(run_dir, json.dumps({'ok': True, 'result': {'late': True}}))
        time.sleep(data.get('seconds', 30))
    elif mode == 'block':
        import time

        with open(os.path.join(run_dir, 'started'), 'w', encoding='utf-8') as stream:
            stream.write('1')
        gate = data['gate']
        deadline = time.monotonic() + 30
        while not os.path.exists(gate) and time.monotonic() < deadline:
            time.sleep(0.002)
        write(run_dir, json.dumps({'ok': True, 'result': {'released': os.path.exists(gate)}}))
    elif mode == 'size':
        prefix, suffix = '{"ok":true,"result":{"pad":"', '"}}'
        write(run_dir, prefix + 'x' * (data['bytes'] - len(prefix) - len(suffix)) + suffix)
    elif mode == 'crash':
        sys.exit(3)
    elif mode == 'killed':
        import signal

        os.kill(os.getpid(), signal.SIGKILL)
    elif mode == 'noresult':
        pass
    elif mode == 'garbage':
        write(run_dir, 'this is not json')
    elif mode == 'nonenvelope':
        write(run_dir, json.dumps([1, 2, 3]))
    elif mode == 'nan':
        write(run_dir, '{"ok": true, "result": NaN}')
    elif mode == 'environment':
        write(run_dir, json.dumps({'ok': True, 'result': {
            'env': dict(os.environ), 'cwd': os.getcwd(), 'argv': sys.argv, 'stdin': sys.stdin.read(),
            'new_session': os.getsid(0) == os.getpid()}}))
    else:
        raise SystemExit(f'unknown mode {mode}')


if __name__ == '__main__':
    main()
