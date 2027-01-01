"""Finds the main colour of every university logo and saves it for the university cards.

Run after adding logos: python3 scripts/logo-colors.py   (needs Pillow)
"""
import colorsys, json, os
from collections import Counter
from PIL import Image

info = json.load(open('src/data/universityInfo.json'))
colors = {}
for name, entry in info.items():
    path = 'public' + (entry.get('logo') or '')
    if not entry.get('logo') or not os.path.exists(path) or path.endswith('.svg'):
        continue
    image = Image.open(path).convert('RGBA')
    image.thumbnail((96, 96))
    votes, sums = Counter(), {}
    for r, g, b, a in image.getdata():
        hue, light, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        # White paper, grey lines and black ink say nothing about a university's colour.
        if a < 128 or sat < 0.3 or not 0.12 < light < 0.85:
            continue
        key = int(hue * 18) % 18
        votes[key] += sat
        total = sums.setdefault(key, [0, 0, 0, 0])
        for i, value in enumerate((r, g, b, 1)):
            total[i] += value
    if not votes:
        continue
    r, g, b, n = sums[votes.most_common(1)[0][0]]
    hue, light, sat = colorsys.rgb_to_hls(r / n / 255, g / n / 255, b / n / 255)
    rgb = colorsys.hls_to_rgb(hue, min(max(light, 0.3), 0.46), max(sat, 0.5))
    colors[name] = '#%02x%02x%02x' % tuple(round(v * 255) for v in rgb)
json.dump(colors, open('src/data/logoColors.json', 'w'), indent=1, ensure_ascii=False)
print(len(colors), 'colours')
