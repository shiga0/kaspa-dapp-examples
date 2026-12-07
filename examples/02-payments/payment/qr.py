"""Encode the public payment request as SVG without Pillow."""
import sys

import qrcode
from qrcode.image.svg import SvgPathImage

image = qrcode.make(sys.stdin.read(), image_factory=SvgPathImage)
sys.stdout.buffer.write(image.to_string())
