from flask import Blueprint, jsonify, request

from database import get_session
from models import Image, Annotation, LabelCategory


export_bp = Blueprint("export", __name__)


@export_bp.route("/api/export/<int:image_id>", methods=["GET"])
def export(image_id: int):
    fmt = request.args.get("format", "json").lower()
    session = get_session()
    img = session.get(Image, image_id)
    if not img:
        session.close()
        return jsonify({"error": "image_not_found"}), 404

    annos = session.query(Annotation).filter(Annotation.image_id == image_id).all()
    labels = session.query(LabelCategory).order_by(LabelCategory.id.asc()).all()
    label_names = [l.name for l in labels]

    if fmt == "json":
        res = {
            "image": {
                "id": img.id,
                "filename": img.filename,
                "width": img.width,
                "height": img.height,
            },
            "annotations": [
                {
                    "id": a.id,
                    "label": a.label,
                    "bbox": [a.x, a.y, a.w, a.h],  # normalized
                    "points": a.points,
                    "source": a.source,
                    "confidence": a.confidence,
                }
                for a in annos
            ],
        }
        session.close()
        return jsonify(res)
    elif fmt == "yolo":
        lines = []
        for a in annos:
            x_center = a.x + a.w / 2
            y_center = a.y + a.h / 2
            ww = a.w
            hh = a.h
            cls = label_names.index(a.label) if a.label in label_names else 0
            lines.append(f"{cls} {x_center:.6f} {y_center:.6f} {ww:.6f} {hh:.6f}")
        session.close()
        return ("\n".join(lines), 200, {"Content-Type": "text/plain"})
    elif fmt == "coco":
        res = {
            "images": [
                {
                    "id": img.id,
                    "file_name": img.filename,
                    "width": img.width,
                    "height": img.height,
                }
            ],
            "annotations": [
                {
                    "id": a.id,
                    "image_id": img.id,
                    "category_id": (label_names.index(a.label) + 1) if a.label in label_names else 1,
                    # convert normalized to absolute pixel bbox [x, y, w, h]
                    "bbox": [
                        round(a.x * img.width, 2),
                        round(a.y * img.height, 2),
                        round(a.w * img.width, 2),
                        round(a.h * img.height, 2),
                    ],
                }
                for a in annos
            ],
            "categories": [
                {"id": i + 1, "name": name} for i, name in enumerate(label_names or ["object"])
            ],
        }
        session.close()
        return jsonify(res)
    else:
        session.close()
        return jsonify({"error": "unsupported_format"}), 400