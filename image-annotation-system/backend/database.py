import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, scoped_session, declarative_base
from sqlalchemy import event
# 新增：用于轻量迁移的工具
from sqlalchemy import inspect, text


Base = declarative_base()
_engine = None
_SessionLocal = None


def get_database_url() -> str:
    default_sqlite = "sqlite:///" + os.path.join(os.path.dirname(__file__), "app.db")
    return os.getenv("DB_URL", default_sqlite)


def get_engine():
    global _engine
    if _engine is None:
        url = get_database_url()
        kwargs = {"pool_pre_ping": True, "echo": False, "future": True}
        if url.startswith("sqlite:///"):
            # Allow cross-thread usage in dev server and increase lock wait time
            kwargs["connect_args"] = {"check_same_thread": False, "timeout": 30}
        _engine = create_engine(url, **kwargs)
        if url.startswith("sqlite///") or url.startswith("sqlite:///"):
            @event.listens_for(_engine, "connect")
            def _set_sqlite_pragma(dbapi_connection, connection_record):
                try:
                    cursor = dbapi_connection.cursor()
                    cursor.execute("PRAGMA journal_mode=WAL")
                    cursor.execute("PRAGMA synchronous=NORMAL")
                    cursor.execute("PRAGMA busy_timeout=30000")
                    cursor.close()
                except Exception:
                    pass
    return _engine


def get_session():
    global _SessionLocal
    if _SessionLocal is None:
        _SessionLocal = scoped_session(sessionmaker(bind=get_engine(), autoflush=False, autocommit=False))
    return _SessionLocal()


# 新增：轻量迁移，确保新列存在
def ensure_schema_migrations():
    eng = get_engine()
    insp = inspect(eng)
    # image_file
    img_cols = {c['name'] for c in insp.get_columns('image_file')}
    with eng.begin() as conn:
        if 'category' not in img_cols:
            conn.execute(text("ALTER TABLE image_file ADD COLUMN category VARCHAR(64)"))
        if 'category_confidence' not in img_cols:
            conn.execute(text("ALTER TABLE image_file ADD COLUMN category_confidence FLOAT DEFAULT 0.0"))
    # image_annotation
    anno_cols = {c['name'] for c in insp.get_columns('image_annotation')}
    with eng.begin() as conn:
        if 'status' not in anno_cols:
            conn.execute(text("ALTER TABLE image_annotation ADD COLUMN status VARCHAR(16) DEFAULT 'pending'"))


def init_db():
    # Import models to register tables
    from models import Image, Annotation, LabelCategory  # noqa: F401
    Base.metadata.create_all(bind=get_engine())
    # 执行轻量迁移，避免手动清库
    try:
        ensure_schema_migrations()
    except Exception:
        # 避免影响启动，即便迁移失败也不阻塞
        pass


def remove_session():
    # Ensure scoped session is properly removed at the end of requests
    global _SessionLocal
    if _SessionLocal is not None:
        _SessionLocal.remove()