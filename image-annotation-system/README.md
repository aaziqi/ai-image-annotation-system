# 图片标注系统（Image Annotation System）

一个轻量级的图片上传、标注与导出平台，集成人工标注（矩形框与多边形）、YOLOv8 自动检测与分类、标签管理、结果导出（JSON/YOLO/COCO），前后端一体化，适合小团队与课程项目快速使用与二次开发。


## 功能说明
- 图片管理与展示
  - 在首页上传图片，自动提取尺寸信息并入库。
  - 图片列表展示已上传图片，点击进入标注页。
- 人工标注
  - 支持绘制矩形框与多边形（G 切换多边形模式；完成/撤销多边形点）。
  - 支持拖拽/缩放视图（P 切换拖拽模式），选择/移动框，删除选中（Del）。
  - 标签管理：创建标签、选择标签并保存标注。
  - 标注审核：对 AI 生成的框可“接受”(A) 或“拒绝”(R)，并保留状态。
- 自动检测与分类（YOLOv8）
  - 自动检测：可选择模型（`yolov8s.pt`/`yolov8m.pt`/`yolov8n.pt`）、调整 `conf`/`iou`/`max_det`，自动生成 AI 框。
  - 自动分类：可选择分类模型（`yolov8m-cls.pt`/`yolov8s-cls.pt`/`yolov8n-cls.pt`），写入图像的 `category` 与置信度。
- 结果导出
  - 一键导出当前图片标注为 JSON/YOLO/COCO 三种格式。
- 交互与体验
  - 全页面采用 Inter 字体、优化按钮与输入排版；工具栏带图标与快捷键提示；Toast 反馈统一显示。

常用快捷键：`P` 拖拽 / `D` 绘制 / `G` 多边形 / `S` 保存 / `Del` 删除 / `A` 接受 / `R` 拒绝 / `C` 分类。


## 数据库表结构设计说明
- `image_file`（图片信息）
  - `id` INTEGER 主键
  - `filename` VARCHAR(255) 唯一
  - `md5` VARCHAR(32) 唯一（用于去重）
  - `width` INTEGER、`height` INTEGER（原始像素尺寸）
  - `uploaded_at` DATETIME（默认 `datetime.utcnow`）
  - `category` VARCHAR(64) 可空（自动/手动分类结果）
  - `category_confidence` FLOAT 默认 0.0（分类置信度）
  - 关系：`OneToMany` → `image_annotation`
- `image_annotation`（标注框/多边形）
  - `id` INTEGER 主键
  - `image_id` INTEGER 外键（索引），指向 `image_file.id`
  - `label` VARCHAR(64) 可空
  - `x`/`y`/`w`/`h` FLOAT（归一化坐标，范围 [0,1]；矩形的中心点与宽高）
  - `points` TEXT 可空（多边形点，JSON 字符串，如 `[[x,y], ...]`，归一化）
  - `source` VARCHAR(16) 默认 `'human'`（`human` 或 `ai`）
  - `confidence` FLOAT 默认 1.0（AI 框置信度）
  - `status` VARCHAR(16) 默认 `'pending'`（`pending`/`accepted`/`rejected`）
  - `created_at` DATETIME（默认 `datetime.utcnow`）
- `label_category`（标签字典）
  - `id` INTEGER 主键
  - `name` VARCHAR(64) 唯一
  - `created_at` DATETIME（默认 `datetime.utcnow`）

说明与迁移：
- 使用 SQLite（默认 `backend/app.db`），启用 WAL 与适度超时，避免并发锁。
- `database.py` 中的 `ensure_schema_migrations()` 会轻量确保新增列存在（`image_file.category`/`category_confidence` 与 `image_annotation.status`），便于升级。


## 运行环境要求
- Python >= 3.8（建议 3.10+）
- 基础依赖（见 `requirements.txt`）
  - `Flask==2.2.5`
  - `Flask-Cors==3.0.10`
  - `SQLAlchemy==2.0.36`
  - `PyMySQL==1.1.0`（如切到 MySQL）
  - `Pillow==10.4.0`
  - `python-dotenv==1.0.1`
- 自动检测/分类（YOLOv8）额外依赖（可选但推荐）
  - `ultralytics>=8.2`
  - `torch>=2.1`（CPU/GPU 按需）
  - `numpy`、`opencv-python`（通常随 `ultralytics` 分发或可选）
- AI 模型文件
  - 目标检测：`backend/yolov8s.pt`、`backend/yolov8m.pt`、`backend/yolov8n.pt`（任选）
  - 图像分类：`yolov8s-cls.pt`、`yolov8m-cls.pt`（已包含）；如需 `yolov8n-cls.pt` 请自行下载或在前端切换为已有模型。


## 启动步骤
- 安装依赖（Windows PowerShell 示例）
  - `cd d:\VScode\SUPAI\image-annotation-system`
  - `pip install -r requirements.txt`
  - 如需自动检测/分类：`pip install ultralytics torch torchvision --extra-index-url https://download.pytorch.org/whl/cu121`（CUDA 版本按需调整）
- 启动服务
  - 默认端口：`python backend/app.py`（访问 `http://127.0.0.1:5000/`）
  - 自定义端口与数据库（示例）：
    - `setx PORT 5002` 或临时 `set PORT=5002`
    - `setx DB_URL "sqlite:///D:/VScode/SUPAI/image-annotation-system/backend/app2.db"`
    - 启动：`python backend/app.py`
- 入口与静态资源
  - 首页：`/` → `frontend/index.html`
  - 标注页：`/annotate` → `frontend/annotate.html`
  - 图片静态目录：`backend/static/images`


## 测试方法
- 页面测试（推荐）
  - 访问首页 `http://127.0.0.1:5000/`，选择任意 `jpg/png` 上传。
  - 在图片卡片点击“标注”，进入 `http://127.0.0.1:5000/annotate?id=<image_id>`。
  - 人工绘制矩形/多边形，选择标签并点击“保存标注”。
  - 点击“自动检测”，选择模型与参数（`conf`/`iou`），生成 AI 框；使用“接受/拒绝”审核并保存。
  - 点击“自动分类”，在徽章处查看类别与置信度；如需修正，输入框填写后“保存分类”。
  - 导出：点击“导出JSON”（或使用 API，见下）。
- API 验证（示例）
  - 列出图片：`curl "http://127.0.0.1:5000/api/images"`
  - 获取标注：`curl "http://127.0.0.1:5000/api/annotations/<image_id>"`
  - 导出 JSON：`curl "http://127.0.0.1:5000/api/export/<image_id>?format=json"`
  - 导出 YOLO：`curl "http://127.0.0.1:5000/api/export/<image_id>?format=yolo"`
  - 导出 COCO：`curl "http://127.0.0.1:5000/api/export/<image_id>?format=coco"`
  - 更新图像分类：
    - `curl -X PUT -H "Content-Type: application/json" -d "{\"category\":\"cat\",\"confidence\":0.95}" "http://127.0.0.1:5000/api/image/<image_id>/category"`


## 标注格式说明（JSON/COCO/YOLO）
- JSON（`/api/export/<id>?format=json`）
  - 结构：
    ```json
    {
      "image": {"id": 1, "filename": "xxx.jpg", "width": 1920, "height": 1080},
      "annotations": [
        {
          "id": 10,
          "label": "person",
          "bbox": [0.3001, 0.4023, 0.1520, 0.2005],
          "points": null,
          "source": "ai",
          "confidence": 0.87
        }
      ]
    }
    ```
  - 说明：`bbox` 为归一化坐标 `[x, y, w, h]`（左上角还是中心？本系统导出为左上角归一化坐标系下的宽高或中心？详见实现：导出 JSON 使用 `[a.x, a.y, a.w, a.h]`，其中内部存储是中心点与宽高；请注意外部处理时的换算）。多边形时 `points` 为归一化数组。
- YOLO（`/api/export/<id>?format=yolo`）
  - 每行：`class x_center y_center width height`（归一化）。
  - `class` 来源：`label_category` 列表的索引（从 0 开始）；未匹配标签默认 0。
- COCO（`/api/export/<id>?format=coco`）
  - 结构字段包括 `images`/`annotations`/`categories`；`bbox` 为像素绝对值（已按图片尺寸从归一化转换）。
  - `category_id` 起始为 1，对应 `label_category` 顺序。


## 代码结构（简略）
- 后端：`backend/app.py`（Flask 应用）
  - 蓝图：`routes/upload.py`（上传与图片查询）、`routes/annotate.py`（标注 CRUD）、`routes/export.py`（导出）、`routes/labels.py`（标签管理）、`routes/auto.py`（YOLO 自动检测与分类）
  - 数据层：`database.py`（引擎/会话/轻量迁移）、`models.py`（表结构与关系）
- 前端：`frontend/index.html`（上传与列表）、`frontend/annotate.html`（标注页）、`frontend/js/*.js`（交互逻辑）、`frontend/css/style.css`（样式）


## 备注
- GPU/CPU 自动选择：后端会优先使用 CUDA（如可用），否则 fallback 到 CPU。
- 模型与类别同步：自动检测会将新类别写入 `label_category`，避免导出缺少类别。
- SQLite 并发：已启用 WAL 与 `busy_timeout`，但大量并发写入仍建议升级到 MySQL/PostgreSQL（将 `DB_URL` 切换为对应连接字符串）。