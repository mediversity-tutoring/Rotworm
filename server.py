"""
Rotworm Killer 3.0 — Flask Backend Entry Point
"""
from app import create_app

app = create_app()

if __name__ == '__main__':
    app.run(debug=True, port=5000)
