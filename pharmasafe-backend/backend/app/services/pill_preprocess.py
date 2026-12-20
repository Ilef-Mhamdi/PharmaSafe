"""
Pill image preprocessing (cahier 6.1): deterministic image operations, no model.

- `crop_rxnav_layout`: the C3PI reference images use the RxNav layout (a millimetre ruler on the left and at the
  bottom, a caption bar with the drug name). Only the photo area is kept, so the vector never "reads" the caption.
- `localize_pill`: finds the pill(s) in a photo and crops a square around them, so a small pill in a large photo
  fills the model's input. Background colour is estimated from the border; pixels far from it (Lab colour
  distance) or on strong edges are foreground. Components touching the border (table edges, paper corners) and
  specks are ignored. If nothing convincing is found the whole image is kept and `localized` is False.

Everything here is a deterministic rule. Nothing identifies a pill.
"""
from dataclasses import dataclass

import cv2
import numpy as np
from PIL import Image

# RxNav layout, measured on the 1024 x 896 images: ruler about 60 px wide on the left, bottom ruler and caption
# from about y = 712. Kept as fractions so a resized copy is cropped the same way.
RXNAV_LEFT = 62 / 1024
RXNAV_BOTTOM = 712 / 896
RXNAV_ASPECT = 1024 / 896

WORK_SIDE = 512  # the mask is computed on a reduced copy
BORDER = 0.04  # fraction of the side used to estimate the background colour
MIN_COMPONENT = 0.0005  # of the image area: smaller components are specks
KEEP_RELATIVE = 0.10  # components smaller than 10 % of the largest one are dropped
PAD = 0.15  # margin added around the pill box, fraction of the box side
MAX_BOX = 0.90  # a "pill" covering more than 90 % of the image means the mask failed


@dataclass
class Localized:
    image: Image.Image
    localized: bool
    box: tuple[int, int, int, int] | None  # (left, top, right, bottom) in the input image


def is_rxnav_layout(image: Image.Image) -> bool:
    return abs(image.width / image.height - RXNAV_ASPECT) < 0.01


def crop_rxnav_layout(image: Image.Image) -> Image.Image:
    w, h = image.size
    return image.crop((round(w * RXNAV_LEFT), 0, w, round(h * RXNAV_BOTTOM)))


def foreground_mask(rgb: np.ndarray) -> np.ndarray:
    """uint8 mask (255 = foreground) for an RGB array."""
    h, w = rgb.shape[:2]
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    b = max(2, round(min(h, w) * BORDER))
    border = np.concatenate([lab[:b].reshape(-1, 3), lab[-b:].reshape(-1, 3),
                             lab[:, :b].reshape(-1, 3), lab[:, -b:].reshape(-1, 3)])
    background = np.median(border, axis=0)
    distance = np.linalg.norm(lab - background, axis=2)

    gray = cv2.GaussianBlur(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), (5, 5), 0)
    edges = cv2.magnitude(cv2.Sobel(gray, cv2.CV_32F, 1, 0), cv2.Sobel(gray, cv2.CV_32F, 0, 1))
    edges = cv2.GaussianBlur(edges, (9, 9), 0)

    def unit(x: np.ndarray) -> np.ndarray:
        top = np.percentile(x, 99.5)
        return np.clip(x / top, 0, 1) if top > 0 else np.zeros_like(x)

    score = (255 * np.maximum(unit(distance), unit(edges))).astype(np.uint8)
    _, mask = cv2.threshold(score, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=2)
    # Fill holes, so an imprint or a split line does not cut the pill in pieces.
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    filled = np.zeros_like(mask)
    cv2.drawContours(filled, contours, -1, 255, thickness=cv2.FILLED)
    return filled


def pill_box(mask: np.ndarray) -> tuple[int, int, int, int] | None:
    """Box (left, top, right, bottom) around the kept components, or None."""
    h, w = mask.shape
    n, _, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    candidates = []
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        touches_border = x == 0 or y == 0 or x + bw >= w or y + bh >= h
        if touches_border or area < MIN_COMPONENT * h * w:
            continue
        candidates.append((area, x, y, x + bw, y + bh))
    if not candidates:
        return None
    largest = max(c[0] for c in candidates)
    kept = [c for c in candidates if c[0] >= KEEP_RELATIVE * largest]
    left, top = min(c[1] for c in kept), min(c[2] for c in kept)
    right, bottom = max(c[3] for c in kept), max(c[4] for c in kept)
    if (right - left) * (bottom - top) > MAX_BOX * h * w:
        return None
    return left, top, right, bottom


def localize_pill(image: Image.Image) -> Localized:
    rgb_image = image.convert("RGB")
    small = rgb_image.copy()
    small.thumbnail((WORK_SIDE, WORK_SIDE))
    box = pill_box(foreground_mask(np.asarray(small)))
    if box is None:
        return Localized(rgb_image, False, None)

    scale = rgb_image.width / small.width
    left, top, right, bottom = (v * scale for v in box)
    side = max(right - left, bottom - top) * (1 + 2 * PAD)
    cx, cy = (left + right) / 2, (top + bottom) / 2
    # A square crop centred on the pill, shifted (not cut) to stay inside the photo whenever the photo is
    # large enough, so no black padding is added.
    side = min(side, max(rgb_image.width, rgb_image.height))
    x0 = min(max(0, cx - side / 2), max(0, rgb_image.width - side))
    y0 = min(max(0, cy - side / 2), max(0, rgb_image.height - side))
    crop_box = tuple(round(v) for v in (x0, y0, min(rgb_image.width, x0 + side), min(rgb_image.height, y0 + side)))
    return Localized(rgb_image.crop(crop_box), True, crop_box)


def prepare_reference(image: Image.Image) -> Localized:
    """Reference image: drop the RxNav ruler and caption first, then localise."""
    image = image.convert("RGB")
    if is_rxnav_layout(image):
        image = crop_rxnav_layout(image)
    return localize_pill(image)


def prepare_query(image: Image.Image) -> Localized:
    return localize_pill(image)
FACE_MIN_AREA = 0.01  # a face covers at least 1 % of the (ruler-cropped) image
FACE_KEEP_RELATIVE = 0.15  # components smaller than 15 % of the largest are not faces (ruler digits, specks)
FACE_PAD = 0.04  # margin around a face; small, so the neighbouring face does not leak into the crop
FACE_SEED = 0.6  # touching faces are separated at the necks of the distance transform (60 % of its maximum)
MAX_FACES = 2  # a reference photo shows the two sides of the pill


def square_crop(image: Image.Image, box, pad: float = PAD) -> Image.Image:
    """Square crop centred on `box` (left, top, right, bottom), shifted to stay inside the image."""
    left, top, right, bottom = box
    side = max(right - left, bottom - top) * (1 + 2 * pad)
    cx, cy = (left + right) / 2, (top + bottom) / 2
    side = min(side, max(image.width, image.height))
    x0 = min(max(0, cx - side / 2), max(0, image.width - side))
    y0 = min(max(0, cy - side / 2), max(0, image.height - side))
    return image.crop(tuple(round(v) for v in (x0, y0, min(image.width, x0 + side), min(image.height, y0 + side))))


def separate_touching(blob: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Boxes of the two pills of a blob in which they touch, or [] when the blob looks like one pill.

    The necks between touching pills are thin: thresholding the distance transform at FACE_SEED of its maximum
    leaves one seed per pill. Each blob pixel then goes to the nearest seed centre.
    """
    mask = blob.astype(np.uint8)
    dist = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
    n, labels, stats, centroids = cv2.connectedComponentsWithStats((dist >= FACE_SEED * dist.max()).astype(np.uint8))
    seeds = sorted(((stats[i][4], i) for i in range(1, n)), reverse=True)[:MAX_FACES]
    if len(seeds) < 2 or seeds[1][0] < 0.2 * seeds[0][0]:
        return []
    centres = np.array([centroids[i] for _, i in seeds])
    ys, xs = np.nonzero(mask)
    owner = np.argmin(((np.stack([xs, ys], axis=1)[:, None, :] - centres[None]) ** 2).sum(axis=2), axis=1)
    return [(int(xs[owner == k].min()), int(ys[owner == k].min()), int(xs[owner == k].max()) + 1,
             int(ys[owner == k].max()) + 1) for k in range(2)]


def split_faces(image: Image.Image) -> list[Image.Image]:
    """Reference image: one square crop per visible pill face (at most two, largest first).

    Unlike `localize_pill`, components touching the image border are kept (the pills of a reference photo may
    touch the edge of the photo area). The ruler ticks are thin and removed by the mask's morphological opening;
    the ruler digits are small and fall under FACE_MIN_AREA. Two faces that touch form one component and are
    separated with `separate_touching`. If no convincing face is found, or a single "face" covers almost the whole
    image, the ruler-cropped image is returned as the only view.
    """
    image = image.convert("RGB")
    if is_rxnav_layout(image):
        image = crop_rxnav_layout(image)
    small = image.copy()
    small.thumbnail((WORK_SIDE, WORK_SIDE))
    mask = foreground_mask(np.asarray(small))
    h, w = mask.shape
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    parts = [(int(a), int(x), int(y), int(x + bw), int(y + bh), i)
             for i, (x, y, bw, bh, a) in ((i, stats[i]) for i in range(1, n)) if a >= FACE_MIN_AREA * h * w]
    if not parts:
        return [image]
    parts.sort(reverse=True)
    largest = parts[0][0]
    parts = [p for p in parts if p[0] >= FACE_KEEP_RELATIVE * largest][:MAX_FACES]
    boxes = [p[1:5] for p in parts]
    if len(parts) == 1:
        # One blob: either one pill or two pills that touch.
        x0, y0, x1, y1 = boxes[0]
        halves = separate_touching(labels[y0:y1, x0:x1] == parts[0][5])
        if halves:
            boxes = [(x0 + a, y0 + b, x0 + c, y0 + d) for a, b, c, d in halves]
    left, top = min(b[0] for b in boxes), min(b[1] for b in boxes)
    right, bottom = max(b[2] for b in boxes), max(b[3] for b in boxes)
    if len(boxes) == 1 and (right - left) * (bottom - top) > MAX_BOX * h * w:
        return [image]
    scale = image.width / small.width
    return [square_crop(image, tuple(v * scale for v in b), FACE_PAD) for b in boxes]