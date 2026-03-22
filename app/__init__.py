"""
Rotworm Killer 3.0 — App Factory
"""
import os
from datetime import timedelta

from flask import Flask, send_from_directory, abort, make_response

_PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_ALLOWED_DIRS = {'css', 'client', 'sprites', 'js'}


def create_app():
    app = Flask(__name__, static_folder=None)

    # Session security — set SECRET_KEY in Railway env vars
    app.secret_key = os.environ.get('SECRET_KEY', 'dev-only-insecure-key')
    app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=30)
    app.config['SESSION_COOKIE_HTTPONLY']    = True
    app.config['SESSION_COOKIE_SAMESITE']    = 'Lax'
    # Only send cookie over HTTPS in production (Railway sets this variable)
    app.config['SESSION_COOKIE_SECURE'] = os.environ.get('RAILWAY_ENVIRONMENT') is not None

    # Initialise database tables
    from app.db import init_db
    try:
        init_db()
    except Exception as exc:
        app.logger.error('DB init failed: %s', exc)

    # Blueprints
    from app.routes.auth import auth_bp
    from app.routes.game import game_bp
    from app.routes.admin import admin_bp
    app.register_blueprint(auth_bp)
    app.register_blueprint(game_bp)
    app.register_blueprint(admin_bp)

    @app.route('/')
    def index():
        resp = make_response(send_from_directory(_PROJECT_ROOT, 'index.html'))
        resp.headers['Cache-Control'] = 'no-store'
        return resp

    @app.route('/docs')
    def docs():
        return send_from_directory(_PROJECT_ROOT, 'docs.html')

    @app.route('/<path:filename>')
    def serve_public(filename):
        top_dir = filename.split('/')[0]
        if top_dir not in _ALLOWED_DIRS:
            abort(404)
        ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else ''
        resp = make_response(send_from_directory(_PROJECT_ROOT, filename))
        if ext in ('js', 'css'):
            # Always revalidate JS/CSS — ensures deploys take effect immediately
            resp.headers['Cache-Control'] = 'no-cache, must-revalidate'
        elif ext in ('gif', 'png', 'jpg', 'jpeg', 'svg', 'ico', 'webp'):
            resp.headers['Cache-Control'] = 'public, max-age=86400'
        return resp

    return app
