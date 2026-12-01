import { wellStatusLabels } from './well-inventory.js';

export const colors = {
  blue: '#2364a3', orange: '#c26613', green: '#21744d',
  red: '#bd3435', gray: '#657581', teal: '#127180'
};

const wellColors = {
  connected: colors.blue, affected: colors.red, baseline: colors.gray, unmodeled: colors.gray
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
  const branches = new Map();
  const branchLayers = new Map();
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
    const id = group.connection_node_id;
    const branch = branches.get(id) ?? { firstGroup: group, wellCount: 0 };
    branch.wellCount += group.well_count;
    branches.set(id, branch);
  }
  for (const [id, { firstGroup, wellCount }] of branches) {
    const node = nodes.get(id);
    const marker = L.circleMarker(location(node), { radius: 7, weight: 2, color: '#fff', fillOpacity: 1 }).addTo(map);
    marker.bindTooltip(() => {
      const label = document.createElement('span');
      label.textContent = `${node.label} · ${wellCount} wells · ${wellStatusLabels[firstGroup.status]}`;
      return label;
    });
    branchLayers.set(id, marker);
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
      for (const [id, { firstGroup }] of branches) {
        branchLayers.get(id).setStyle({ fillColor: wellColors[firstGroup.status] });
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
  const wellMarkers = new Map();
  map.createPane('wellPoints').style.zIndex = '450';
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  return {
    show() { map.invalidateSize(); },
    updateWells(statusFor) {
      for (const [id, marker] of wellMarkers) {
        marker.setStyle({ fillColor: wellColors[statusFor(id)] });
      }
    },
    add(data, spec, select) {
      const isWells = spec.file === 'wells';
      const layer = L.geoJSON(data, {
        style: { color: spec.color, weight: 3, dashArray: spec.kind === 'dashed' ? '6 6' : null },
        pointToLayer(feature, latlng) {
          return spec.kind === 'square' ? square(latlng, spec.color, feature.properties?.name) :
            L.circleMarker(latlng, {
              pane: isWells ? 'wellPoints' : 'overlayPane', radius: 4, weight: 1,
              color: '#fff', fillColor: spec.color, fillOpacity: 1
            });
        },
        onEachFeature(feature, featureLayer) {
          if (isWells) wellMarkers.set(feature.properties.api_number, featureLayer);
          featureLayer.on('click', () => select(feature.properties ?? {}));
        }
      }).addTo(map);
      return visible => visible ? layer.addTo(map) : map.removeLayer(layer);
    }
  };
}
