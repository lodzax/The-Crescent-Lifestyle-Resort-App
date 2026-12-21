#!/usr/bin/env python3
"""Copies the raw screenshots into the guide's images folder as 256-colour PNGs, about a quarter of the size.

Usage: optimize-images.py <raw screenshots folder> <images folder>
"""
import glob
import os
import sys

from PIL import Image, features


def main(src: str, out: str) -> None:
    # libimagequant gives the cleanest result; Pillow builds without it fall back to its own quantizer
    method = Image.Quantize.LIBIMAGEQUANT if features.check('libimagequant') else Image.Quantize.FASTOCTREE
    os.makedirs(out, exist_ok=True)
    total = 0
    files = sorted(glob.glob(os.path.join(src, '*.png')))
    for path in files:
        target = os.path.join(out, os.path.basename(path))
        image = Image.open(path).convert('RGB')
        image.quantize(colors=256, method=method, dither=Image.Dither.FLOYDSTEINBERG).save(target, optimize=True)
        total += os.path.getsize(target)
    print(f'{len(files)} screenshots, {total // 1024} KB in all')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
