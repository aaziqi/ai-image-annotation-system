from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Float
from sqlalchemy.orm import relationship

from database import Base


class Image(Base):
    __tablename__ = "image_file"

    id = Column(Integer, primary_key=True)
    filename = Column(String(255), unique=True, nullable=False)
    md5 = Column(String(32), unique=True, nullable=False)
    width = Column(Integer, nullable=False)
    height = Column(Integer, nullable=False)
    uploaded_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    # 新增：图像分类结果及其置信度
    category = Column(String(64), nullable=True)
    category_confidence = Column(Float, default=0.0, nullable=False)

    annotations = relationship("Annotation", back_populates="image", cascade="all, delete-orphan")


class Annotation(Base):
    __tablename__ = "image_annotation"

    id = Column(Integer, primary_key=True)
    image_id = Column(Integer, ForeignKey("image_file.id"), nullable=False, index=True)
    label = Column(String(64), nullable=True)
    # normalized relative coordinates in [0, 1]
    x = Column(Float, nullable=False)
    y = Column(Float, nullable=False)
    w = Column(Float, nullable=False)
    h = Column(Float, nullable=False)
    source = Column(String(16), default="human", nullable=False)  # 'human' or 'ai'
    confidence = Column(Float, default=1.0, nullable=False)
    # 新增：标注审核状态（pending|accepted|rejected）
    status = Column(String(16), default="pending", nullable=False)
    points = Column(Text, nullable=True)  # optional polygon points (JSON string)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    image = relationship("Image", back_populates="annotations")


class LabelCategory(Base):
    __tablename__ = "label_category"

    id = Column(Integer, primary_key=True)
    name = Column(String(64), unique=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)