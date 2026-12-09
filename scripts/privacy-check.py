#!/usr/bin/env python3
"""Privacy check for the public mirror.

Scans a directory (the files that are about to be published) and fails if it finds
- files or folders that must stay private (internal notes, assistant settings, env files),
- real-looking IPv4 addresses (documentation ranges 192.0.2.x, 198.51.100.x, 203.0.113.x are fine),
- MAC addresses (the documentation-style prefix aa:bb:cc is fine),
- e-mail addresses (GitHub noreply and example.com/org are fine),
- access tokens and private keys,
- any term from the environment variable PRIVATE_TERMS (one per line or comma-separated,
  case-insensitive) – names, Wi-Fi names, entity IDs that must not leave the private repo.

Images cannot be checked automatically; they are listed so a human can look at them.

Usage: PRIVATE_TERMS="..." python3 scripts/privacy-check.py <dir>
"""
import os
import re
import sys

FORBIDDEN_PATHS = ('docs/', 'CLAUDE.md', '.claude/', '.env')
IMAGE_EXT = ('.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg')

IPV4 = re.compile(r'(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\d.])')
IP_OK = ('192.0.2.', '198.51.100.', '203.0.113.', '0.0.0.0', '127.0.0.1', '255.255.255.')
MAC = re.compile(r'(?<![0-9A-Fa-f:])(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}(?![0-9A-Fa-f:])')
MAC_OK = ('aa:bb:cc', 'aa-bb-cc', '00:00:00:00:00:00')
EMAIL = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}')
EMAIL_OK = ('@users.noreply.github.com', '@example.com', '@example.org', 'git@github.com')
SECRET = re.compile(r'(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gh[ousr]_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)')


def private_terms():
    raw = os.environ.get('PRIVATE_TERMS', '')
    return [t.strip().lower() for t in re.split(r'[\n,]', raw) if len(t.strip()) >= 3]


def main(root):
    terms = private_terms()
    problems, images = [], []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in ('.git', 'node_modules')]
        for name in filenames:
            path = os.path.join(dirpath, name)
            rel = os.path.relpath(path, root).replace(os.sep, '/')
            if any(rel == p or rel.startswith(p) or rel.endswith('/' + p) for p in FORBIDDEN_PATHS):
                problems.append(f'{rel}: must not be published')
                continue
            for t in terms:
                if t in rel.lower():
                    problems.append(f'{rel}: file name contains a private term')
            if rel.lower().endswith(IMAGE_EXT):
                images.append(rel)
                continue
            try:
                with open(path, encoding='utf-8') as f:
                    lines = f.read().split('\n')
            except (UnicodeDecodeError, OSError):
                continue
            for i, line in enumerate(lines, 1):
                where = f'{rel}:{i}'
                for m in IPV4.finditer(line):
                    if all(int(o) <= 255 for o in m.groups()) and not m.group(0).startswith(IP_OK):
                        problems.append(f'{where}: IP address {m.group(0)}')
                for m in MAC.finditer(line):
                    if not m.group(0).lower().startswith(MAC_OK):
                        problems.append(f'{where}: MAC address {m.group(0)}')
                for m in EMAIL.finditer(line):
                    if not m.group(0).lower().endswith(EMAIL_OK):
                        problems.append(f'{where}: e-mail address {m.group(0)}')
                if SECRET.search(line):
                    problems.append(f'{where}: looks like a token or private key')
                low = line.lower()
                for t in terms:
                    if t in low:
                        problems.append(f'{where}: private term #{terms.index(t) + 1}')

    print(f'Checked {root}: {len(terms)} private terms, {len(images)} images.')
    if images:
        print('Images (check by eye – no IPs, passwords, QR codes, names):')
        for img in sorted(images):
            print(f'  {img}')
    if problems:
        print(f'\n{len(problems)} problem(s):')
        for p in problems:
            print(f'  {p}')
        return 1
    print('No problems found.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else '.'))
