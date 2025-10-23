import hashlib
import os
from PIL import Image as PILImage


def compute_md5(file_path: str, chunk_size: int = 8192) -> str:
    md5 = hashlib.md5()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(chunk_size), b""):
            md5.update(chunk)
    return md5.hexdigest()


def get_image_info(file_path: str):
    with PILImage.open(file_path) as im:
        return im.width, im.height


def allowed_file(filename: str) -> bool:
    allowed = {"png", "jpg", "jpeg", "bmp", "gif"}
    ext = os.path.splitext(filename)[1].lower().strip(".")
    return ext in allowed