from flask import Blueprint, jsonify, request

from database import get_session
from models import LabelCategory


labels_bp = Blueprint("labels", __name__)


@labels_bp.route("/api/labels", methods=["GET"])
def list_labels():
    session = get_session()
    labels = session.query(LabelCategory).order_by(LabelCategory.id.asc()).all()
    data = [{"id": l.id, "name": l.name} for l in labels]
    session.close()
    return jsonify({"labels": data})


@labels_bp.route("/api/labels", methods=["POST"])
def create_label():
    session = get_session()
    payload = request.get_json() or {}
    name = (payload.get("name") or "").strip()
    if not name:
        session.close()
        return jsonify({"error": "invalid_name"}), 400
    existing = session.query(LabelCategory).filter(LabelCategory.name == name).first()
    if existing:
        session.close()
        return jsonify({"label": {"id": existing.id, "name": existing.name}})
    l = LabelCategory(name=name)
    session.add(l)
    session.commit()
    res = {"id": l.id, "name": l.name}
    session.close()
    return jsonify({"label": res})


@labels_bp.route("/api/labels/<int:label_id>", methods=["DELETE"])
def delete_label(label_id: int):
    session = get_session()
    l = session.get(LabelCategory, label_id)
    if not l:
        session.close()
        return jsonify({"error": "label_not_found"}), 404
    session.delete(l)
    session.commit()
    session.close()
    return jsonify({"deleted": label_id})