import io
import os

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from PIL import Image, ImageChops, ImageDraw, ImageOps

MAX_STAMP_ANALYSIS_DIMENSION = 1600
MAX_STAMP_OUTPUT_DIMENSION = 512


def _build_ink_alpha_mask(rgba_image):
    """Build an alpha mask isolating colored or dark stamp ink from light paper backgrounds."""
    red, green, blue, orig_alpha = rgba_image.split()

    channel_max = ImageChops.lighter(ImageChops.lighter(red, green), blue)
    channel_min = ImageChops.darker(ImageChops.darker(red, green), blue)
    chroma = ImageChops.subtract(channel_max, channel_min)
    darkness = ImageOps.invert(channel_max)

    # Colored ink ramp (captures red/blue stamp ink cleanly while ignoring white/gray paper)
    color_alpha = chroma.point(
        lambda c: 0 if c <= 24 else (255 if c >= 60 else int((c - 24) * 255 / 36))
    )

    # Dark neutral ink ramp (supports dark/black stamps while suppressing paper shadows)
    dark_alpha = darkness.point(
        lambda d: 0 if d <= 135 else (255 if d >= 175 else int((d - 135) * 255 / 40))
    )

    ink_alpha = ImageChops.lighter(color_alpha, dark_alpha)
    return ImageChops.darker(orig_alpha, ink_alpha)


def _apply_circular_alpha_mask(square_image):
    """Clip a square RGBA stamp image to an anti-aliased inscribed circle."""
    side = square_image.width
    scale = 4 if side <= 512 else 2
    hi_side = side * scale

    mask_hi = Image.new('L', (hi_side, hi_side), 0)
    draw = ImageDraw.Draw(mask_hi)
    draw.ellipse([0, 0, hi_side - 1, hi_side - 1], fill=255)
    circle_mask = mask_hi.resize((side, side), Image.Resampling.LANCZOS)

    clipped_alpha = ImageChops.darker(square_image.getchannel('A'), circle_mask)
    square_image.putalpha(clipped_alpha)
    return square_image


def process_circular_stamp_image(image_file):
    """Strip paper/background margins and clip an uploaded stamp to a transparent circular PNG."""
    if hasattr(image_file, 'seek'):
        image_file.seek(0)

    try:
        with Image.open(image_file) as opened:
            rgba = ImageOps.exif_transpose(opened).convert('RGBA')
    except Exception as exc:
        raise ValidationError({'image': ['ບໍ່ສາມາດອ່ານໄຟລ໌ຮູບຕາປະທັບໄດ້']}) from exc
    finally:
        if hasattr(image_file, 'seek'):
            image_file.seek(0)

    if max(rgba.size) > MAX_STAMP_ANALYSIS_DIMENSION:
        rgba.thumbnail(
            (MAX_STAMP_ANALYSIS_DIMENSION, MAX_STAMP_ANALYSIS_DIMENSION),
            Image.Resampling.LANCZOS,
        )

    final_alpha = _build_ink_alpha_mask(rgba)
    bbox_mask = final_alpha.point(lambda a: 255 if a >= 32 else 0)
    bbox = bbox_mask.getbbox()
    if bbox is None:
        raise ValidationError(
            {'image': ['ບໍ່ພົບຮູບຕາປະທັບໃນໄຟລ໌ທີ່ອັບໂຫຼດ ກະລຸນາເລືອກຮູບຕາປະທັບທີ່ຊັດເຈນ']}
        )

    left, top, right, bottom = bbox
    ink_width = right - left
    ink_height = bottom - top
    if ink_width < 2 or ink_height < 2:
        raise ValidationError(
            {'image': ['ບໍ່ພົບຮູບຕາປະທັບໃນໄຟລ໌ທີ່ອັບໂຫຼດ ກະລຸນາເລືອກຮູບຕາປະທັບທີ່ຊັດເຈນ']}
        )

    rgba.putalpha(final_alpha)
    cropped = rgba.crop(bbox)

    raw_side = max(ink_width, ink_height)
    pad = max(2, int(round(raw_side * 0.03))) if raw_side >= 32 else 0
    side = raw_side + 2 * pad

    square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    offset_x = (side - ink_width) // 2
    offset_y = (side - ink_height) // 2
    square.paste(cropped, (offset_x, offset_y), cropped)

    circular = _apply_circular_alpha_mask(square)
    if circular.width > MAX_STAMP_OUTPUT_DIMENSION:
        circular = circular.resize(
            (MAX_STAMP_OUTPUT_DIMENSION, MAX_STAMP_OUTPUT_DIMENSION),
            Image.Resampling.LANCZOS,
        )

    output = io.BytesIO()
    circular.save(output, format='PNG', optimize=True)

    original_name = os.path.basename(getattr(image_file, 'name', '') or 'stamp.png')
    stem, _ = os.path.splitext(original_name)
    safe_stem = stem or 'stamp'
    return ContentFile(output.getvalue(), name=f'{safe_stem}.png')
