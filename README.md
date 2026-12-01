# Chord Energy Midstream Outage Impact Simulator

A static Leaflet proof of concept for McKenzie County, North Dakota. The simulation uses public records for real Chord wells, including well names, API numbers, operators, and coordinates. The scenario topology is hypothetical and uses its own schematic coordinates. The geographic map shows scenario results on the real wells and displays historical infrastructure for context.

The scenario uses the 556 unique well API numbers in the 204 groups documented in the supplied illustrative tie-ins. The scenario stores those memberships and their demo branch assignments. Groups were sorted by group ID and assigned in rotation to Branches A, B, C, and D. This assignment is arbitrary and does not use historical lines, compressor locations, or geographic distance. The other 925 wells remain unmodeled.

## Run locally

From the repository root, run `python3 -m http.server 3000` and visit `http://localhost:3000/`. Leaflet and OpenStreetMap tiles require an internet connection.

## Try an outage

- At baseline, 399 of 556 modeled wells can reach the demo processing plant. The 157 wells on Branch D are disconnected at baseline.
- Close **Branch B feeder** to affect 134 wells. Reset restores the baseline.
- Disable **Demo booster** to make **Main route** unavailable while its operating state stays active. The alternate route keeps all 399 baseline-connected wells connected.
- With the compressor disabled, close **Alternate route** to affect the 129 Branch A wells. Reset restores both assets.

The engine traverses available segments in both directions, starting from all active processing plants. Reachability is a simplified connectivity test with no capacity, flow, pressure, or production-volume calculations.

## Deploy to GitHub Pages

1. Push to `main`.
2. Under **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, and save.
3. Wait for the Pages deployment to succeed and open the URL shown in Settings. The default project URL is <https://jsav-bc.github.io/Field-Outage-Demo/>.

## Geographic reference files

The app reads the actual property keys and feature counts and reports missing layers independently. Upload the original grouped-wells dataset as `data/well_groups.geojson` to enable that layer. The supplied compressor inventory contains 6 features. The brief listed a different, 12-feature inventory. The separately supplied 922-feature linework was superseded by the 691-feature simplified export requested in the brief.

Historical routes are approximate, connections are illustrative, and simulated impacts are not forecasts of Chord Energy or ONEOK operations.

| Repository file | Features | Source |
| --- | ---: | --- |
| `wells.geojson` | 1,481 | North Dakota Oil and Gas Division well shapefile. Includes Oasis, Whiting, and Enerplus. |
| `well_groups.geojson` | 521 expected | Pending original 100 m grouping export. |
| `illustrative_tie_ins.geojson` | 204 | Illustrative grouping and 300 m proximity-based tie-ins. |
| `historical_lines.geojson` | 691 | Simplified linework digitized from historical ONEOK mapping. |
| `candidate_gaps.geojson` | 4 | Candidate joins in the historical linework. |
| `compressors.geojson` | 6 | Supplied updated inventory with source and location quality fields. |
| `processing_plants.geojson` | 4 | Supplied complexes with per-feature source and inventory notes. |

<details>
<summary>Property keys observed in the supplied files</summary>

- `candidate_gaps.geojson` — `_umap_options`, `classification`, `description`, `distance_m`, `endpoint_deflections_deg`, `name`, `verified`
- `compressors.geojson` — `_umap_options`, `connection_status`, `county`, `description`, `facility_type`, `latitude`, `location_quality`, `longitude`, `name`, `operating_status`, `operator`, `source`, `source_url`, `state`
- `historical_lines.geojson` — `_umap_options`, `classification`, `method`, `name`, `source`, `source_segment_count`, `source_segment_names`, `trace_id`, `verified`
- `illustrative_tie_ins.geojson` — `_umap_options`, `api_numbers`, `classification`, `description`, `distance_to_historical_linework_m`, `group_diameter_m`, `group_id`, `grouping_method`, `historical_map_reference`, `illustrative_link_created`, `method`, `name`, `operator_groups`, `verified`, `well_count`, `well_names`
- `processing_plants.geojson` — `_umap_options`, `connection_status`, `county`, `description`, `facility_type`, `inventory_note`, `latitude`, `location_quality`, `longitude`, `name`, `operating_status`, `operator`, `plant_units`, `reported_plant_count`, `source`, `source_url`, `state`
- `wells.geojson` — `api_number`, `county`, `description`, `field`, `file_number`, `latitude`, `longitude`, `name`, `operator`, `operator_group`, `source`, `spud_date`, `status`, `well_type`

</details>
