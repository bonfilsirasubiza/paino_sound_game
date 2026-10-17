#!/usr/bin/env python3
"""check_release.py - fail the build if the repo ships unlicensed media.

Every bundled audio file must have an entry in songs/credits.json with an
approved license. Run with --selftest to prove the guard actually fails on an
unlicensed file and passes on the clean tree.

Exit code: 0 = ok, 1 = policy violation.
"""
import json
import os
import sys
import tempfile

AUDIO_EXTS = ('.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac', '.opus')
IMAGE_EXTS = ('.jpg', '.jpeg', '.png', '.webp', '.svg')
SKIP_DIRS = {'.git', 'node_modules', '.vscode', '__pycache__', 'screenshots'}

ALLOWED_LICENSES = {
    'original',           # synthesized / composed in-engine by this project
    'public-domain',
    'cc0',
    'cc-by-4.0',
    'cc-by-sa-4.0',
    'owned',              # work-for-hire / fully owned by the publisher
    'licensed',           # covered by a signed artist agreement on file
}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CREDITS = os.path.join(ROOT, 'songs', 'credits.json')


def load_credits():
    if not os.path.isfile(CREDITS):
        return {}
    with open(CREDITS, 'r', encoding='utf-8') as f:
        data = json.load(f)
    return {e.get('file', '').replace('\\', '/'): e for e in data.get('media', [])}


def scan(repo_root):
    found = []
    for base, dirs, files in os.walk(repo_root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            low = name.lower()
            if low.endswith(AUDIO_EXTS) or low.endswith(IMAGE_EXTS):
                rel = os.path.relpath(os.path.join(base, name), repo_root).replace('\\', '/')
                found.append(rel)
    return sorted(found)


def check(repo_root):
    media = scan(repo_root)
    credits = load_credits()
    problems = []
    for rel in media:
        entry = credits.get(rel)
        if entry is None:
            problems.append('UNLICENSED: %s (no entry in songs/credits.json)' % rel)
            continue
        lic = str(entry.get('license', '')).lower()
        if lic not in ALLOWED_LICENSES:
            problems.append('BAD LICENSE: %s -> "%s"' % (rel, entry.get('license')))
        if not entry.get('source'):
            problems.append('NO SOURCE: %s' % rel)
    return media, problems


def selftest():
    tmp = os.path.join(ROOT, 'songs', '_relcheck')
    os.makedirs(tmp, exist_ok=True)
    fake = os.path.join(tmp, 'unlicensed_probe.mp3')
    try:
        with open(fake, 'wb') as f:
            f.write(b'\x00' * 16)
        _, problems = check(ROOT)
        if not problems:
            print('SELFTEST FAIL: guard did not flag the unlicensed probe')
            return 1
        print('SELFTEST ok: guard flagged probe -> %s' % problems[0])
    finally:
        try:
            os.remove(fake)
            os.rmdir(tmp)
        except OSError:
            pass
    _, problems2 = check(ROOT)
    if problems2:
        print('SELFTEST FAIL: clean tree still reports problems: %s' % problems2)
        return 1
    print('SELFTEST ok: clean tree passes')
    return 0


def main():
    if '--selftest' in sys.argv:
        return selftest()
    media, problems = check(ROOT)
    print('check_release: scanned %d media file(s)' % len(media))
    if problems:
        for p in problems:
            print('  FAIL ' + p)
        print('check_release: %d problem(s)' % len(problems))
        return 1
    print('check_release: OK - all media licensed or none bundled')
    return 0


if __name__ == '__main__':
    sys.exit(main())
