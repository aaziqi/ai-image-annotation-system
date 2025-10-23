import os
from flask import Blueprint, request, jsonify

from database import get_session
from models import Image, Annotation, LabelCategory

auto_bp = Blueprint("auto", __name__)

_yolo_cache = {}


def _get_model(model_name: str):
    from ultralytics import YOLO

    m = _yolo_cache.get(model_name)
    if m is None:
        m = YOLO(model_name)
        _yolo_cache[model_name] = m
    return m


@auto_bp.route("/api/auto_detect/<int:image_id>", methods=["POST"])
def auto_detect(image_id: int):
    session = get_session()
    img = session.get(Image, image_id)
    if not img:
        session.close()
        return jsonify({"error": "image_not_found"}), 404

    payload = request.get_json() or {}
    # 优先解析设备与清理标志
    req_device = payload.get("device")  # 'cpu' | 'cuda' | None
    clear_ai = bool(payload.get("clear_previous_ai", False))

    # 设备解析：默认优先使用 CUDA（如可用），否则 CPU
    device_used = req_device
    try:
        import torch
        if device_used is None:
            device_used = "cuda" if torch.cuda.is_available() else "cpu"
        elif device_used == "cuda" and not torch.cuda.is_available():
            device_used = "cpu"
    except Exception:
        device_used = req_device or "cpu"

    # 更智能的默认模型与阈值：GPU 用 yolov8m.pt，CPU 用 yolov8s.pt，适度提高置信与 NMS IOU
    model_name = payload.get("model") or ("yolov8m.pt" if device_used == "cuda" else "yolov8s.pt")
    conf = float(payload.get("conf", 0.35))
    iou = float(payload.get("iou", 0.50))
    max_det = int(payload.get("max_det", 200))
    imgsz = int(payload.get("imgsz", 640))
    classes = payload.get("classes", None)  # 可选：限制检测类别，如 [0, 2]

    # 可选：清理之前的 AI 标注，避免重复
    if clear_ai:
        try:
            session.query(Annotation).filter_by(image_id=image_id, source="ai").delete(synchronize_session=False)
            session.flush()
        except Exception:
            pass

    base_dir = os.path.dirname(__file__)
    image_path = os.path.abspath(os.path.join(base_dir, "..", "static", "images", img.filename))

    model = _get_model(model_name)

    try:
        results = model.predict(
            image_path,
            conf=conf,
            iou=iou,
            max_det=max_det,
            device=device_used,
            imgsz=imgsz,
            classes=classes,
            verbose=False,
        )
    except Exception as e:
        session.close()
        return jsonify({"error": "yolo_predict_failed", "detail": str(e)}), 500

    created = []
    names = getattr(model, "names", {})

    for r in results:
        boxes = getattr(r, "boxes", None)
        if boxes is None:
            continue

        try:
            xywhn = boxes.xywhn.cpu().numpy().tolist()
            clss = boxes.cls.cpu().numpy().tolist()
            confs = boxes.conf.cpu().numpy().tolist()
        except Exception:
            xywhn, clss, confs = [], [], []

        for j in range(len(xywhn)):
            x, y, w, h = xywhn[j]
            cls_idx = int(clss[j]) if j < len(clss) else 0
            label_name = str(names.get(cls_idx, str(cls_idx)))
            confidence_val = float(confs[j]) if j < len(confs) else 0.0

            # ensure label category exists
            lc = session.query(LabelCategory).filter_by(name=label_name).first()
            if lc is None:
                lc = LabelCategory(name=label_name)
                session.add(lc)
                session.flush()

            # clamp normalized coords to [0, 1]
            x = max(0.0, min(1.0, float(x)))
            y = max(0.0, min(1.0, float(y)))
            w = max(0.0, min(1.0, float(w)))
            h = max(0.0, min(1.0, float(h)))

            a = Annotation(
                image_id=image_id,
                label=label_name,
                x=x,
                y=y,
                w=w,
                h=h,
                source="ai",
                confidence=confidence_val,
                status="pending",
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
                    "source": a.source,
                    "confidence": a.confidence,
                    "status": a.status,
                }
            )

    session.commit()
    session.close()
    return jsonify({
        "created": created,
        "count": len(created),
        "model": model_name,
        "device_used": device_used,
        "conf": conf,
        "iou": iou,
        "max_det": max_det,
        "imgsz": imgsz,
        "classes": classes,
        "cleared_previous_ai": clear_ai,
    })


# 新增：图像分类（YOLOv8-cls）并写入 Image.category
@auto_bp.route("/api/classify/<int:image_id>", methods=["POST"])
def auto_classify(image_id: int):
    session = get_session()
    img = session.get(Image, image_id)
    if not img:
        session.close()
        return jsonify({"error": "image_not_found"}), 404

    payload = request.get_json() or {}
    req_device = payload.get("device")
    imgsz = int(payload.get("imgsz", 224))

    # 设备优先选择 CUDA
    device_used = req_device
    try:
        import torch
        if device_used is None:
            device_used = "cuda" if torch.cuda.is_available() else "cpu"
        elif device_used == "cuda" and not torch.cuda.is_available():
            device_used = "cpu"
    except Exception:
        device_used = req_device or "cpu"

    model_name = payload.get("model") or ("yolov8s-cls.pt" if device_used == "cuda" else "yolov8n-cls.pt")
    base_dir = os.path.dirname(__file__)
    image_path = os.path.abspath(os.path.join(base_dir, "..", "static", "images", img.filename))

    model = _get_model(model_name)

    try:
        results = model.predict(image_path, device=device_used, imgsz=imgsz, verbose=False)
    except Exception as e:
        session.close()
        return jsonify({"error": "yolo_classify_failed", "detail": str(e)}), 500

    category = None
    confidence = 0.0
    names = getattr(model, "names", {})

    for r in results:
        probs = getattr(r, "probs", None)
        if probs is None:
            continue
        try:
            top1_idx = int(probs.top1)
            top1_conf = float(getattr(probs, "top1conf", 0.0))
        except Exception:
            # Fallback：从数据向量中取最大值索引
            import numpy as np
            data = getattr(probs, "data", None)
            if data is not None:
                arr = np.array(data)
                top1_idx = int(arr.argmax())
                top1_conf = float(arr.max())
            else:
                top1_idx, top1_conf = 0, 0.0
        label_name = str(names.get(top1_idx, str(top1_idx)))
        category = label_name
        confidence = top1_conf
        break

    # 写入图像分类结果
    img.category = category
    img.category_confidence = confidence
    session.commit()

    resp = {
        "id": img.id,
        "category": img.category,
        "category_confidence": img.category_confidence,
        "model": model_name,
        "device_used": device_used,
        "imgsz": imgsz,
    }
    session.close()
    return jsonify({"classified": resp})