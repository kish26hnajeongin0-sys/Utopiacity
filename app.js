'use strict';

const TF_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
const MN_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js';
const EXTRACTOR = 'mobilenet-v2-alpha1-l2-square-v1';
const CLASSES = 4, EPOCHS = 50, MAX_SAMPLES = 100, HIDDEN_UNITS = 32;
const LOCAL_KEY = 'wayin-model-v2';
const DATA_DB = 'wayin-lab-v3';

let labDB = null, saveQueue = Promise.resolve();
const $ = id => document.getElementById(id);
const video = $('video'), canvas = $('overlay'), ctx = canvas.getContext('2d');

// Default Class Names
const names = ['정문 (중앙 현관)', '후문 (운동장 측)', '서측 출입구 (행정동)', '동측 출입구 (강당·체육관)'];
const data = Array.from({ length: CLASSES }, () => []);

// Default Campus Map Coordinates & Wayfinding Routes (Customizable in Lab)
let mapConfig = {
  entrances: [
    { x: 300, y: 275 }, // Class 0: 정문
    { x: 300, y: 45 },  // Class 1: 후문
    { x: 85,  y: 165 }, // Class 2: 서측
    { x: 515, y: 165 }  // Class 3: 동측
  ],
  destinations: {
    office:  { name: '행정실 / 교무실 (본관 1층)', x: 210, y: 185, ud: '경사로 및 엘리베이터 이용 가능 (무장애 동선)' },
    meeting: { name: '방문객 상담실 (본관 2층)', x: 240, y: 125, ud: '중앙 엘리베이터 탑승 후 2층 우측 복도' },
    event:   { name: '강당 · 체육관 (동관)',     x: 445, y: 125, ud: '단차 없는 평지 연결 통로 이용' }
  },
  routes: {
    0: {
      office:  ['정문 중앙 현관으로 진입합니다.', '로비 안내데스크 좌측 복도를 따라 20m 직진하면 본관 1층 행정실이 있습니다.'],
      meeting: ['정문 중앙 현관 진입 후 정면 중앙 엘리베이터(또는 계단)를 이용해 2층으로 이동합니다.', '2층 내린 후 우측 방문객 상담실로 입장하세요.'],
      event:   ['정문 진입 후 우측 연결 복도(필로티 통로)를 따라 동관 방향으로 이동합니다.', '동관 1층 안내 표지판을 따라 강당·체육관으로 진입하세요.']
    },
    1: {
      office:  ['후문(운동장 측) 진입 후 중앙 중정을 가로질러 본관 건물로 들어옵니다.', '1층 중앙 로비 우측에 행정실이 위치해 있습니다.'],
      meeting: ['후문 진입 후 본관 후면 출입구를 통해 2층으로 올라갑니다.', '중앙 복도 안내 사인을 따라 방문객 상담실로 이동하세요.'],
      event:   ['후문 진입 후 좌측(동쪽) 보행로를 따라 이동하면 동관 체육관 입구와 바로 연결됩니다.']
    },
    2: {
      office:  ['서측 출입구(행정동)로 들어오면 바로 우측에 행정실 및 교무실이 위치해 있습니다.'],
      meeting: ['서측 출입구 진입 후 좌측 계단 또는 중앙 엘리베이터로 2층에 올라갑니다.', '본관 2층 중앙 복도 방면 방문객 상담실로 이동하세요.'],
      event:   ['서측 출입구 진입 후 1층 메인 복도를 따라 동쪽 끝까지 직진합니다.', '연결 통로를 건너 동관 강당·체육관으로 이동하세요.']
    },
    3: {
      office:  ['동측 출입구 진입 후 연결 통로를 지나 본관 1층 중앙 로비 방면으로 직진합니다.', '로비 좌측에 행정실이 있습니다.'],
      meeting: ['동측 출입구에서 본관 방향으로 이동한 뒤 중앙 엘리베이터로 2층에 올라갑니다.', '2층 우측 방문객 상담실을 이용하세요.'],
      event:   ['동측 출입구로 진입하면 바로 강당 및 체육관 로비와 연결됩니다.']
    }
  }
};

// Multilingual Dictionary (Universal Design)
const I18N = {
  ko: {
    hero_eye: 'MACHINE LEARNING × WAYFINDING DESIGN',
    hero_title: '공간을 이해하고, 길을 찾다.',
    hero_desc: '사진으로 학교 출입구를 분류하는 지도 학습 AI와 캠퍼스 웨이파인딩(Wayfinding) 지도를 연결한 학생 주도 건축·인공지능 프로젝트입니다.',
    tab_lab: '01 머신러닝 학습 실험실',
    tab_visitor: '02 방문객 동선 안내',
    sec1_title: '출입구 이미지 입력',
    sec1_desc: '카메라로 촬영하거나 기기에서 출입구 사진을 업로드하세요.',
    empty_cam: '카메라를 켜거나 사진을 선택해 주세요',
    btn_cam_on: '카메라 켜기',
    btn_cam_off: '카메라 끄기',
    btn_photo: '사진 업로드',
    vis_cls_title: 'AI 현재 위치 인식',
    vis_cls_desc: '출입구 사진을 입력하면 학습된 AI가 현재 위치를 추정합니다.',
    btn_predict: '현재 사진으로 위치 인식',
    btn_live: '실시간 카메라 인식',
    vis_map_title: '캠퍼스 웨이파인딩 지도 및 동선 안내',
    vis_map_desc: 'AI가 인식한 현재 위치에서 목적지까지의 최적 동선을 지도 위에 표시합니다.',
    lbl_curr: '현재 출입구 위치',
    lbl_dest: '방문 목적지'
  },
  en: {
    hero_eye: 'MACHINE LEARNING × WAYFINDING DESIGN',
    hero_title: 'Understand Space, Find Your Way.',
    hero_desc: 'A student-led architecture & AI project connecting supervised entrance image classification with an interactive campus wayfinding map.',
    tab_lab: '01 ML Training Lab',
    tab_visitor: '02 Visitor Wayfinding',
    sec1_title: 'Entrance Image Input',
    sec1_desc: 'Capture with camera or upload a photo of the building entrance.',
    empty_cam: 'Turn on camera or upload an image',
    btn_cam_on: 'Start Camera',
    btn_cam_off: 'Stop Camera',
    btn_photo: 'Upload Photo',
    vis_cls_title: 'AI Location Recognition',
    vis_cls_desc: 'Input an entrance photo to classify your current location.',
    btn_predict: 'Identify Location',
    btn_live: 'Live Recognition',
    vis_map_title: 'Campus Wayfinding Map & Route',
    vis_map_desc: 'Displays the recommended accessible route from your recognized entrance to your destination.',
    lbl_curr: 'Current Entrance',
    lbl_dest: 'Destination'
  },
  vi: {
    hero_eye: 'MACHINE LEARNING × WAYFINDING DESIGN',
    hero_title: 'Thấu hiểu không gian, Tìm lối đi.',
    hero_desc: 'Dự án kiến trúc & AI của học sinh kết hợp phân loại lối vào bằng học máy với bản đồ chỉ đường khuôn viên trường.',
    tab_lab: '01 Phòng thí nghiệm AI',
    tab_visitor: '02 Hướng dẫn Khách thăm',
    sec1_title: 'Nhập hình ảnh lối vào',
    sec1_desc: 'Chụp ảnh bằng camera hoặc tải ảnh lối vào tòa nhà lên.',
    empty_cam: 'Vui lòng bật camera hoặc chọn ảnh',
    btn_cam_on: 'Bật Camera',
    btn_cam_off: 'Tắt Camera',
    btn_photo: 'Tải ảnh lên',
    vis_cls_title: 'Nhận diện vị trí bằng AI',
    vis_cls_desc: 'Nhập ảnh lối vào để AI dự đoán vị trí hiện tại của bạn.',
    btn_predict: 'Nhận diện vị trí',
    btn_live: 'Nhận diện trực tiếp',
    vis_map_title: 'Bản đồ chỉ đường & Lộ trình',
    vis_map_desc: 'Hiển thị lộ trình tối ưu từ lối vào hiện tại đến điểm đến của bạn trên bản đồ.',
    lbl_curr: 'Vị trí lối vào hiện tại',
    lbl_dest: 'Mục đích / Điểm đến'
  }
};

document.querySelectorAll('.lang-switch button').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.lang-switch button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const dict = I18N[btn.dataset.lang] || I18N.ko;
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });
  };
});

let tf = null, extractor = null, initialization = null, featureSize = 0, model = null, modelMeta = null;
let target = 5, mode = 'collect', busy = false, stream = null, cameraRequest = 0;
let photoReady = false, live = false, timer = null;

const say = msg => $('status').textContent = msg;
const percent = v => Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : '—';
const total = () => data.reduce((n, a) => n + a.length, 0);
const activeNames = () => modelMeta?.names ?? names;
const sourceReady = () => photoReady || (!!stream && video.readyState >= 2 && video.videoWidth > 0);

function make(tag, props = {}, parent) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'text') el.textContent = v;
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, String(v));
  }
  if (parent) parent.append(el);
  return el;
}

/* ==================== 1. CLASS CARDS & LABELING ==================== */
function drawClasses() {
  $('classes').replaceChildren();
  for (let c = 0; c < CLASSES; c++) {
    const card = make('div', { class: 'class-card' }, $('classes'));
    const head = make('div', { class: 'class-top' }, card);
    make('span', { class: 'class-letter', text: `CLASS ${String.fromCharCode(65 + c)}` }, head);
    const count = make('span', { class: 'class-count' }, head);
    make('strong', { id: `count${c}`, text: '0' }, count);
    count.append(' / ');
    make('span', { id: `goal${c}`, text: String(target) }, count);

    const inp = make('input', { id: `name${c}`, maxlength: 28, value: names[c], 'aria-label': `클래스 ${c + 1} 이름` }, card);
    const record = make('button', { id: `record${c}`, text: '현재 화면/사진 추가' }, card);
    const upload = make('button', { id: `upload${c}`, class: 'secondary', text: '파일 여러 장 선택 추가' }, card);
    const remove = make('button', { id: `remove${c}`, class: 'text-button', text: '마지막 1장 삭제' }, card);
    const file = make('input', { id: `files${c}`, type: 'file', accept: 'image/*', multiple: '', hidden: '' }, card);

    inp.onchange = () => {
      const val = inp.value.trim();
      if (!val || names.some((n, i) => i !== c && n === val)) {
        inp.value = names[c];
        say('클래스 이름은 비어 있거나 중복될 수 없습니다.');
        return;
      }
      names[c] = val;
      refreshLabels();
      renderMaps();
      controls();
      void saveDataset();
    };

    record.onclick = () => runExclusive(async () => {
      if (!sourceReady()) throw new Error('먼저 카메라를 켜거나 사진을 업로드하세요.');
      if (data[c].length >= MAX_SAMPLES) throw new Error('클래스별 최대 100장까지 가능합니다.');
      say(`[${names[c]}] 이미지 특징 추출 중…`);
      const f = await extract(getSource());
      data[c].push(f);
      dataChanged();
      await saveDataset();
      say(`✅ [${names[c]}] 저장 완료 (현재 ${data[c].length}장)`);
    });

    upload.onclick = () => file.click();
    file.onchange = () => {
      const list = Array.from(file.files);
      file.value = '';
      if (list.length) runExclusive(() => addFiles(c, list));
    };

    remove.onclick = () => {
      if (busy || !data[c].length) return;
      data[c].pop();
      dataChanged();
      void saveDataset();
      say(`[${names[c]}] 마지막 데이터를 삭제했습니다.`);
      controls();
    };
  }
}

function refreshLabels() {
  const labels = activeNames();
  const prevConfirmed = $('confirmed').value;
  $('probs').replaceChildren();
  $('confirmed').replaceChildren();
  $('editClassSelect').replaceChildren();

  make('option', { value: '', text: '출입구 선택 (AI 인식 시 자동 선택)' }, $('confirmed'));

  labels.forEach((name, c) => {
    const row = make('div', { class: 'prob' }, $('probs'));
    const label = make('label', {}, row);
    make('span', { id: `label${c}`, text: name }, label);
    make('output', { id: `p${c}`, text: '—' }, label);
    make('meter', { id: `m${c}`, min: 0, max: 1, value: 0 }, row);

    make('option', { value: String(c), text: name }, $('confirmed'));
    make('option', { value: String(c), text: `CLASS ${String.fromCharCode(65 + c)}: ${names[c]}` }, $('editClassSelect'));
  });

  if (prevConfirmed !== '' && labels[Number(prevConfirmed)]) {
    $('confirmed').value = prevConfirmed;
  }
  loadRouteEditor();
  updateVisitorGuide();
}

/* ==================== 2. INTERACTIVE SVG WAYFINDING MAP ==================== */
function buildBaseCampusSVG(svgEl, interactiveMode) {
  svgEl.replaceChildren();
  const ns = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };

  svgEl.append(el('rect', { x: 15, y: 15, width: 570, height: 290, rx: 14, fill: '#f7f6fc', stroke: '#dcd8ee', 'stroke-width': 2 }));
  svgEl.append(el('rect', { x: 375, y: 205, width: 185, height: 80, rx: 10, fill: '#e6f4ec', stroke: '#bfe3ce' }));
  const pgText = el('text', { x: 467, y: 249, 'text-anchor': 'middle', fill: '#357a55', 'font-size': 11, 'font-weight': 700 });
  pgText.textContent = '운동장 / 야외 광장';
  svgEl.append(pgText);

  svgEl.append(el('rect', { x: 140, y: 95, width: 220, height: 130, rx: 10, fill: '#ebe8f8', stroke: '#40378c', 'stroke-width': 2 }));
  const b1 = el('text', { x: 250, y: 155, 'text-anchor': 'middle', fill: '#29245f', 'font-size': 13, 'font-weight': 800 });
  b1.textContent = '본관 (행정동 · 교실동)';
  svgEl.append(b1);

  svgEl.append(el('rect', { x: 390, y: 95, width: 120, height: 95, rx: 10, fill: '#ebe8f8', stroke: '#40378c', 'stroke-width': 2 }));
  const b2 = el('text', { x: 450, y: 146, 'text-anchor': 'middle', fill: '#29245f', 'font-size': 12, 'font-weight': 800 });
  b2.textContent = '동관 (강당·체육관)';
  svgEl.append(b2);

  svgEl.append(el('rect', { x: 360, y: 132, width: 30, height: 22, fill: '#dcd6f5', stroke: '#40378c', 'stroke-width': 1.5 }));

  Object.entries(mapConfig.destinations).forEach(([key, dest]) => {
    const isSelected = !interactiveMode && $('destination').value === key;
    const g = el('g', {});
    g.append(el('circle', {
      cx: dest.x, cy: dest.y, r: isSelected ? 11 : 7,
      fill: isSelected ? '#1b7f46' : '#65a882', stroke: '#fff', 'stroke-width': 2
    }));
    const lbl = el('text', {
      x: dest.x, y: dest.y - 12, 'text-anchor': 'middle',
      fill: isSelected ? '#125c32' : '#4a6b58', 'font-size': isSelected ? 11.5 : 10, 'font-weight': 800
    });
    lbl.textContent = dest.name.split(' (')[0];
    g.append(lbl);
    svgEl.append(g);
  });

  if (!interactiveMode && $('confirmed').value !== '') {
    const idx = Number($('confirmed').value);
    const destKey = $('destination').value;
    const startPt = mapConfig.entrances[idx];
    const endPt = mapConfig.destinations[destKey];
    if (startPt && endPt) {
      const midX = startPt.x;
      const midY = endPt.y;
      const d = `M ${startPt.x} ${startPt.y} L ${midX} ${midY} L ${endPt.x} ${endPt.y}`;
      svgEl.append(el('path', { d, class: 'route-line' }));
    }
  }

  const labels = activeNames();
  mapConfig.entrances.forEach((pt, idx) => {
    const isCurrent = (!interactiveMode && $('confirmed').value === String(idx)) ||
                      (interactiveMode && $('editClassSelect').value === String(idx));
    const g = el('g', { class: 'entrance-node' });
    if (isCurrent) {
      g.append(el('circle', { cx: pt.x, cy: pt.y, r: 19, fill: '#d71936', opacity: '0.2' }));
    }
    g.append(el('circle', {
      cx: pt.x, cy: pt.y, r: isCurrent ? 12 : 9,
      fill: isCurrent ? '#d71936' : '#40378c', stroke: '#fff', 'stroke-width': 2.5
    }));
    const code = el('text', {
      x: pt.x, y: pt.y + 4, 'text-anchor': 'middle',
      fill: '#fff', 'font-size': 10, 'font-weight': 800
    });
    code.textContent = String.fromCharCode(65 + idx);
    g.append(code);

    const nameTag = el('text', {
      x: pt.x, y: pt.y + 24, 'text-anchor': 'middle',
      fill: isCurrent ? '#d71936' : '#29245f', 'font-size': 11, 'font-weight': 800
    });
    nameTag.textContent = labels[idx] || names[idx];
    g.append(nameTag);

    if (!interactiveMode) {
      g.onclick = () => {
        $('confirmed').value = String(idx);
        renderMaps();
        updateVisitorGuide();
      };
    }
    svgEl.append(g);
  });

  if (interactiveMode) {
    svgEl.onclick = e => {
      const rect = svgEl.getBoundingClientRect();
      const x = Math.round(((e.clientX - rect.left) / rect.width) * 600);
      const y = Math.round(((e.clientY - rect.top) / rect.height) * 320);
      const clsIdx = Number($('editClassSelect').value || 0);
      mapConfig.entrances[clsIdx] = { x: Math.max(30, Math.min(570, x)), y: Math.max(30, Math.min(290, y)) };
      renderMaps();
      void saveDataset();
    };
  }
}

function renderMaps() {
  buildBaseCampusSVG($('labMapSvg'), true);
  buildBaseCampusSVG($('visitorMapSvg'), false);
}

function loadRouteEditor() {
  const c = Number($('editClassSelect').value || 0);
  const d = $('editDestSelect').value || 'office';
  const steps = mapConfig.routes[c]?.[d] || [];
  $('editRouteText').value = steps.join('\n');
  renderMaps();
}

$('editClassSelect').onchange = loadRouteEditor;
$('editDestSelect').onchange = loadRouteEditor;
$('saveRouteBtn').onclick = () => {
  const c = Number($('editClassSelect').value || 0);
  const d = $('editDestSelect').value || 'office';
  const lines = $('editRouteText').value.split('\n').map(s => s.trim()).filter(Boolean);
  if (!mapConfig.routes[c]) mapConfig.routes[c] = {};
  mapConfig.routes[c][d] = lines.length ? lines : ['안내 표지판을 따라 목적지로 이동하세요.'];
  void saveDataset();
  updateVisitorGuide();
  say(`✅ [${names[c]}] 지도 좌표 및 안내 경로가 저장되었습니다.`);
};

function updateVisitorGuide() {
  const cVal = $('confirmed').value;
  const dVal = $('destination').value;
  const box = $('guideResult');
  box.replaceChildren();

  if (cVal === '') {
    make('strong', { text: '출입구 위치를 먼저 인식하거나 지도에서 선택하세요' }, box);
    make('p', { text: '상단에서 출입구 사진을 촬영·업로드하여 AI 위치 인식을 실행하거나, 위 캠퍼스 지도의 출입구 핀(A~D)을 클릭하면 목적지까지의 동선이 안내됩니다.' }, box);
    return;
  }

  const cIdx = Number(cVal);
  const fromName = activeNames()[cIdx] || names[cIdx];
  const destObj = mapConfig.destinations[dVal];
  const steps = mapConfig.routes[cIdx]?.[dVal] || ['학교 안내데스크의 안내를 받으세요.'];

  make('strong', { text: `📍 ${fromName} → ${destObj.name}` }, box);
  const ol = make('ol', {}, box);
  steps.forEach(s => make('li', { text: s }, ol));
  make('span', { class: 'ud-tag', text: `♿ 유니버설 디자인 안내: ${destObj.ud}` }, box);
}

$('confirmed').onchange = () => { renderMaps(); updateVisitorGuide(); };
$('destination').onchange = () => { renderMaps(); updateVisitorGuide(); };

/* ==================== 3. TENSORFLOW.JS & MOBILENET ==================== */
function loadScript(url, globalName) {
  return new Promise((resolve, reject) => {
    if (window[globalName]) return resolve(window[globalName]);
    const s = make('script', { src: url, crossorigin: 'anonymous' }, document.head);
    s.onload = () => window[globalName] ? resolve(window[globalName]) : reject(new Error(`${globalName} 로드 실패`));
    s.onerror = () => { s.remove(); reject(new Error('AI 라이브러리 다운로드 실패. 인터넷 연결을 확인하세요.')); };
  });
}

async function initialize() {
  if (extractor && tf) return;
  if (initialization) return initialization;
  initialization = (async () => {
    say('MobileNet 특징 추출 AI 모델을 불러오는 중…');
    tf = await loadScript(TF_URL, 'tf');
    try { await tf.setBackend('webgl'); await tf.ready(); } catch { await tf.setBackend('cpu'); await tf.ready(); }
    const mn = await loadScript(MN_URL, 'mobilenet');
    extractor = await mn.load({ version: 2, alpha: 1.0 });
    const blank = make('canvas', { width: 224, height: 224 });
    const t = extractor.infer(blank, true);
    featureSize = t.size;
    t.dispose();
  })();
  try { await initialization; } catch (e) { extractor = null; throw e; } finally { initialization = null; }
}

function fitImage(source, size) {
  const w = source.videoWidth || source.naturalWidth || source.width;
  const h = source.videoHeight || source.naturalHeight || source.height;
  if (!w || !h) throw new Error('이미지 크기를 읽을 수 없습니다.');
  const out = make('canvas', { width: size, height: size });
  const c = out.getContext('2d');
  c.fillStyle = '#808080';
  c.fillRect(0, 0, size, size);
  const scale = Math.min(size / w, size / h);
  c.drawImage(source, (size - w * scale) / 2, (size - h * scale) / 2, w * scale, h * scale);
  return out;
}

async function extract(source) {
  const image = fitImage(source, 224);
  await initialize();
  return tf.tidy(() => {
    const f = extractor.infer(image, true).flatten();
    return Float32Array.from(f.div(f.norm().add(1e-8)).dataSync());
  });
}

/* ==================== 4. CAMERA & FILE INPUT ==================== */
function getSource() { return photoReady ? canvas : video; }

function showPhoto(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const scale = Math.min(1, 1024 / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  photoReady = true;
  video.hidden = true;
  canvas.hidden = false;
  $('emptyView').hidden = true;
  $('cue').textContent = '사진 입력 완료';
  controls();
}

async function readImage(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('이미지 파일을 읽을 수 없습니다.')); img.src = url; });
    return img;
  } finally { URL.revokeObjectURL(url); }
}

$('photo').onclick = () => $('photoFile').click();
$('photoFile').onchange = () => {
  const file = $('photoFile').files[0];
  $('photoFile').value = '';
  if (file) runExclusive(async () => {
    const img = await readImage(file);
    stopCamera();
    showPhoto(img);
    say('사진 업로드 완료! 학습 클래스에 추가하거나 방문객 모드에서 위치를 인식하세요.');
  });
};

async function addFiles(c, files) {
  let ok = 0;
  const list = files.slice(0, MAX_SAMPLES - data[c].length);
  for (let i = 0; i < list.length; i++) {
    say(`[${names[c]}] 사진 ${i + 1}/${list.length} 특징 추출 중…`);
    try {
      const img = await readImage(list[i]);
      data[c].push(await extract(img));
      ok++;
      dataChanged();
      controls();
      if (tf) await tf.nextFrame();
    } catch {}
  }
  await saveDataset();
  say(`✅ [${names[c]}] ${ok}장 추가 완료 (총 ${data[c].length}장)`);
}

$('start').onclick = () => runExclusive(async () => {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('이 브라우저에서는 카메라를 지원하지 않습니다. 사진 업로드를 이용하세요.');
  const token = ++cameraRequest;
  const acquired = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
  if (token !== cameraRequest) { acquired.getTracks().forEach(t => t.stop()); return; }
  stream = acquired;
  photoReady = false;
  video.srcObject = stream;
  video.hidden = false;
  canvas.hidden = true;
  $('emptyView').hidden = true;
  await video.play();
  $('cue').textContent = '카메라 ON';
  say('카메라가 켜졌습니다. 아래 클래스 버튼을 눌러 출입구 장면을 기록하세요.');
});

function stopCamera() {
  cameraRequest++;
  stopLive();
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  video.srcObject = null;
  video.hidden = true;
  canvas.hidden = !photoReady;
  $('emptyView').hidden = photoReady;
  $('cue').textContent = photoReady ? '사진 입력 완료' : '카메라 OFF';
  controls();
}
$('stop').onclick = () => { stopCamera(); say('카메라를 껐습니다.'); };

/* ==================== 5. SUPERVISED TRAINING & PREDICTION ==================== */
function buildModel(dim) {
  const m = tf.sequential();
  m.add(tf.layers.dense({ inputShape: [dim], units: HIDDEN_UNITS, activation: 'relu', kernelRegularizer: tf.regularizers.l2({ l2: 0.0001 }) }));
  m.add(tf.layers.dense({ units: CLASSES, activation: 'softmax' }));
  return m;
}

function splitData() {
  const train = [], val = [];
  data.forEach((rows, label) => {
    const shuffled = rows.map(x => ({ x, label }));
    tf.util.shuffle(shuffled);
    const n = Math.max(1, Math.round(shuffled.length * 0.2));
    val.push(...shuffled.slice(0, n));
    train.push(...shuffled.slice(n));
  });
  return { train, val };
}

function tensors(rows) {
  const flat = new Float32Array(rows.length * featureSize);
  rows.forEach((r, i) => flat.set(r.x, i * featureSize));
  const x = tf.tensor2d(flat, [rows.length, featureSize]);
  const y = tf.tidy(() => tf.oneHot(tf.tensor1d(rows.map(r => r.label), 'int32'), CLASSES));
  return { x, y };
}

function evaluate(m, rows, x) {
  return tf.tidy(() => {
    const idx = m.predict(x).argMax(-1).dataSync();
    return rows.filter((r, i) => r.label === idx[i]).length / rows.length;
  });
}

$('train').onclick = () => runExclusive(async () => {
  if (data.some(d => d.length < target)) throw new Error(`모든 클래스에 최소 ${target}장 이상의 사진을 모으세요.`);
  $('training').textContent = '신경망 학습 준비 중…';
  $('progress').value = 0;
  await initialize();
  const { train, val } = splitData();
  const tr = tensors(train), va = tensors(val);
  let candidate = buildModel(featureSize);

  try {
    candidate.compile({ optimizer: tf.train.adam(0.003), loss: 'categoricalCrossentropy', metrics: ['accuracy'] });
    await candidate.fit(tr.x, tr.y, {
      epochs: EPOCHS,
      batchSize: Math.min(8, train.length),
      shuffle: true,
      validationData: [va.x, va.y],
      callbacks: {
        onEpochEnd: async (epoch, logs) => {
          $('progress').value = epoch + 1;
          $('trainAcc').textContent = percent(logs.acc ?? logs.accuracy);
          $('valAcc').textContent = percent(logs.val_acc ?? logs.val_accuracy);
          $('training').textContent = `지도 학습 진행 중: ${epoch + 1} / ${EPOCHS} Epoch`;
          await tf.nextFrame();
        }
      }
    });

    const meta = {
      names: [...names],
      counts: data.map(d => d.length),
      trainCount: train.length,
      valCount: val.length,
      trainAccuracy: evaluate(candidate, train, tr.x),
      valAccuracy: evaluate(candidate, val, va.x),
      dim: featureSize,
      origin: '직접 학습한 모델'
    };
    model?.dispose();
    model = candidate;
    modelMeta = meta;
    candidate = null;

    try { localStorage.setItem(LOCAL_KEY, packModel()); } catch {}

    refreshLabels();
    $('training').textContent = `✅ 학습 완료! (검증 정확도 ${percent(meta.valAccuracy)})`;
    selectTab('predict');
    say('모델 학습이 완료되어 방문객 동선 안내 탭으로 이동했습니다!');
  } finally {
    tr.x.dispose(); tr.y.dispose(); va.x.dispose(); va.y.dispose();
    candidate?.dispose();
  }
});

async function predictImage() {
  if (!model || !sourceReady()) throw new Error('학습된 모델과 사진(또는 카메라)이 필요합니다.');
  const f = await extract(getSource());
  const probs = tf.tidy(() => Array.from(model.predict(tf.tensor2d(f, [1, featureSize])).dataSync()));
  const sorted = probs.map((p, i) => ({ p, i })).sort((a, b) => b.p - a.p);
  const best = sorted[0];
  const uncertain = best.p < 0.60;
  const label = activeNames()[best.i];

  probs.forEach((p, c) => {
    if ($('p' + c)) { $('p' + c).textContent = percent(p); $('m' + c).value = p; }
  });

  $('prediction').textContent = uncertain ? `인식 불확실 (${label} 추정)` : label;
  $('predictionNote').textContent = `신뢰도 ${percent(best.p)} · 아래 지도에서 동선을 확인하세요.`;
  $('cameraPrediction').textContent = `${label} (${percent(best.p)})`;
  $('cameraPrediction').hidden = false;

  $('confirmed').value = String(best.i);
  renderMaps();
  updateVisitorGuide();
}

$('predict').onclick = () => runExclusive(async () => {
  await predictImage();
  say('AI 위치 인식이 완료되어 지도에 추천 동선을 표시했습니다.');
});

function stopLive() { live = false; clearTimeout(timer); timer = null; controls(); }
async function liveTick() {
  if (!live || !stream || mode !== 'predict') return;
  if (!busy) {
    busy = true; controls();
    try { await predictImage(); } catch (e) { stopLive(); say(e.message); } finally { busy = false; controls(); }
  }
  if (live) timer = setTimeout(liveTick, 850);
}
$('live').onclick = () => {
  if (live) { stopLive(); say('실시간 인식을 중지했습니다.'); return; }
  if (!stream || !model) return;
  live = true; controls(); liveTick();
};

/* ==================== 6. INDEXEDDB & LOCALSTORAGE PERSISTENCE ==================== */
function openDatasetDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB 미지원'));
    const req = indexedDB.open(DATA_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('lab');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function saveDataset() {
  if (!labDB) return Promise.resolve();
  const snapshot = {
    version: 2,
    names: [...names],
    target,
    mapConfig,
    rows: data.map(arr => arr.map(v => Array.from(v)))
  };
  saveQueue = saveQueue.then(() => new Promise((resolve, reject) => {
    const tx = labDB.transaction('lab', 'readwrite');
    tx.objectStore('lab').put(snapshot, 'dataset');
    tx.oncomplete = () => {
      $('datasetStatus').textContent = `💾 자동 저장 완료 (총 ${total()}장 특징 벡터 및 지도 설정 보관 중)`;
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  })).catch(() => {
    $('datasetStatus').textContent = '⚠️ 브라우저 저장 공간 제한으로 임시 메모리에만 유지됩니다.';
  });
  return saveQueue;
}

async function restoreDataset() {
  labDB = await openDatasetDB();
  const saved = await new Promise((resolve, reject) => {
    const tx = labDB.transaction('lab', 'readonly');
    const req = tx.objectStore('lab').get('dataset');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  if (!saved) {
    $('datasetStatus').textContent = '저장 준비 완료: 출입구 사진을 추가하면 자동으로 브라우저에 저장됩니다.';
    return;
  }
  if (Array.isArray(saved.names)) {
    saved.names.forEach((n, i) => { names[i] = n; if ($('name' + i)) $('name' + i).value = n; });
  }
  if (Array.isArray(saved.rows)) {
    saved.rows.forEach((arr, i) => {
      data[i].length = 0;
      arr.forEach(v => data[i].push(new Float32Array(v)));
    });
  }
  if (saved.target) { target = saved.target; $('target').value = target; }
  if (saved.mapConfig) { mapConfig = saved.mapConfig; }
  $('datasetStatus').textContent = `📂 이전 학습 데이터 복원 완료 (총 ${total()}장)`;
}

function packModel() {
  const weights = tf.tidy(() => model.getWeights().map(t => Array.from(t.dataSync())));
  return JSON.stringify({ format: 'wayin-v2', extractor: EXTRACTOR, meta: modelMeta, mapConfig, weights });
}

async function unpackModel(json, origin) {
  const obj = JSON.parse(json);
  const m = obj.meta;
  await initialize();
  const shapes = [[m.dim, HIDDEN_UNITS], [HIDDEN_UNITS], [HIDDEN_UNITS, CLASSES], [CLASSES]];
  const candidate = buildModel(featureSize);
  const tensorsList = obj.weights.map((w, i) => tf.tensor(w, shapes[i]));
  candidate.setWeights(tensorsList);
  tensorsList.forEach(t => t.dispose());
  model?.dispose();
  model = candidate;
  modelMeta = { ...m, origin };
  if (obj.mapConfig) mapConfig = obj.mapConfig;
  refreshLabels();
  renderMaps();
  controls();
}

$('saveLocal').onclick = () => runExclusive(async () => {
  localStorage.setItem(LOCAL_KEY, packModel());
  say('✅ 학습된 AI 모델과 지도 설정을 이 브라우저에 저장했습니다.');
});
$('loadLocal').onclick = () => runExclusive(async () => {
  const raw = localStorage.getItem(LOCAL_KEY);
  if (!raw) throw new Error('저장된 모델이 없습니다.');
  await unpackModel(raw, '브라우저 저장 모델');
  selectTab('predict');
  say('✅ 저장된 모델을 불러왔습니다.');
});
$('exportModel').onclick = () => runExclusive(async () => {
  const blob = new Blob([packModel()], { type: 'application/json' });
  const a = make('a', { href: URL.createObjectURL(blob), download: 'wayin-model-map.json' }, document.body);
  a.click(); a.remove();
  say('모델 및 지도 설정 파일(wayin-model-map.json)을 다운로드했습니다.');
});
$('importModel').onclick = () => $('modelFile').click();
$('modelFile').onchange = () => {
  const f = $('modelFile').files[0]; $('modelFile').value = '';
  if (f) runExclusive(async () => { await unpackModel(await f.text(), '가져온 모델 파일'); selectTab('predict'); say('✅ 모델 파일을 불러왔습니다.'); });
};
$('resetModel').onclick = () => {
  if (!confirm('저장된 모델을 삭제할까요?')) return;
  model?.dispose(); model = null; modelMeta = null;
  localStorage.removeItem(LOCAL_KEY);
  controls();
  say('모델을 초기화했습니다.');
};
$('resetData').onclick = () => {
  if (!confirm('수집한 모든 학습 데이터를 초기화할까요?')) return;
  data.forEach(a => a.length = 0);
  dataChanged();
  void saveDataset();
  controls();
  say('수집 데이터를 모두 초기화했습니다.');
};

/* ==================== 7. UI CONTROLS & BOOT ==================== */
function dataChanged() {
  if (modelMeta) $('training').textContent = '⚠️ 데이터가 변경되었습니다. 다시 학습해 주세요.';
}

function controls() {
  $('start').disabled = busy || !!stream;
  $('stop').disabled = !stream;
  $('photo').disabled = busy;
  for (let c = 0; c < CLASSES; c++) {
    $('count' + c).textContent = data[c].length;
    $('goal' + c).textContent = target;
    $('name' + c).disabled = busy || total() > 0;
    $('record' + c).disabled = busy || !sourceReady() || data[c].length >= MAX_SAMPLES;
    $('upload' + c).disabled = busy || data[c].length >= MAX_SAMPLES;
    $('remove' + c).disabled = busy || !data[c].length;
  }
  const readyToTrain = data.every(d => d.length >= target);
  $('train').disabled = busy || !readyToTrain;
  $('trainHelp').textContent = `목표: 클래스별 ${target}장 이상 필요 (현재: ${data.map(d => d.length).join(' / ')}장)`;
  $('predict').disabled = busy || !model || !sourceReady() || live;
  $('live').disabled = !live && (busy || !stream || !model);
  $('live').textContent = live ? '실시간 인식 중지' : '실시간 카메라 인식';
  $('saveLocal').disabled = busy || !model;
  $('exportModel').disabled = busy || !model;
  $('loadLocal').disabled = busy || !localStorage.getItem(LOCAL_KEY);
  $('resetModel').disabled = busy || (!model && !localStorage.getItem(LOCAL_KEY));
  $('modelInfo').textContent = modelMeta
    ? `활성 모델: ${modelMeta.origin} (검증 정확도 ${percent(modelMeta.valAccuracy)})`
    : '아직 학습된 모델이 없습니다. [01 머신러닝 학습 실험실]에서 먼저 학습시키세요.';
}

function selectTab(next) {
  mode = next;
  stopLive();
  ['collect', 'predict'].forEach(k => {
    const sel = k === mode;
    $(k + 'Panel').hidden = !sel;
    $(k + 'Tab').setAttribute('aria-selected', String(sel));
  });
  renderMaps();
  controls();
}
$('collectTab').onclick = () => selectTab('collect');
$('predictTab').onclick = () => selectTab('predict');

function changeTarget(n) {
  target = Math.max(2, Math.min(100, Number(n) || 5));
  $('target').value = target;
  controls();
  void saveDataset();
}
$('target').onchange = () => changeTarget($('target').value);
[3, 5, 10].forEach(n => $('goal' + n).onclick = () => changeTarget(n));

async function runExclusive(fn) {
  if (busy) return;
  stopLive();
  busy = true;
  controls();
  try { await fn(); } catch (e) { say(`⚠️ ${e.message || e}`); } finally { busy = false; controls(); }
}

async function boot() {
  drawClasses();
  try { await restoreDataset(); } catch {}
  refreshLabels();
  renderMaps();
  const savedModel = localStorage.getItem(LOCAL_KEY);
  if (savedModel) {
    try { await unpackModel(savedModel, '자동 복원된 모델'); } catch {}
  }
  controls();
}
boot();
