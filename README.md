# Chord Energy Midstream Outage Impact Simulator

A static Leaflet proof of concept for McKenzie County, North Dakota. One map shows real well and facility locations, historical references, and a focused hypothetical scenario.

The scenario models 63 real wells across 28 of the 204 groups documented in the supplied tie-ins. The other 1,418 wells remain visible as unmodeled. The scenario uses 73 segments drawn from historical traces and two independently controlled compressors. The 20 added feeder groups reuse the existing scenario routes without new assumed joins. Purple dashed lines identify assumed connections, including equipment connections and joins between traces. No new assumed link exceeds approximately 2 km. The supplied candidate gaps remain available as a reference layer.

## Run locally

From the repository root, run `python3 -m http.server 3000` and visit `http://localhost:3000/`. Leaflet and OpenStreetMap tiles require an internet connection.

## Try an outage

Click or tap a modeled line or facility to toggle its operating state and view its details. Choose an asset in the sidebar to inspect it before making a change. Click a well or a reference feature to inspect it.

- At baseline, 62 of 63 modeled wells can reach an operating plant. One is disconnected at baseline.
- Close the **GROUP-0158 well tie-in** to isolate its two wells. Click the line again to reopen it.
- Take either plant offline. The two wells in **GROUP-0158** retain a path to the other plant. With both plants offline, all 62 previously connected wells become newly affected.
- Use **Reset** to restore the baseline after combining outages.

The engine checks directed reachability backwards from active processing destinations. Modeled gas moves downstream from well tie-ins through open segments and from compressor suction to discharge. A compressor can be upstream or downstream of a given segment. This evaluates connectivity without calculating pressures, flow rates, capacity, or production volumes.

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
