# SUPAI 图像标注系统

一个用于图像目标检测与标注的全栈示例项目，包含后端（Python/Flask + SQLite）与前端（原生 HTML/CSS/JS）。项目支持使用 YOLOv8 模型进行自动检测与辅助标注。

> 说明：大型模型权重（如 `.pt` 文件）未随仓库提交，建议使用 Git LFS 或在本地下载后放置到指定目录。

## 功能特性
- 图片上传、管理与预览
- YOLOv8 自动检测、预测框生成
- 前端交互式标注与导出
- SQLite 数据库记录与查询

## 项目结构
```
SUPAI/
├── image-annotation-system/
│   ├── backend/                # 后端服务（Flask）
│   │   ├── app.py              # 主应用入口
│   │   ├── database.py         # 数据库连接与初始化
│   │   ├── models.py           # ORM/数据模型
│   │   ├── routes/             # 路由（API/页面）
│   │   ├── static/             # 静态文件（如上传目录、样式、脚本）
│   │   ├── templates/          # Jinja2 模板
│   │   └── yolov8*.pt          # YOLOv8 权重（建议不提交到 Git）
│   ├── frontend/               # 前端页面与资源
│   │   ├── index.html          # 首页
│   │   ├── annotate.html       # 标注页面
│   │   ├── css/                # 样式
│   │   └── js/                 # 交互脚本
│   └── README.md               # 子模块说明（如果需要）
├── requirements.txt            # 依赖清单
├── yolov8*.pt                  # 模型权重（建议不提交到 Git）
└── SUPA/                       # Python 虚拟环境（已在 .gitignore 中忽略）
```

## 快速开始

### 环境准备
1. 安装 Python 3.9+ 与 Git。
2. （可选）创建虚拟环境：
   ```bash
   python -m venv SUPA
   # Windows
   .\SUPA\Scripts\activate
   ```
3. 安装依赖：
   ```bash
   pip install -r requirements.txt
   ```

### 运行后端
```bash
# 在项目根目录
python image-annotation-system\backend\app.py
```
后端默认在 `http://127.0.0.1:5000/` 启动（具体以代码为准）。

### 访问前端
- 直接打开 `image-annotation-system\frontend\index.html`，或通过后端提供的页面入口访问。
- 进行图片上传与标注操作。

### 模型权重
- 将所需的 YOLOv8 权重文件（如 `yolov8s.pt`）放置到项目根或 `backend` 目录内，并在后端代码中配置正确的路径。
- 若不希望提交到 Git，已在 `.gitignore` 中忽略 `*.pt`。
- 如需版本化权重，建议使用 Git LFS。

### 数据库与存储
- SQLite 文件（如 `app.db`、`app.db-shm`、`app.db-wal`）在运行后会自动生成，已在 `.gitignore` 中忽略。
- 上传的图片建议存放于 `backend/static/uploads/`（已忽略，可根据需要修改）。

## 推送到 GitHub
1. 在 GitHub 上新建一个仓库（例如 `SUPAI`）。
2. 在本地设置远程并推送：
   ```bash
   git init
   git add -A
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/<你的仓库名>.git
   git push -u origin main
   ```

> 如果你安装了 GitHub CLI（`gh`），也可以使用：
```bash
# 在项目根目录执行一次性创建+推送（需已登录 gh）
gh repo create SUPAI --source . --public --remote origin --push --confirm
```

## 许可证
暂无（可根据需要添加，如 MIT 或 Apache-2.0）。

## 致谢
- [Ultralytics YOLOv8](https://github.com/ultralytics/ultralytics)
- Flask, Jinja2 等开源项目