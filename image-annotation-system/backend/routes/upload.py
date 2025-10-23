import os
from flask import Blueprint, request, jsonify
from werkzeug.utils import secure_filename

from database import get_session
from models import Image
from .utils import compute_md5, get_image_info, allowed_file


upload_bp = Blueprint("upload", __name__)


@upload_bp.route("/api/images", methods=["GET"])
def list_images():
    session = get_session()
    images = session.query(Image).order_by(Image.uploaded_at.desc()).all()
    data = [
        {
            "id": img.id,
            "filename": img.filename,
            "url": f"/images/{img.filename}",
            "width": img.width,
            "height": img.height,
            "uploaded_at": img.uploaded_at.isoformat(),
            # 新增：分类字段
            "category": img.category,
            "category_confidence": img.category_confidence,
        }
        for img in images
    ]
    session.close()
    return jsonify({"images": data})


@upload_bp.route("/api/image/<int:image_id>", methods=["GET"])
def get_image(image_id: int):
    session = get_session()
    img = session.get(Image, image_id)
    if not img:
        session.close()
        return jsonify({"error": "image_not_found"}), 404
    data = {
        "id": img.id,
        "filename": img.filename,
        "url": f"/images/{img.filename}",
        "width": img.width,
        "height": img.height,
        "uploaded_at": img.uploaded_at.isoformat(),
        # 新增：分类字段
        "category": img.category,
        "category_confidence": img.category_confidence,
    }
    session.close()
    return jsonify({"image": data})


# 新增：更新图像分类（用户修正AI分类结果）
@upload_bp.route("/api/image/<int:image_id>/category", methods=["PUT"])
def update_image_category(image_id: int):
    session = get_session()
    img = session.get(Image, image_id)
    if not img:
        session.close()
        return jsonify({"error": "image_not_found"}), 404
    payload = request.get_json() or {}
    cat = payload.get("category")
    conf = payload.get("confidence")
    if cat is None:
        session.close()
        return jsonify({"error": "invalid_category"}), 400
    img.category = str(cat)
    if conf is not None:
        try:
            img.category_confidence = float(conf)
        except Exception:
            pass
    session.commit()
    res = {
        "id": img.id,
        "category": img.category,
        "category_confidence": img.category_confidence,
    }
    session.close()
    return jsonify({"updated": res})


@upload_bp.route("/api/upload", methods=["POST"])
def upload():
    session = get_session()
    saved = []
    files = []

    if "file" in request.files:
        files = [request.files["file"]]
    elif "files[]" in request.files:
        files = request.files.getlist("files[]")

    if not files:
        return jsonify({"error": "no_files"}), 400

    images_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "static", "images"))
    os.makedirs(images_dir, exist_ok=True)

    for file_storage in files:
        filename = secure_filename(file_storage.filename)
        if not filename or not allowed_file(filename):
            continue
        dest_path = os.path.join(images_dir, filename)
        file_storage.save(dest_path)

        md5 = compute_md5(dest_path)
        width, height = get_image_info(dest_path)

        existing = session.query(Image).filter_by(md5=md5).first()
        if existing:
            saved.append(
                {
                    "id": existing.id,
                    "filename": existing.filename,
                    "url": f"/images/{existing.filename}",
                    "width": existing.width,
                    "height": existing.height,
                    # 新增：分类字段
                    "category": existing.category,
                    "category_confidence": existing.category_confidence,
                }
            )
            continue

        img = Image(filename=filename, md5=md5, width=width, height=height)
        session.add(img)
        session.commit()
        saved.append(
            {
                "id": img.id,
                "filename": img.filename,
                "url": f"/images/{img.filename}",
                "width": img.width,
                "height": img.height,
                # 新增：分类字段
                "category": img.category,
                "category_confidence": img.category_confidence,
            }
        )

    session.close()
    if not saved:
        return jsonify({"error": "no_valid_files"}), 400
    return jsonify({"saved": saved})