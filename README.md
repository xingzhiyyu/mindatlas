# MindAtlas — 你以为的世界 | The world as you imagine it.

An interactive cognitive cartography web application and research platform that measures subjective urban spatial perception and reconstructs a deformed city map from pairwise landmark distance estimates.

> **This is not a geography quiz.** There are no right or wrong scores; systematic spatial distortions, barrier stretching, and metric inconsistencies are the primary scientific observations.

---

## Quick Start

### Prerequisites

- **Python ≥ 3.11** (FastAPI + Uvicorn + NumPy backend, uses built-in `sqlite3`)
- **Node.js ≥ 20** & **npm ≥ 10** (React + TypeScript + Vite frontend build)

### Installation & Running Locally

```bash
# 1. Install frontend dependencies
npm install

# 2. Create Python virtual environment & install FastAPI backend dependencies
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt

# 3. Run both the FastAPI SQLite API (port 3001) and Vite frontend (port 5173)
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) (Interactive FastAPI Swagger docs at [http://localhost:3001/docs](http://localhost:3001/docs)).

### Production Build & Start

```bash
npm run build
npm start
```

The production FastAPI/Uvicorn server serves `/api/*`, interactive OpenAPI docs (`/docs`), and the built static bundle from `dist/` on `http://localhost:3001`.

### Running Unit Tests

```bash
# Frontend & core mathematical algorithms (Vitest)
npm test

# FastAPI backend API, rate limiter & NumPy group reconstruction (pytest)
npm run test:backend
```

Vitest executes unit tests across projection, weighted Metric MDS + rigid Procrustes (including the required Hong Kong non-metric case study), Thin Plate Spline + analytic Jacobian folding detection, spatial consistency & Cayley–Menger embeddability, adaptive questioning, group aggregation, and SQLite persistence.

---

## Core Architecture

All core mathematical and cognitive-cartography modules are completely decoupled from React UI and execute inside a dedicated **Web Worker** (`src/workers/reconstruction.worker.ts`) without requiring any LLM or paid external API.

```
src/
  core/
    projection/       # WGS84 local tangent-plane metric projection (km) + Haversine reference
    matrix/           # Sparse symmetric distance matrix, connectivity, Tarjan bridges, 2D rigidity
    procrustes/       # Rigid Orthogonal Procrustes alignment (O(2) SVD, NO SCALING)
    reconstruction/   # Multi-start Weighted Metric MDS (SMACOF + Armijo gradient polish)
    tps/              # 2D Thin Plate Spline (raw & regularized), subdivision, analytic Jacobian
    consistency/      # Triangle inequality checks, 4-clique Cayley–Menger, Gram spectrum attribution
    adaptive/         # Connectivity -> 2D rigidity -> uncertainty/barrier-balanced question selector
    report/           # Deterministic personal cognitive report with strict data-sufficiency guards
    group/            # Dual group aggregation (raw median distance MDS + aligned-individual mean)
    pipeline.ts       # End-to-end analysis pipeline
  data/
    cities.ts         # Verified WGS84 landmarks for 8 cities (HK, BJ, SH, GZ, SZ, CD, TY, OS)
    metroColors.ts    # Official metro/subway line colors & localized legends for all 8 cities
    caseStudies.ts    # Reproducible HK 4-landmark 6-edge non-metric benchmark dataset
  workers/            # Web Worker + React hook
  components/         # Editorial cartographic UI (Canvas/D3/SVG, responsive desktop & mobile)
  i18n/               # Simplified Chinese, Traditional Chinese, English, Japanese
backend/
  main.py             # FastAPI app (/api/health, /api/sessions, /api/group/{city_id}, /docs, static dist/)
  db.py               # Python sqlite3 schema & anonymous session storage (data/mindatlas.sqlite)
  schemas.py          # Pydantic v2 request/response validation schemas
  rate_limit.py       # Sliding-window IP rate limiter
  cities.json         # Verified 8-city landmark metadata synced from src/data/cities.ts
  requirements.txt    # FastAPI, Uvicorn, Pydantic, NumPy, pytest, httpx
  core/               # Pure-Python/NumPy Metric MDS, rigid Procrustes, and group aggregation
scripts/
  fetch_osm_admin_full.py # Full closed municipal/prefectural OSM administrative boundary & vector builder
  backup_sqlite.py    # Online SQLite daily backup helper (retains 30 days)
public/maps/          # Bundled real OpenStreetMap full-city vector layers + colored metro lines (ODbL 1.0)
tests/                # Vitest (frontend/core) + pytest (FastAPI backend) test suites
```

---

## Mathematical & Algorithmic Principles

### 1. Local Planar Coordinate Projection
Verified WGS84 landmark latitudes and longitudes $(\phi, \lambda)$ are projected into a local kilometer tangent plane centered at each city's centroid $(\phi_0, \lambda_0)$ using WGS84 meridional ($R_M$) and prime-vertical ($R_N$) radii of curvature:

$$x = (\lambda - \lambda_0) R_N(\phi_0) \cos\phi_0, \qquad y = (\phi - \phi_0) R_M(\phi_0)$$

Over urban extents (~30–40 km), planar distances agree with great-circle geodesic distances within < 0.5%.

### 2. Sparse Weighted Metric MDS (SMACOF + Multi-Start)
User answers form a sparse, incomplete, potentially non-metric distance graph $G = (V, E)$. Raw user estimates $d_{ij}$ are **never altered or pulled toward true distances**. We minimize weighted raw stress:

$$L(P) = \sum_{(i,j) \in E} w_{ij} \left( \|p_i - p_j\|_2 - d_{ij} \right)^2$$

- **Solver:** Iterative **SMACOF** (Scaling by Majorizing a Complicated Function) via the Moore–Penrose pseudoinverse $V^+$ of the weighted graph Laplacian $V$, guaranteeing monotonic stress descent at every iteration, followed by Armijo backtracking gradient polish.
- **Multi-start initialization:** 16 deterministic starts (1 classical MDS on shortest-path graph distances + 15 scaled Gaussian random layouts) with zero ground-truth leakage, reducing local-minimum risk.
- **Uncertainty estimation:** Per-landmark positional uncertainty combines multi-start positional spread across near-optimal solutions, local edge residual RMS, and structural penalties for degree-1, degree-2, or Tarjan-bridge nodes.

### 3. Rigid Orthogonal Procrustes Alignment (No Scaling)
Pairwise distances are invariant to translation, rotation, and mirror reflection. To align reconstructed points $X$ to physical coordinates $Y$ without destroying global city-size bias, we compute the orthogonal matrix $R \in O(2)$ via SVD of the centered cross-covariance $H = X_c^T W Y_c = U \Sigma V^T$, $R = V U^T$:

$$p_i^{\text{aligned}} = R (p_i - \bar{x}) + \bar{y}$$

**Isotropic scaling is strictly forbidden ($s \equiv 1$)**, so overall expansion or compression remains directly visible on locked 1:1 km maps.

### 4. Thin Plate Spline (TPS) Vector Map Deformation & Jacobian Diagnostics
Given control correspondences $\{p_k^{\text{true}} \mapsto p_k^{\text{mental}}\}$, we fit a 2D Thin Plate Spline with radial kernel $U(r) = r^2 \ln(r^2)$:

$$f(x, y) = a_0 + a_x x + a_y y + \sum_{k=1}^{n} w_k U\!\left(\|(x,y) - (x_k, y_k)\|\right)$$

solved via the regularized system $(K + \lambda I) w + P a = v,\; P^T w = 0$.

- **Segment subdivision:** All OpenStreetMap polylines and polygons (coastlines, rivers, water bodies, major roads, railways/metro, parks, administrative district borders) are subdivided to ≤ 0.5 km segments *before* TPS transformation so geographic curves warp continuously.
- **Raw vs. Regularized Smooth:** Both a near-interpolating raw deformation ($\lambda = 10^{-4}$) and a regularized smooth deformation ($\lambda = 0.65$) are computed so severe distortions and folds are never hidden.
- **Analytic Jacobian:** Using $\nabla U(r) = 2(\ln r^2 + 1)\,\Delta\mathbf{x}$, we compute the exact 2×2 Jacobian $J(x,y)$ on a spatial grid:
  - $\det(J) < 0$: local orientation inversion / map folding (self-intersection), explicitly flagged in the UI
  - $\det(J) > 1$: local area stretching; $0 < \det(J) < 1$: local area compression

### 5. Spatial Consistency & 2D Euclidean Embeddability
- **Triangle inequality:** All completely observed triangles $(i, j, k)$ are checked for $d_{\max} > d_1 + d_2$. Violated triangles are rendered geometrically with reach arcs and the unclosable gap $\Delta$.
- **Embeddability attribution:** Combines graph degrees of freedom ($m \text{ vs. } 2n - 3$, bridges, connectivity), 4-clique Cayley–Menger determinants ($\det(CM_4) = 0$ in $\mathbb{R}^2$), centered Gram matrix eigenvalue spectra ($B = -\frac{1}{2} J D^{(2)} J$), and multi-start stress spread to separate **observation sparsity**, **non-Euclidean geometry**, and **numerical error**.

### 6. Adaptive Questioning
To avoid forcing participants through all $\binom{20}{2} = 190$ pairs:
1. **Connectivity phase:** Builds a spanning tree covering all known landmarks from iconic anchors.
2. **2D rigidity phase:** Raises low-degree nodes (degree 1 → 2 → 3) and closes triangles/bridges.
3. **Refinement phase:** Prioritizes high-uncertainty pairs while balancing short/medium/long spans, cross-barrier pairs (e.g., Victoria Harbour, Huangpu River, Yodo River), and cross-region links. Landmarks marked "Don't know" are downweighted/excluded; users are never nudged to change answers to eliminate contradictions.

---

## Reproducible Hong Kong Non-Metric Case Study

Accessible directly from the header (`香港非欧氏案例` / `HK Non-Metric Case`) and verified in `tests/reconstruction.test.ts`:

| Pair | User Estimate | Real Straight-Line | Relative Error |
|---|---:|---:|---:|
| Mong Kok — Central | 7.0 km | 4.30 km | +63% |
| Mong Kok — Taikoo | 8.0 km | 6.18 km | +30% |
| Central — Taikoo | 6.0 km | 6.01 km | 0% |
| Mong Kok — Tsim Sha Tsui | 2.0 km | 2.29 km | -13% |
| Tsim Sha Tsui — Central | 4.0 km | 2.36 km | +70% |
| Tsim Sha Tsui — Taikoo | 5.0 km | 4.82 km | +4% |

This dataset violates the triangle inequality on two triangles (`2 + 4 = 6 < 7` and `2 + 5 = 7 < 8`, each with a `1.0 km` gap). MindAtlas solves it live via multi-start SMACOF without modifying any input, exposes positive Stress-1 and per-edge MDS residuals, plots both geometric gaps, and flags Victoria Harbour cross-harbour expansion.

---

## Data Sources & Licensing

- **Vector Basemap Geometry:** Real geographic features fetched from **OpenStreetMap** via the Overpass API (`scripts/fetch_osm_maps.py`), simplified with Ramer–Douglas–Peucker and bundled in `public/maps/*.json`.
  - Attribution: **© OpenStreetMap contributors**
  - License: **Open Database License (ODbL) 1.0** ([https://opendatacommons.org/licenses/odbl/](https://opendatacommons.org/licenses/odbl/))
- **Landmark Coordinates:** Verified WGS84 coordinates for 18–20 landmarks per city (Hong Kong, Beijing, Shanghai, Guangzhou, Shenzhen, Chengdu, Tokyo, Osaka) in `src/data/cities.ts`.
- **Collective Study Database:** Local SQLite database (`data/mindatlas.sqlite`) storing only anonymous session IDs, demographic brackets (familiarity, long-term residence, transport mode), pairwise estimates, response latencies, subjective confidence, and question order. No fabricated survey sessions are seeded.

---

## Known Limitations

1. **TPS extrapolation outside the convex hull:** When only a small subset of landmarks is observed (e.g., the 4-landmark central Hong Kong case), Thin Plate Spline extrapolation far outside the observed landmarks can over-bend peripheral coastlines; adding more peripheral observations or toggling **Regularized Smooth (λ=0.65)** stabilizes outer regions.
2. **Local minima on very sparse graphs:** With fewer than $2n - 3$ edges or disconnected components, 2D configurations possess continuous hinge/flip freedoms. Multi-start uncertainty halos explicitly flag these unconstrained nodes.
3. **Simplified OSM geometry:** To maintain smooth 60fps real-time Canvas morphing across desktop and mobile devices, OSM road/railway/coastline layers are filtered to major networks and RDP-simplified (~140–210 KB per city).
4. **Small-sample collective statistics:** Cohort comparisons in the Group Research view explicitly mark `N < 15` as exploratory and non-representative until sufficient real responses accumulate.

---

## Roadmap

- **Phase 2 — Expanded Cities & Landmarks:** Add London, New York, Paris, Seoul, and Taipei with local geographic barriers (Thames, East/Hudson Rivers, Seine, Han River).
- **Phase 3 — Directional & Asymmetric Perception:** Support directed distance estimates ($d(A \to B) \neq d(B \to A)$) and bearing/orientation tasks to measure cognitive asymmetry.
- **Phase 4 — Research Export & Anonymized Open Dataset:** CSV/Parquet anonymized cohort downloads, bootstrap confidence intervals for group maps, and longitudinal personal re-test comparison.
