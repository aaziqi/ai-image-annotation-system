import os
from flask import Flask, render_template, send_from_directory, jsonify
from flask_cors import CORS

from database import init_db, remove_session
from routes.upload import upload_bp
from routes.annotate import annotate_bp
from routes.export import export_bp
from routes.labels import labels_bp
from routes.auto import auto_bp


def create_app() -> Flask:
    base_dir = os.path.dirname(__file__)
    frontend_dir = os.path.abspath(os.path.join(base_dir, "..", "frontend"))

    app = Flask(
        __name__,
        static_folder=frontend_dir,
        template_folder=frontend_dir,
        static_url_path="/assets",
    )

    CORS(app)
    init_db()

    # Ensure DB session is removed after each request to avoid SQLite locks
    @app.teardown_appcontext
    def _cleanup_sessions(exception=None):
        try:
            remove_session()
        except Exception:
            pass

    # Register API blueprints
    app.register_blueprint(upload_bp)
    app.register_blueprint(annotate_bp)
    app.register_blueprint(export_bp)
    app.register_blueprint(labels_bp)
    app.register_blueprint(auto_bp)

    @app.route("/")
    def index():
        return render_template("index.html")

    @app.route("/annotate")
    def annotate_page():
        return render_template("annotate.html")

    @app.route("/images/<path:filename>")
    def serve_image(filename: str):
        images_dir = os.path.join(base_dir, "static", "images")
        return send_from_directory(images_dir, filename)

    @app.route("/health")
    def health():
        return jsonify({"status": "ok"})

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=True)