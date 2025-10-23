from flask import Blueprint, request, jsonify

from database import get_session
from models import Annotation, Image


annotate_bp = Blueprint("annotate", __name__)


@annotate_bp.route("/api/annotations/<int:image_id>", methods=["GET"])
def get_annotations(image_id: int):
    session = get_session()
    if not session.get(Image, image_id):
        session.close()
        return jsonify({"error": "image_not_found"}), 404
    annos = session.query(Annotation).filter(Annotation.image_id == image_id).all()
    data = [
        {
            "id": a.id,
            "label": a.label,
            "x": a.x,
            "y": a.y,
            "w": a.w,
            "h": a.h,
            "points": a.points,
            "source": a.source,
            "confidence": a.confidence,
            # 新增：返回状态
            "status": a.status,
        }
        for a in annos
    ]
    session.close()
    return jsonify({"annotations": data})


@annotate_bp.route("/api/annotate/<int:image_id>", methods=["POST"])
def annotate(image_id: int):
    session = get_session()
    if not session.get(Image, image_id):
        session.close()
        return jsonify({"error": "image_not_found"}), 404

    payload = request.get_json()
    if not payload or "boxes" not in payload:
        session.close()
        return jsonify({"error": "invalid_payload"}), 400

    boxes = payload["boxes"]
    created = []
    for box in boxes:
        a = Annotation(
            image_id=image_id,
            label=box.get("label"),
            x=float(box.get("x", 0.0)),
            y=float(box.get("y", 0.0)),
            w=float(box.get("w", 0.0)),
            h=float(box.get("h", 0.0)),
            points=box.get("points"),
            source=box.get("source", "human"),
            confidence=float(box.get("confidence", 1.0)),
            status=box.get("status", "pending"),
        )
        session.add(a)
        session.flush()
        created.append(
            {
                "id": a.id,
                "label": a.label,
                "x": a.x,
                "y": a.y,
                "w": a.w,
                "h": a.h,
                "points": a.points,
                "source": a.source,
                "confidence": a.confidence,
                "status": a.status,
            }
        )
    session.commit()
    session.close()
    return jsonify({"created": created})


@annotate_bp.route("/api/annotation/<int:anno_id>", methods=["PUT"])
def update_annotation(anno_id: int):
    session = get_session()
    a = session.get(Annotation, anno_id)
    if not a:
        session.close()
        return jsonify({"error": "annotation_not_found"}), 404
    payload = request.get_json() or {}
    for key in ("x", "y", "w", "h", "label", "points", "source", "confidence", "status"):
        if key in payload:
            setattr(a, key, float(payload[key]) if key in ("x", "y", "w", "h", "confidence") else payload[key])
    session.commit()
    res = {
        "id": a.id,
        "label": a.label,
        "x": a.x,
        "y": a.y,
        "w": a.w,
        "h": a.h,
        "points": a.points,
        "source": a.source,
        "confidence": a.confidence,
        "status": a.status,
    }
    session.close()
    return jsonify({"updated": res})


@annotate_bp.route("/api/annotation/<int:anno_id>", methods=["DELETE"])
def delete_annotation(anno_id: int):
    session = get_session()
    a = session.get(Annotation, anno_id)
    if not a:
        session.close()
        return jsonify({"error": "annotation_not_found"}), 404
    session.delete(a)
    session.commit()
    session.close()
    return jsonify({"deleted": anno_id})