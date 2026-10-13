#!/usr/bin/env python3
import json
import os
import re
import sys

EXTS = ('.mp3', '.wav', '.ogg', '.m4a', '.flac')

def clean_name(name):
    name = os.path.splitext(name)[0]
    name = re.sub(r'[_-]+', ' ', name)
    name = re.sub(r'\s+', ' ', name)
    return name.strip()

def guess_artist_title(name):
    c = clean_name(name)
    if '-' in c:
        parts = c.split('-', 1)
        artist = parts[0].strip()
        title = parts[1].strip()
    else:
        artist = ''
        title = c
    return artist, title

def main():
    base = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'songs', 'rwanda')
    idx = {'songs': []}
    if not os.path.isdir(base):
        with open('songs/index.json', 'w', encoding='utf-8') as f:
            json.dump(idx, f, indent=2)
        return
    for fname in sorted(os.listdir(base)):
        if fname.lower().endswith(EXTS):
            path = os.path.join('rwanda', fname)
            artist, title = guess_artist_title(fname)
            idx['songs'].append({
                'id': fname,
                'title': title or fname,
                'artist': artist or 'Unknown',
                'genre': 'Other',
                'bpm': 120,
                'path': path,
                'ext': os.path.splitext(fname)[1][1:].lower()
            })
    with open('songs/index.json', 'w', encoding='utf-8') as f:
        json.dump(idx, f, indent=2)

if __name__ == '__main__':
    main()
