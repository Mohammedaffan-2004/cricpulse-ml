# CricPulse ML — Cricket Player Performance Analysis & Intelligent Role Classification

An end-to-end **MCA Mini Project** combining **React + TypeScript + Tailwind CSS + Recharts**, **FastAPI + Pydantic**, and **Scikit-learn (K-Means Clustering + StandardScaler)** on **genuine official Cricsheet IPL T20 ball-by-ball match data**.

## Key Features

1. **Interactive Sports Analytics Dashboard** — Real KPIs (Total Players, Total Matches, Highest Run Scorer, Best Batting Average, Best Strike Rate), Top 10 Run Scorers chart, Season Scoring Trend, Strike Rate Distribution, and ML Cluster Breakdown.
2. **Dataset Management** — Upload custom match-wise or aggregate cricket CSVs, validate schemas, detect missing cells & duplicate rows, preview rows, handle invalid files cleanly, or restore the default Cricsheet IPL dataset.
3. **Player Performance Analysis** — Search/filter/sort all players, open individual profiles with season-by-season charts, rolling form curves, and recent match-wise innings logs.
4. **Player Comparison** — Compare 2–5 players side by side with grouped bar charts, normalized 0–100 radar chart, and CSV export.
5. **Machine Learning Role Classification** — Configurable **K-Means Clustering** with **StandardScaler** normalization, interactive feature selection, cluster count slider (`k=2..7`), **Silhouette Score**, **Elbow Curve (Inertia + Silhouette)**, and data-driven role labels (*Elite Match-Winners, Explosive Finishers, Consistent Anchors, Lower-Order / Developing*, etc.).
6. **Unique Feature — Performance Consistency Analyzer** — Documented mathematical formula using **match-wise innings only** (never season aggregates):
   ```
   Score = 0.50 * (100 / (1 + CV)) + 0.30 * (20+ Innings %) + 0.20 * (100 - Single-Digit %)
   ```
   Classifies player trends via OLS linear regression slope as **Improving**, **Declining**, or **Stable**.
7. **Reports & CSV Export** — Live downloadable CSV reports for Player Analysis, ML Classifications, Consistency Metrics, and Player Comparisons.

## Tech Stack

- **Frontend:** React 18, Vite 6, TypeScript, Tailwind CSS v4, Recharts, Axios, Lucide React
- **Backend:** Python 3.11, FastAPI, Uvicorn, Pydantic v2
- **Machine Learning:** Scikit-learn, Pandas, NumPy, Joblib
- **Testing:** Pytest (Backend), Vitest + React Testing Library (Frontend)

## Project Structure

```
cricket-perfomer-ml/
├── backend/
│   ├── app/
│   │   ├── api/routes.py
│   │   ├── core/config.py
│   │   ├── ml/clustering.py
│   │   ├── ml/consistency.py
│   │   ├── preprocessing/cricsheet_parser.py
│   │   ├── preprocessing/validator.py
│   │   ├── schemas/models.py
│   │   ├── services/data_store.py
│   │   └── main.py
│   ├── tests/
│   ├── pytest.ini
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── components/
│       ├── layout/
│       ├── pages/
│       ├── services/
│       ├── test/
│       ├── types/
│       ├── utils/
│       └── App.tsx
├── dataset/
│   ├── raw/
│   └── processed/
├── documentation/
└── README.md
```

## Quick Start

### 1. Backend (FastAPI)

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm.cmd run dev
```

Application UI: `http://127.0.0.1:5173`

### 3. Rebuild Genuine Cricsheet Dataset (Optional)

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.preprocessing.cricsheet_parser
```

## Running Automated Tests

```powershell
# Backend (Pytest)
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend (Vitest + RTL)
cd frontend
npm.cmd test
```

## Data Source

Official open-source match CSV2 files from [Cricsheet](https://cricsheet.org/) (`ipl_male_csv2.zip`). No player statistics or ML metrics are fabricated.
