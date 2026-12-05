"""Check the staged release snapshot. Diagnostics omit matched values."""
import argparse
from pathlib import PurePosixPath
import re
import subprocess
import sys


PUBLIC_MAILBOXES = {b'connectwithus', b'info', b'noreply', b'no-replys'}
MAILBOX = re.compile(
    rb'([a-z0-9_.+%-]+)@(cookcredit\.com|gmail\.com|googlemail\.com|outlook\.com|'
    rb'hotmail\.com|icloud\.com|yahoo\.com|protonmail\.com)(?![a-z0-9-])', re.I)
HOME = re.compile(rb'(?:(?i:[a-z]:[\\/]+users[\\/]+)|(?<![\w./])/(?:Users|home)/)[\w.-]+')
PUBLIC_IMAGE_TYPES = {'.png', '.jpg', '.jpeg', '.webp', '.ico', '.mp4', '.webm', '.woff', '.woff2'}


def private_path(path):
    name = path.name.casefold()
    return (name in {'.env', 'secrets.env', 'serviceaccountkey.json', 'firebase-credentials.json'}
            or (name.startswith('.env.') and not name.endswith('.example'))
            or path.suffix.lower() in {'.env', '.pem', '.p12', '.key', '.exe', '.zip', '.bak'}
            or any(part.lower() in {'evidence', '.vite-preview-cache'} for part in path.parts))


def findings(data):
    for number, line in enumerate(data.splitlines(), 1):
        for local, domain in MAILBOX.findall(line.lower()):
            if domain != b'cookcredit.com' or local not in PUBLIC_MAILBOXES:
                yield number, 'private mailbox'
                break
        # The Home landing page serves these two public assets under its own web route.
        path_text = re.sub(rb'''/home/(?:style\.css(?=\?)|cooking-visit-(?:[a-f0-9]{12}\.jpg(?=["'])|(?='\+photoHash)))''', b'', line)
        if HOME.search(path_text):
            yield number, 'local home directory'


def check(commit=None):
    failures = 0
    if commit:
        if not re.fullmatch(r'[0-9a-f]{40}|[0-9a-f]{64}', commit):
            raise ValueError('Expected a full Git object ID')
        command = ['git', 'ls-tree', '-rz', '--format=%(objectmode) %(objectname) 0%x09%(path)', commit]
        message = subprocess.check_output(['git', 'show', '-s', '--format=%ae%n%ce%n%B', commit])
        if any(findings(message)):
            print('Private data in outgoing commit metadata (value omitted)')
            failures += 1
    else:
        command = ['git', 'ls-files', '--stage', '--full-name', '-z']
    entries = subprocess.check_output(command).split(b'\0')
    with subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as blobs:
        for entry in filter(None, entries):
            metadata, name = entry.split(b'\t', 1)
            mode, oid, stage = metadata.split()
            path = PurePosixPath(name.decode('utf-8', errors='backslashreplace'))
            if any(findings(name)):
                print('Private data in a tracked filename (name omitted)')
                failures += 1
                continue
            if stage != b'0' or mode not in (b'100644', b'100755') or private_path(path):
                print(f'{path!s}: excluded release file or unresolved index entry')
                failures += 1
                continue
            blobs.stdin.write(oid + b'\n')
            blobs.stdin.flush()
            _, kind, size = blobs.stdout.readline().split()
            if kind != b'blob':
                raise ValueError('Expected a tracked file')
            data = blobs.stdout.read(int(size))
            if blobs.stdout.read(1) != b'\n':
                raise ValueError('Invalid Git object response')
            if b'\0' in data[:8192]:
                if path.suffix.lower() not in PUBLIC_IMAGE_TYPES:
                    print(f'{path!s}: unexpected binary')
                    failures += 1
                # Media metadata can include creator mailboxes or export paths.
                lowered = data.lower()
                if any(key in lowered for key in (b'/users/', b'/home/', b'\\users\\', b'@cookcredit.',
                                                   b'@gmail.', b'@googlemail.', b'@outlook.', b'@hotmail.',
                                                   b'@icloud.', b'@yahoo.', b'@protonmail.')):
                    for _, rule in findings(data):
                        print(f'{path!s}: {rule} in binary data')
                        failures += 1
                continue
            for number, rule in findings(data):
                print(f'{path!s}:{number}: {rule}')
                failures += 1
        blobs.stdin.close()
    if blobs.returncode:
        raise RuntimeError('Git object scan failed')
    if not failures:
        print('Public release privacy check passed.')
    return int(bool(failures))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--commit', help='check a committed snapshot instead of the staged index')
    sys.exit(check(parser.parse_args().commit))
