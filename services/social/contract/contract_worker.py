"""Deterministic stand-in for ``social_service.worker`` used only while capturing the golden exchanges.

The exchanges pin the wire contract, so they must not depend on the analyzers. This worker reads the run's
``input.json`` like the real one and answers with a fixed envelope: ``{"fail": true}`` input fails with a fixed
message, anything else succeeds with an echo. It imports nothing from ``social_service``.
"""

import json
import os
import sys


def main():
    run_dir = sys.argv[1]
    with open(os.path.join(run_dir, 'input.json'), encoding='utf-8') as stream:
        payload = json.load(stream)
    if payload['input'].get('fail'):
        envelope = {'ok': False, 'error': 'Synthetic contract failure'}
    else:
        envelope = {'ok': True, 'result': {'worker': 'contract', 'tool': payload['tool'], 'echo': payload['input']}}
    with open(os.path.join(run_dir, 'result.json'), 'w', encoding='utf-8') as stream:
        json.dump(envelope, stream)


if __name__ == '__main__':
    main()
