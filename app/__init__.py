"""
Rotworm Killer 3.0 — App Factory
"""
from flask import Flask


def create_app():
    app = Flask(__name__, static_folder='../', static_url_path='')

    # Register blueprints here as they are created
    # from .routes.auth import auth_bp
    # app.register_blueprint(auth_bp)

    @app.route('/')
    def index():
        return app.send_static_file('index.html')

    return app
