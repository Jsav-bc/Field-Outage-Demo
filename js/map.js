export const colors = {
  blue: '#2364a3', orange: '#c26613', green: '#21744d',
  red: '#bd3435', gray: '#657581', teal: '#127180'
};

function square(latlng, color, title) {
  return L.marker(latlng, {
    alt: title ?? 'Facility',
    icon: L.divIcon({
      className: 'facility', iconSize: [22, 22],
      html: '',
    })
  }).on('add', event => event.target.getElement().style.setProperty('--asset-color', color));
}

export function createDemoMap(simulation, select) {
  const map = L.map('demo-map', { crs: L.CRS.Simple, zoomSnap: 0.25, maxZoom: 5 });
  const bounds = [[-4, -8], [111, 138]];
  const segmentLayers = new Map();
  const compressorLayers = new Map();
  const wellLayers = new Map();
  const nodes = new Map(simulation.junctions.map(node => [node.node_id, node]));
  const location = asset => [asset.latitude, asset.longitude];

  function tooltip(layer, name) {
    return layer.bindTooltip(document.createTextNode(name).textContent);
  }

  for (const segment of simulation.segments) {
    const line = L.polyline(segment.geometry.coordinates.map(([x, y]) => [y, x]), {
      weight: 7
    }).addTo(map);
    tooltip(line, segment.name).on('click', () => select(segment.segment_id));
    segmentLayers.set(segment.segment_id, line);
  }
  for (const group of simulation.groups) {
    const anchor = nodes.get(group.connection_node_id);
    const marker = L.circleMarker(location(anchor), { radius: 6, weight: 2, color: '#fff', fillOpacity: 1 }).addTo(map);
    marker.bindTooltip(() => `${group.name} · ${group.well_count} wells · ${group.status}`);
    wellLayers.set(group.group_id, [marker]);
  }
  for (const well of simulation.wells) {
    const marker = L.circleMarker(location(well), {
      radius: 3.2, weight: 1, color: '#fff', fillOpacity: 1
    }).addTo(map);
    tooltip(marker, well.well_name);
    wellLayers.get(well.group_id).push(marker);
  }
  for (const plant of simulation.plants) {
    tooltip(square(location(nodes.get(plant.node_id)), colors.green, plant.plant_name).addTo(map), plant.plant_name);
  }
  for (const compressor of simulation.compressors) {
    const marker = square(location(compressor), colors.orange, compressor.compressor_name).addTo(map);
    tooltip(marker, compressor.compressor_name).on('click', () => select(compressor.compressor_id));
    compressorLayers.set(compressor.compressor_id, marker);
  }

  return {
    show() { map.invalidateSize().fitBounds(bounds, { padding: [15, 15] }); },
    update(selected) {
      for (const segment of simulation.segments) {
        segmentLayers.get(segment.segment_id).setStyle({
          color: segment.is_available ? colors.teal : colors.red,
          dashArray: segment.is_available ? null : '7 6',
          weight: segment.segment_id === selected ? 10 : 7
        });
      }
      for (const compressor of simulation.compressors) {
        const marker = compressorLayers.get(compressor.compressor_id).getElement();
        marker.style.setProperty('--asset-color', compressor.is_active ? colors.orange : colors.red);
        marker.style.outline = compressor.compressor_id === selected ? '2px solid #142c37' : '';
      }
      for (const group of simulation.groups) {
        const color = { connected: colors.blue, affected: colors.red, baseline: colors.gray }[group.status];
        for (const marker of wellLayers.get(group.group_id)) marker.setStyle({ fillColor: color });
      }
    }
  };
}

export const referenceLayers = [
  { file: 'wells', label: 'Chord wells', count: 1481, color: colors.blue, kind: 'dot', source: 'North Dakota Oil and Gas Division well shapefile' },
  { file: 'well_groups', label: 'Grouped wells', count: 521, color: colors.gray, kind: 'dot', source: 'Illustrative 100 m well grouping' },
  { file: 'historical_lines', label: 'Historical linework', count: 691, color: colors.blue, kind: 'line', source: 'Digitized from historical ONEOK infrastructure mapping' },
  { file: 'illustrative_tie_ins', label: 'Illustrative tie-ins', count: 204, color: colors.orange, kind: 'dashed', source: 'Illustrative proximity analysis with 100 m well grouping and a 300 m tie-in limit' },
  { file: 'candidate_gaps', label: 'Candidate gap closures', count: 4, color: colors.gray, kind: 'dashed', source: 'Candidate joins in historical mapping' },
  { file: 'compressors', label: 'Compressor stations', count: 6, color: colors.orange, kind: 'square', source: 'Public records and historical ONEOK mapping' },
  { file: 'processing_plants', label: 'Processing complexes', count: 4, color: colors.green, kind: 'square', source: 'Public records' }
];

export function createReferenceMap() {
  const map = L.map('reference-map').setView([47.75, -103.4], 9);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  return {
    show() { map.invalidateSize(); },
    add(data, spec, select) {
      const layer = L.geoJSON(data, {
        style: { color: spec.color, weight: 3, dashArray: spec.kind === 'dashed' ? '6 6' : null },
        pointToLayer(feature, latlng) {
          return spec.kind === 'square' ? square(latlng, spec.color, feature.properties?.name) :
            L.circleMarker(latlng, { radius: 4, weight: 1, color: '#fff', fillColor: spec.color, fillOpacity: 1 });
        },
        onEachFeature(feature, featureLayer) {
          featureLayer.on('click', () => select(feature.properties ?? {}));
        }
      }).addTo(map);
      return visible => visible ? layer.addTo(map) : map.removeLayer(layer);
    }
  };
}
