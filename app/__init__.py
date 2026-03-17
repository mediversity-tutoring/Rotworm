"""
Rotworm Killer 3.0 — App Factory
"""
import os
from datetime import timedelta

from flask import Flask
from dotenv import load_dotenv

load_dotenv()


def create_app():
    app = Flask(__name__, static_folder='../', static_url_path='')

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
    app.register_blueprint(auth_bp)
    app.register_blueprint(game_bp)

    @app.route('/')
    def index():
        return app.send_static_file('index.html')

    return app
