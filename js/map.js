const colors = {
  connected: '#2466aa',
  affected: '#b6293e',
  baseline: '#526375',
  unmodeled: '#919ca8',
  trace: '#087e73',
  assumed: '#7f438c',
  tie: '#a5510f',
  compressor: '#d47b1a',
  plant: '#258357',
  closed: '#b6293e',
  highlight: '#152738'
};

export const referenceLayers = [
  { file: 'well_groups', label: 'Grouped wells', color: '#526375', source: 'Supplied proximity grouping' },
  { file: 'historical_lines', label: 'Historical linework', color: '#4c79a3', source: 'Digitized historical ONEOK mapping' },
  { file: 'illustrative_tie_ins', label: 'Illustrative tie-in inventory', color: '#b76438', dashed: true, source: 'Supplied proximity groups and tie-ins' },
  { file: 'candidate_gaps', label: 'Candidate gap closures', color: '#657581', dashed: true, source: 'Supplied candidate joins' },
  { file: 'compressors', label: 'Compressor inventory', color: '#a7652d', source: 'Public records and historical mapping' },
  { file: 'processing_plants', label: 'Processing facility inventory', color: '#557a65', source: 'Public records' }
];

const location = ([longitude, latitude]) => [latitude, longitude];

function marker(point, asset, color) {
  return L.marker(location(point), {
    alt: asset.name,
    title: asset.name,
    icon: L.divIcon({
      className: `facility ${asset.type}`, iconSize: [20, 20],
      html: ''
    }),
    pane: 'scenarioFacilities',
    bubblingMouseEvents: false
  }).on('add', event => {
    event.target.getElement().style.setProperty('--asset-color', color);
  });
}

function tooltip(layer, name) {
  const label = document.createElement('span');
  label.textContent = name;
  return layer.bindTooltip(label);
}

export function createMap(network, { onAsset, onWell, onReference }) {
  const map = L.map('network-map', { scrollWheelZoom: false }).setView([47.75, -103.4], 9);
  for (const [name, zIndex] of Object.entries({
    referenceLines: 390, scenarioHit: 410, scenarioLines: 415,
    wells: 435, direction: 440, scenarioFacilities: 560
  })) map.createPane(name).style.zIndex = zIndex;

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  const overlays = {
    routes: L.layerGroup().addTo(map),
    ties: L.layerGroup().addTo(map),
    assumed: L.layerGroup().addTo(map),
    facilities: L.layerGroup().addTo(map),
    wellPoints: L.layerGroup().addTo(map)
  };
  const arrows = L.layerGroup().addTo(map);
  const assetLayers = new Map();
  const wellLayers = new Map();
  const bounds = L.latLngBounds([]);
  let directionalAssets = [];

  function bindAssetInteraction(layer, asset) {
    // Double taps on an asset are state changes, while double taps on the basemap zoom.
    tooltip(layer, asset.name)
      .on('click', () => onAsset(asset))
      .on('dblclick', L.DomEvent.stopPropagation);
  }

  for (const asset of [...network.segments, ...network.tieIns]) {
    const isTie = asset.type === 'tie-in';
    const isAssumed = !isTie && asset.kind !== 'trace';
    const overlay = isTie ? 'ties' : isAssumed ? 'assumed' : 'routes';
    const color = isTie ? colors.tie : isAssumed ? colors.assumed : colors.trace;
    const points = asset.coordinates.map(location);
    // Keep hit targets below the painted lines so a visible stroke wins where assets overlap.
    const hitTarget = L.polyline(points, {
      pane: 'scenarioHit', weight: 20, opacity: 0, bubblingMouseEvents: false
    }).addTo(overlays[overlay]);
    const layer = L.polyline(points, { pane: 'scenarioLines', bubblingMouseEvents: false }).addTo(overlays[overlay]);
    bindAssetInteraction(hitTarget, asset);
    bindAssetInteraction(layer, asset);
    assetLayers.set(asset.id, { layer, color, overlay, dashArray: isTie ? '3 5' : isAssumed ? '8 6' : null });
    for (const point of points) bounds.extend(point);
  }

  for (const asset of [...network.compressors, ...network.plants]) {
    const node = network.nodes.get(asset.node_id ?? asset.inlet_id);
    const color = colors[asset.type];
    const layer = marker(node.coordinates, asset, color).addTo(overlays.facilities);
    bindAssetInteraction(layer, asset);
    assetLayers.set(asset.id, { layer, color, overlay: 'facilities' });
  }

  for (const well of network.wells.values()) {
    const layer = L.circleMarker(location(well.coordinates), {
      pane: 'wells', radius: well.tie ? 5 : 3, color: '#fff', weight: 1,
      fillOpacity: well.tie ? 1 : .75, bubblingMouseEvents: false
    }).addTo(overlays.wellPoints);
    layer.on('click', () => onWell(well));
    wellLayers.set(well.id, layer);
  }
  if (bounds.isValid()) map.fitBounds(bounds, { padding: [25, 25], maxZoom: 12 });

  function drawDirection() {
    arrows.clearLayers();
    for (const asset of directionalAssets) {
      const display = assetLayers.get(asset.id);
      if (!asset.coordinates || !map.hasLayer(overlays[display.overlay])) continue;
      const points = asset.coordinates.map(point => map.project(location(point)).subtract(map.getPixelOrigin()));
      let start;
      let end;
      let longest = 0.25;
      for (let i = 1; i < points.length; i++) {
        const length = points[i].distanceTo(points[i - 1]);
        if (length > longest) {
          longest = length;
          start = points[i - 1];
          end = points[i];
        }
      }
      if (!start) continue;
      const unit = end.subtract(start).divideBy(longest);
      const perpendicular = L.point(-unit.y, unit.x);
      const tip = start.add(end).divideBy(2).add(unit.multiplyBy(4));
      const base = tip.subtract(unit.multiplyBy(9));
      const pointsOnMap = [base.add(perpendicular.multiplyBy(4)), tip, base.subtract(perpendicular.multiplyBy(4))]
        .map(point => map.layerPointToLatLng(point));
      L.polyline(pointsOnMap, { pane: 'direction', interactive: false, color: '#172c3a', weight: 2.5 })
        .addTo(arrows);
    }
  }
  map.on('zoomend', drawDirection);

  return {
    addReference(data, spec) {
      const layer = L.geoJSON(data, {
        pane: 'referenceLines',
        style: { color: spec.color, weight: 2, opacity: .56, dashArray: spec.dashed ? '4 5' : null },
        pointToLayer(feature, latlng) {
          return L.circleMarker(latlng, {
            pane: 'referenceLines', radius: 6, color: spec.color, weight: 2, fillOpacity: .25
          });
        },
        onEachFeature(feature, featureLayer) {
          featureLayer.on('click', () => onReference(feature.properties ?? {}, spec));
        }
      });
      overlays[spec.file] = layer;
    },
    setVisible(key, visible) {
      const layer = overlays[key];
      if (visible) layer.addTo(map);
      else map.removeLayer(layer);
      drawDirection();
    },
    update(selected, related) {
      const activeId = selected?.id;
      const relatedIds = new Set(related.map(asset => asset.id));
      for (const [id, display] of assetLayers) {
        const asset = network.assets.get(id);
        const highlighted = id === activeId;
        const color = asset.active ? display.color : colors.closed;
        if (asset.type === 'compressor' || asset.type === 'plant') {
          const element = display.layer.getElement();
          if (element) {
            element.style.setProperty('--asset-color', color);
            element.classList.toggle('selected', highlighted || relatedIds.has(id));
          }
        } else {
          display.layer.setStyle({
            color, weight: highlighted ? 7 : relatedIds.has(id) ? 5 : 3,
            opacity: highlighted || relatedIds.has(id) ? 1 : .85,
            dashArray: asset.active ? display.dashArray : '6 4'
          });
        }
      }
      for (const well of network.wells.values()) {
        wellLayers.get(well.id).setStyle({
          fillColor: colors[well.status],
          color: well.id === activeId ? colors.highlight : '#fff',
          weight: well.id === activeId ? 2.5 : 1
        });
      }
      directionalAssets = [...new Set([selected, ...related])].filter(asset => asset && network.assets.has(asset.id));
      drawDirection();
    }
  };
}
