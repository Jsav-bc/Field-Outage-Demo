import { createSimulation } from './simulation.js';
import { linkWellInventory, wellStatusLabels } from './well-inventory.js';
import { colors, createDemoMap, createReferenceMap, referenceLayers } from './map.js';

const byId = id => document.getElementById(id);

async function fetchData(file) {
  const response = await fetch(new URL(`../data/${file}`, import.meta.url));
  if (!response.ok) throw new Error(response.status === 404 ? 'File unavailable' : `HTTP ${response.status}`);
  return response.json();
}

function paragraph(text) {
  const element = document.createElement('p');
  element.textContent = text;
  return element;
}

function legend(entries) {
  byId('legend').replaceChildren(...entries.map(([label, color, kind]) => {
    const item = document.createElement('span');
    const sample = document.createElement('i');
    sample.className = kind;
    sample.setAttribute('aria-hidden', 'true');
    sample.style.setProperty('--swatch', color);
    item.append(sample, document.createTextNode(label));
    return item;
  }));
}

function showReferenceFeature(properties, spec, wellStatus) {
  const heading = document.createElement('h3');
  heading.textContent = properties.name ?? spec.label;
  const source = paragraph(`Source: ${properties.source ?? spec.source}`);
  const attributes = Object.entries(properties)
    .filter(([key]) => !key.startsWith('_') && key !== 'source')
    .map(([key, value]) => {
      const item = paragraph(`${key.replaceAll('_', ' ')}: ${typeof value === 'object' ? JSON.stringify(value) : value}`);
      item.className = 'attribute';
      return item;
    });
  const summary = wellStatus ? [wellStatus] : [];
  byId('reference-info').replaceChildren(heading, ...summary, source, ...attributes);
}

const layerControls = referenceLayers.map(spec => {
  const label = document.createElement('label');
  label.className = 'layer';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = true;
  checkbox.disabled = true;
  const caption = document.createElement('span');
  caption.textContent = `${spec.label} · Loading…`;
  label.append(checkbox, caption);
  byId('layers').append(label);
  return { checkbox, caption, spec };
});

const references = layerControls.map(async ({ checkbox, caption, spec }) => {
  try {
    const data = await fetchData(`${spec.file}.geojson`);
    if (data.type !== 'FeatureCollection' || !Array.isArray(data.features) ||
        data.features.some(feature => feature.type !== 'Feature' || !feature.geometry)) {
      throw new Error('Invalid GeoJSON FeatureCollection');
    }
    const count = data.features.length;
    const fields = [...new Set(data.features.flatMap(feature => Object.keys(feature.properties ?? {})))].sort();
    caption.textContent = `${spec.label} · ${count.toLocaleString()}${count === spec.count ? '' : ` (expected ${spec.count})`}`;
    caption.title = `Fields: ${fields.join(', ')}`;
    return { checkbox, data, spec };
  } catch (error) {
    checkbox.checked = false;
    caption.textContent = `${spec.label} · ${error.message}`;
    return null;
  }
});

async function start() {
  if (!window.L) throw new Error('Leaflet could not load. Check your connection and reload.');
  const [scenario, inventory] = await Promise.all([
    fetchData('demo_network.json'),
    references[referenceLayers.findIndex(spec => spec.file === 'wells')]
  ]);
  if (!inventory) throw new Error('The Chord well inventory is unavailable.');
  const { network, unmodeled } = linkWellInventory(scenario, inventory.data);
  const simulation = createSimulation(network);
  const wells = new Map(simulation.wells.map(well => [well.well_id, well]));
  const statusFor = id => wells.get(id)?.status ?? 'unmodeled';
  byId('unmodeled').textContent = unmodeled.toLocaleString();
  const assets = new Map([
    ...simulation.segments.map(segment => [segment.segment_id, segment]),
    ...simulation.compressors.map(compressor => [compressor.compressor_id, compressor])
  ]);
  const assetPicker = byId('asset');
  const toggle = byId('toggle');
  let selected = '';
  const demoMap = createDemoMap(simulation, select);
  let referenceMap;
  let inspectedWell;
  let view = 'demo';

  function select(id) {
    selected = id;
    assetPicker.value = id;
    render();
  }

  function render() {
    for (const [key, count] of Object.entries(simulation.evaluate())) byId(key).textContent = count.toLocaleString();
    demoMap.update(selected);
    referenceMap?.updateWells(statusFor);
    updateWellDetails();
    const asset = assets.get(selected);
    toggle.disabled = !asset;
    if (!asset) {
      toggle.textContent = 'Change operating state';
      byId('selected').replaceChildren(paragraph('Select an asset on the map or from the list.'));
      return;
    }
    const heading = document.createElement('h3');
    heading.textContent = asset.name ?? asset.compressor_name;
    const lines = [paragraph(`Operating state: ${asset.is_active ? 'Active' : 'Inactive'}`)];
    if (asset.segment_id) {
      lines.push(paragraph(`Availability: ${asset.is_available ? 'Available' : 'Unavailable'}`));
      if (asset.dependency_ids.length) {
        lines.push(paragraph(`Requires: ${asset.dependency_ids.map(id => assets.get(id).compressor_name).join(', ')}`));
      }
      toggle.textContent = asset.is_active ? 'Close segment' : 'Open segment';
    } else {
      lines.push(paragraph(`Dependent segments: ${asset.dependent_segment_ids.map(id => assets.get(id).name).join(', ')}`));
      toggle.textContent = asset.is_active ? 'Disable compressor' : 'Enable compressor';
    }
    byId('selected').replaceChildren(heading, ...lines);
  }

  for (const [id, asset] of assets) {
    assetPicker.add(new Option(asset.name ?? asset.compressor_name, id));
  }
  assetPicker.addEventListener('change', () => select(assetPicker.value));
  toggle.addEventListener('click', () => { simulation.toggle(selected); render(); });
  byId('reset').addEventListener('click', () => { simulation.reset(); render(); });

  function updateWellDetails() {
    if (inspectedWell) {
      inspectedWell.status.textContent = wellStatusLabels[statusFor(inspectedWell.id)];
    }
  }

  function inspectFeature(properties, spec) {
    inspectedWell = spec.file === 'wells' ? { id: properties.api_number, status: paragraph('') } : null;
    showReferenceFeature(properties, spec, inspectedWell?.status);
    updateWellDetails();
  }

  function showMap(nextView) {
    view = nextView;
    const demo = view === 'demo';
    for (const name of ['demo', 'reference']) {
      const active = view === name;
      byId(`show-${name}`).setAttribute('aria-pressed', active);
      byId(`${name}-map`).hidden = !active;

    }
    byId('reference-panel').hidden = demo;
    if (demo) {
      demoMap.show();
      legend([
        ['Connected branch', colors.blue, 'dot'], ['Available segment', colors.teal, 'line'],
        ['Compressor', colors.orange, 'square'], ['Processing plant', colors.green, 'square'],
        ['Affected or unavailable', colors.red, 'dot'], ['Baseline disconnected', colors.gray, 'dot']
      ]);
      return;
    }
    if (!referenceMap) {
      referenceMap = createReferenceMap();
      for (const reference of references) reference.then(result => {
        if (!result) return;
        const { data, spec, checkbox } = result;
        const setVisible = referenceMap.add(data, spec, properties => inspectFeature(properties, spec));
        if (spec.file === 'wells') referenceMap.updateWells(statusFor);
        checkbox.disabled = false;
        checkbox.addEventListener('change', () => setVisible(checkbox.checked));
      });
    }
    referenceMap.show();
    legend([
      ['Connected wells', colors.blue, 'dot'], ['Newly affected wells', colors.red, 'dot'],
      ['Baseline disconnected or unmodeled wells', colors.gray, 'dot'],
      ...referenceLayers.filter(spec => spec.file !== 'wells' && spec.file !== 'well_groups')
        .map(({ label, color, kind }) => [label, color, kind])
    ]);
  }

  byId('show-demo').addEventListener('click', () => showMap('demo'));
  byId('show-reference').addEventListener('click', () => showMap('reference'));
  window.addEventListener('resize', () => { if (view === 'demo') demoMap.show(); });
  render();
  showMap('demo');
}

start().catch(error => {
  const notice = byId('error');
  notice.textContent = `Unable to start the simulator. ${error.message}`;
  notice.hidden = false;
});
