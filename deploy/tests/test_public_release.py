"""The release gate checks what will be published, even after a working-copy edit."""
import os
from pathlib import Path
import subprocess
import sys


def test_staged_privacy_and_redaction(tmp_path):
    scan = Path(__file__).resolve().parents[1] / 'check_public_release.py'
    config = tmp_path / 'settings.py'
    env = os.environ.copy()
    for key in ('GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE'):
        env.pop(key, None)

    def run(*command):
        return subprocess.run(command, cwd=tmp_path, env=env, text=True, capture_output=True)

    assert run('git', 'init', '-q').returncode == 0
    private = 'fixture-person' + '@' + 'CookCredit.com'
    home = 'C:' + '/Users/' + 'fixture-user/project'
    config.write_text(private + '\n' + home + '\n')
    assert run('git', 'add', '--', config.name).returncode == 0
    config.write_text('support = "connectwithus@cookcredit.com"\n')
    result = run(sys.executable, str(scan))
    assert result.returncode == 1
    assert 'settings.py:1: private mailbox' in result.stdout
    assert 'settings.py:2: local home directory' in result.stdout
    assert private not in result.stdout and 'fixture-user' not in result.stdout
    assert run('git', 'add', '--', config.name).returncode == 0
    assert run(sys.executable, str(scan)).returncode == 0
