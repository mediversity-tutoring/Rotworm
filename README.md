# Rotworm Killer 3.0

A browser-based RPG rebuilt from scratch.

## Branches
- `master` — live / production
- `dev` — active development & testing

## Stack
- **Frontend:** Vanilla JS (Canvas 2D)
- **Backend:** Python (Flask) + PostgreSQL
- **Hosting:** TBD

## Getting Started

```bash
# Install Python deps
pip install -r requirements.txt

# Run dev server
python server.py
```

## Project Structure

```
client/          # All frontend JS
  data/          # Static game data (areas, monsters, items, skills)
  systems/       # Game logic (combat, loot, spawner, etc.)
  ui/            # HUD, modals, panels
  renderer/      # Canvas rendering & effects
  persistence/   # Save/load
app/             # Flask backend
  routes/        # API endpoints
css/             # Stylesheets
docs/            # Design docs & notes
```
