#!/usr/bin/env python3
"""Assemble dist/ — exactly the files that should go on a web server.

Leaves out node_modules/, src/, scripts/ and the tooling files, so nothing but
the site itself is ever published.

Run:  python3 scripts/build_dist.py    (or: npm run dist)
"""
import os
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')

FILES = ['robots.txt', 'sitemap.xml']
DIRS = ['assets']


def main() -> None:
    if os.path.isdir(DIST):
        shutil.rmtree(DIST)
    os.makedirs(DIST)

    pages = sorted(f for f in os.listdir(ROOT) if f.endswith('.html'))
    for name in pages + FILES:
        shutil.copy2(os.path.join(ROOT, name), os.path.join(DIST, name))

    for name in DIRS:
        shutil.copytree(os.path.join(ROOT, name), os.path.join(DIST, name))

    total = sum(
        os.path.getsize(os.path.join(base, f))
        for base, _, files in os.walk(DIST)
        for f in files
    )
    count = sum(len(files) for _, _, files in os.walk(DIST))
    print(f'dist/  {count} files, {total / 1_048_576:.1f} MB')
    print('pages: ' + ', '.join(pages))


if __name__ == '__main__':
    main()
