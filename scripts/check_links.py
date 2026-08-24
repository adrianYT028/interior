#!/usr/bin/env python3
"""Verify every local asset and page link referenced from the HTML actually exists."""
import os
import re
import sys
from urllib.parse import urlsplit

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = [f for f in os.listdir(ROOT) if f.endswith('.html')]
PATTERN = re.compile(r'(?:src|href)="([^"]+)"')

missing, checked = [], 0
for page in sorted(PAGES):
    text = open(os.path.join(ROOT, page)).read()
    for ref in PATTERN.findall(text):
        if ref.startswith(('http://', 'https://', 'mailto:', 'tel:', '#', 'data:')):
            continue
        path = urlsplit(ref).path
        if not path:
            continue
        checked += 1
        if not os.path.exists(os.path.join(ROOT, path)):
            missing.append(f'{page} -> {ref}')

# Panorama files referenced from the tour data.
tour_js = open(os.path.join(ROOT, 'assets/js/tour.js')).read()
for ref in re.findall(r"'(assets/img/[^']+)'", tour_js):
    checked += 1
    if not os.path.exists(os.path.join(ROOT, ref)):
        missing.append(f'assets/js/tour.js -> {ref}')

print(f'checked {checked} local references across {len(PAGES)} pages')
if missing:
    print('MISSING:')
    for m in missing:
        print('  ' + m)
    sys.exit(1)
print('all local references resolve')
