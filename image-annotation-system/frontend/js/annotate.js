(() => {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const labelSelect = document.getElementById('labelSelect');
  const addLabelBtn = document.getElementById('addLabelBtn');
  const deleteBtn = document.getElementById('deleteBtn');
  const autoDetectBtn = document.getElementById('autoDetectBtn');
  const panToggleBtn = document.getElementById('panToggleBtn');
  const saveBtn = document.getElementById('saveBtn');
  // 新增：自动检测控制
  const modelSelect = document.getElementById('modelSelect');
  const confRange = document.getElementById('confRange');
  const iouRange = document.getElementById('iouRange');
  const confValue = document.getElementById('confValue');
  const iouValue = document.getElementById('iouValue');
  // 新增：审核与分类控件
  const acceptBtn = document.getElementById('acceptBtn');
  const rejectBtn = document.getElementById('rejectBtn');
  const classifyBtn = document.getElementById('classifyBtn');
  const categoryInfo = document.getElementById('categoryInfo');
  const categoryInput = document.getElementById('categoryInput');
  const saveCategoryBtn = document.getElementById('saveCategoryBtn');
  const clsModelSelect = document.getElementById('clsModelSelect');
  const polygonModeBtn = document.getElementById('polygonModeBtn');
  const polygonFinishBtn = document.getElementById('polygonFinishBtn');
  const polygonUndoBtn = document.getElementById('polygonUndoBtn');

  const params = new URLSearchParams(location.search);
  const imageId = parseInt(params.get('id') || '0', 10);

  // 低置信度高亮阈值
  const LOW_CONF = 0.40;

  const state = {
    image: null,
    imgEl: null,
    boxes: [], // normalized boxes: {x,y,w,h,label,id?,source,confidence?,status?}
    selectedIdx: -1,
    tool: 'draw', // 'draw' | 'pan' | 'move' | 'polygon'
    drawing: false,
    dragging: false,
    drawingPolygon: false,
    currentPolygon: [],
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  // 使用 Inter 字体以匹配整体风格
  ctx.font = '12px Inter, system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Cantarell, Noto Sans, sans-serif';

  function toScreen(xNorm, yNorm) {
    const W = state.image.width;
    const H = state.image.height;
    const x = xNorm * W * state.scale + state.offsetX;
    const y = yNorm * H * state.scale + state.offsetY;
    return { x, y };
  }

  function toNorm(xScreen, yScreen) {
    const W = state.image.width;
    const H = state.image.height;
    const x = (xScreen - state.offsetX) / (W * state.scale);
    const y = (yScreen - state.offsetY) / (H * state.scale);
    return { x, y };
  }

  async function loadLabels() {
    const res = await fetch('/api/labels');
    if (!res.ok) return;
    const data = await res.json();
    const labels = (data.labels || []).map(l => l.name);
    renderLabelOptions(labels);
  }

  function renderLabelOptions(labels) {
    labelSelect.innerHTML = '';
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = '(未选择)';
    labelSelect.appendChild(empty);
    labels.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      labelSelect.appendChild(opt);
    });
  }

  const newLabelInput = document.getElementById('newLabelInput');

  // 统一提示：Toast（带图标）
  const toastEl = document.getElementById('toast');
  function showToast(msg, type = 'info') {
    if (!toastEl) { alert(msg); return; }
    const iconName = type === 'success' ? 'check' : type === 'error' ? 'x' : type === 'warning' ? 'alert' : 'info';
    toastEl.innerHTML = `<svg class="icon" aria-hidden="true"><use href="/assets/icons.svg#${iconName}"/></svg><span>${msg}</span>`;
    toastEl.className = `toast show ${type}`;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { toastEl.className = 'toast'; toastEl.innerHTML = ''; }, 2000);
  }

  async function addLabel() {
    const name = (newLabelInput?.value || '').trim();
    if (!name) return showToast('请输入标签名称', 'error');
    const res = await fetch('/api/labels', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name })
    });
    if (res.ok) { newLabelInput.value = ''; loadLabels(); showToast('标签已创建', 'success'); } else { showToast('创建标签失败', 'error'); }
  }

  async function loadImageMeta() {
    const res = await fetch(`/api/image/${imageId}`);
    if (!res.ok) throw new Error('image_not_found');
    const data = await res.json();
    state.image = data.image;
    // 更新分类显示
    updateCategoryInfo();
    await drawImage(state.image.url);
    await loadLabels();
    await loadAnnotations();
  }

  function updateCategoryInfo() {
    const cat = state.image?.category;
    const conf = state.image?.category_confidence;
    if (categoryInfo) {
      if (cat) {
        categoryInfo.textContent = `当前类别：${cat} (${typeof conf === 'number' ? Number(conf).toFixed(2) : '—'})`;
      } else {
        categoryInfo.textContent = '当前类别：无';
      }
    }
    if (categoryInput && cat) {
      categoryInput.value = cat;
    }
  }

  async function drawImage(url) {
    const img = new Image();
    img.src = url;
    img.onload = () => {
      state.imgEl = img;
      canvas.width = Math.min(1000, img.width);
      canvas.height = Math.min(800, img.height);
      state.scale = Math.min(canvas.width / img.width, canvas.height / img.height);
      state.offsetX = 0; state.offsetY = 0;
      redraw();
    };
    img.onerror = () => { console.error('image_load_failed', url); showToast('图片加载失败', 'error'); };
  }

  function redraw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (state.imgEl && state.image) {
      const w = state.image.width * state.scale;
      const h = state.image.height * state.scale;
      ctx.drawImage(state.imgEl, state.offsetX, state.offsetY, w, h);
    }
    // draw boxes
    state.boxes.forEach((b, i) => {
      const isAI = b.source === 'ai';
      const lowConf = isAI && typeof b.confidence === 'number' && b.confidence < LOW_CONF;
      let stroke = '#28c76f';
      if (isAI) {
        if (b.status === 'rejected') stroke = '#ef4444';
        else if (b.status === 'accepted') stroke = '#22c55e';
        else if (lowConf) stroke = '#f59e0b';
        else stroke = '#0ea5e9';
      }
      if (i === state.selectedIdx) stroke = '#00a3ff';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lowConf ? 3 : 2;
    
      if (Array.isArray(b.points) && b.points.length >= 3) {
        const pts = b.points.map(p => toScreen(p[0], p[1]));
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = isAI ? 'rgba(14,165,233,0.12)' : 'rgba(40,199,111,0.12)';
        ctx.fill();
        const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
        const tlx = Math.min(...xs), tly = Math.min(...ys);
        if (b.label) {
          const confTxt = typeof b.confidence === 'number' ? ` (${Number(b.confidence).toFixed(2)})` : '';
          const statusTxt = isAI && b.status ? ` [${b.status}]` : '';
          const txt = `${b.label}${confTxt}${statusTxt}`;
          ctx.fillStyle = '#e6e6e6';
          ctx.fillText(txt, tlx + 4, tly + 14);
        }
      } else {
        const tl = toScreen(b.x - b.w/2, b.y - b.h/2);
        const br = toScreen(b.x + b.w/2, b.y + b.h/2);
        ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
        ctx.fillStyle = isAI ? 'rgba(14,165,233,0.12)' : 'rgba(40,199,111,0.12)';
        ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
        if (b.label) {
          const confTxt = typeof b.confidence === 'number' ? ` (${Number(b.confidence).toFixed(2)})` : '';
          const statusTxt = isAI && b.status ? ` [${b.status}]` : '';
          const txt = `${b.label}${confTxt}${statusTxt}`;
          ctx.fillStyle = '#e6e6e6';
          ctx.fillText(txt, tl.x + 4, tl.y + 14);
        }
      }
    });
    // 绘制正在编辑的多边形
    if (state.tool === 'polygon' && state.drawingPolygon && state.currentPolygon.length) {
      const pts = state.currentPolygon.map(p => toScreen(p[0], p[1]));
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.stroke();
      if (state.curX && state.curY) { // 光标连线预览
        ctx.beginPath();
        ctx.moveTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.lineTo(state.curX, state.curY);
        ctx.stroke();
      }
      ctx.fillStyle = '#f59e0b';
      pts.forEach(p => { ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill(); });
    }
  }

  function hitTest(x, y) {
    for (let i = state.boxes.length - 1; i >= 0; i--) {
      const b = state.boxes[i];
      const tl = toScreen(b.x - b.w/2, b.y - b.h/2);
      const br = toScreen(b.x + b.w/2, b.y + b.h/2);
      if (x >= tl.x && x <= br.x && y >= tl.y && y <= br.y) return i;
    }
    return -1;
  }

  function onMouseDown(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    if (state.tool === 'pan') {
      state.dragging = true; state.startX = sx; state.startY = sy; return;
    }
    if (state.tool === 'polygon') {
      state.selectedIdx = -1;
      const norm = toNorm(sx, sy);
      state.currentPolygon.push([norm.x, norm.y]);
      state.drawingPolygon = true;
      redraw();
      return;
    }
    const idx = hitTest(sx, sy);
    if (idx >= 0) {
      state.selectedIdx = idx; state.tool = 'move'; state.drawing = false;
      state.startX = sx; state.startY = sy; return;
    }
    state.selectedIdx = -1;
    state.drawing = true;
    state.startX = sx; state.startY = sy;
    state.curX = sx; state.curY = sy;
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    if (state.dragging) {
      state.offsetX += (sx - state.startX);
      state.offsetY += (sy - state.startY);
      state.startX = sx; state.startY = sy;
      redraw();
      return;
    }
    if (state.tool === 'polygon' && state.drawingPolygon) {
      state.curX = sx; state.curY = sy;
      redraw();
      return;
    }
    if (state.tool === 'move' && state.selectedIdx >= 0) {
      const b = state.boxes[state.selectedIdx];
      const dx = sx - state.startX; const dy = sy - state.startY;
      const tl = toScreen(b.x - b.w/2, b.y - b.h/2);
      const newTl = { x: tl.x + dx, y: tl.y + dy };
      const center = toNorm(newTl.x + (b.w*state.image.width*state.scale)/2, newTl.y + (b.h*state.image.height*state.scale)/2);
      b.x = center.x; b.y = center.y;
      const dxNorm = dx / (state.image.width * state.scale);
      const dyNorm = dy / (state.image.height * state.scale);
      if (Array.isArray(b.points) && b.points.length) {
        b.points = b.points.map(([px, py]) => [px + dxNorm, py + dyNorm]);
      }
      state.startX = sx; state.startY = sy;
      redraw();
      return;
    }
    if (state.drawing) {
      state.curX = sx; state.curY = sy;
      redraw();
      const start = toNorm(state.startX, state.startY);
      const end = toNorm(state.curX, state.curY);
      const x = (start.x + end.x) / 2;
      const y = (start.y + end.y) / 2;
      const w = Math.abs(end.x - start.x);
      const h = Math.abs(end.y - start.y);
      const tl = toScreen(x - w/2, y - h/2);
      const br = toScreen(x + w/2, y + h/2);
      ctx.strokeStyle = '#00a3ff'; ctx.lineWidth = 2;
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    }
  }

  function onMouseUp(e) {
    if (state.dragging) { state.dragging = false; return; }
    if (state.tool === 'polygon') { return; }
    if (!state.drawing) { state.tool = 'draw'; return; }
    const start = toNorm(state.startX, state.startY);
    const end = toNorm(state.curX, state.curY);
    const x = (start.x + end.x) / 2;
    const y = (start.y + end.y) / 2;
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    const label = labelSelect.value || null;
    state.boxes.push({ x, y, w, h, label, source: 'human', confidence: 1.0, status: 'pending' });
    state.drawing = false;
    redraw();
  }

  function onWheel(e) {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    const newScale = Math.min(3, Math.max(0.2, state.scale + delta));
    state.scale = newScale; redraw();
  }

  async function saveAnnotations() {
    if (!imageId) return;
    const payload = {
      boxes: state.boxes
        .filter(b => !b.id)
        .map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h, label: b.label || null, confidence: typeof b.confidence === 'number' ? b.confidence : 1.0, source: b.source || 'human', status: b.status || 'pending', points: b.points ? JSON.stringify(b.points) : null }))
    };
    if (payload.boxes.length === 0) { showToast('无新增标注需要保存', 'warning'); return; }
    const res = await fetch(`/api/annotate/${imageId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (res.ok) {
      showToast('已保存', 'success');
      await loadAnnotations();
    } else {
      const txt = await res.text().catch(()=> '');
      console.error('save_failed', txt);
      showToast('保存失败', 'error');
    }
  }

  async function deleteSelected() {
    const idx = state.selectedIdx;
    if (idx < 0) return;
    const id = state.boxes[idx].id;
    if (!id) { state.boxes.splice(idx, 1); state.selectedIdx = -1; redraw(); return; }
    const res = await fetch(`/api/annotation/${id}`, { method: 'DELETE' });
    if (res.ok) { state.boxes.splice(idx, 1); state.selectedIdx = -1; redraw(); }
  }

  async function loadAnnotations() {
    const res = await fetch(`/api/annotations/${imageId}`);
    if (res.ok) {
      const data = await res.json();
      state.boxes = (data.annotations || []).map(a => ({ x: a.x, y: a.y, w: a.w, h: a.h, label: a.label || null, id: a.id, source: a.source, confidence: a.confidence, status: a.status || 'pending', points: a.points ? JSON.parse(a.points) : null }));
      state.selectedIdx = -1;
      redraw();
    }
  }

  // 事件绑定
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  saveBtn && saveBtn.addEventListener('click', saveAnnotations);
  addLabelBtn && addLabelBtn.addEventListener('click', addLabel);
  deleteBtn && deleteBtn.addEventListener('click', deleteSelected);
  panToggleBtn && panToggleBtn.addEventListener('click', () => { state.tool = state.tool === 'pan' ? 'draw' : 'pan'; });

  // 多边形模式事件
  polygonModeBtn && polygonModeBtn.addEventListener('click', () => {
    state.tool = state.tool === 'polygon' ? 'draw' : 'polygon';
    state.drawingPolygon = false;
    state.currentPolygon = [];
    redraw();
  });
  polygonFinishBtn && polygonFinishBtn.addEventListener('click', () => {
    if (!state.currentPolygon || state.currentPolygon.length < 3) return showToast('至少需要3个点', 'warning');
    const pts = state.currentPolygon.slice();
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const minx = Math.min(...xs), maxx = Math.max(...xs);
    const miny = Math.min(...ys), maxy = Math.max(...ys);
    const x = (minx + maxx) / 2, y = (miny + maxy) / 2;
    const w = (maxx - minx), h = (maxy - miny);
    const label = labelSelect.value || null;
    state.boxes.push({ x, y, w, h, label, source: 'human', confidence: 1.0, status: 'pending', points: pts });
    state.drawingPolygon = false; state.currentPolygon = []; redraw();
  });
  polygonUndoBtn && polygonUndoBtn.addEventListener('click', () => {
    if (!state.currentPolygon || state.currentPolygon.length === 0) return;
    state.currentPolygon.pop(); redraw();
  });

  // 阈值显示与自动检测请求（新增加载态与错误提示）
  confRange && confRange.addEventListener('input', () => { if (confValue) confValue.textContent = Number(confRange.value).toFixed(2); });
  iouRange && iouRange.addEventListener('input', () => { if (iouValue) iouValue.textContent = Number(iouRange.value).toFixed(2); });

  autoDetectBtn && autoDetectBtn.addEventListener('click', async () => {
    if (!imageId) return;
    const model = modelSelect?.value || 'yolov8s.pt';
    const conf = parseFloat(confRange?.value || '0.35');
    const iou = parseFloat(iouRange?.value || '0.50');
    const payload = { model, conf, iou, clear_previous_ai: true };
    autoDetectBtn.disabled = true; const oldTxt = autoDetectBtn.textContent; autoDetectBtn.textContent = '检测中...';
    try {
      const res = await fetch(`/api/auto_detect/${imageId}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json();
        showToast(`自动检测完成，新增 ${data.count || 0} 个框`, 'success');
        await loadAnnotations();
      } else {
        const txt = await res.text().catch(()=> '');
        console.error('auto_detect_failed', txt);
        showToast('自动检测失败', 'error');
      }
    } catch (err) {
      console.error('auto_detect_exception', err);
      showToast('自动检测请求异常', 'error');
    } finally {
      autoDetectBtn.disabled = false; autoDetectBtn.textContent = oldTxt;
    }
  });

  // 新增：接受/拒绝 AI 标注
  if (acceptBtn) acceptBtn.addEventListener('click', async () => {
    const idx = state.selectedIdx;
    if (idx < 0) return showToast('请先选择一个框', 'warning');
    const b = state.boxes[idx];
    if (!b.id || b.source !== 'ai') return showToast('请选择来源为AI的框', 'warning');
    const res = await fetch(`/api/annotation/${b.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'accepted' }) });
    if (res.ok) { b.status = 'accepted'; redraw(); showToast('已接受 AI 框', 'success'); } else { showToast('更新失败', 'error'); }
  });

  if (rejectBtn) rejectBtn.addEventListener('click', async () => {
    const idx = state.selectedIdx;
    if (idx < 0) return showToast('请先选择一个框', 'warning');
    const b = state.boxes[idx];
    if (!b.id || b.source !== 'ai') return showToast('请选择来源为AI的框', 'warning');
    const res = await fetch(`/api/annotation/${b.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'rejected' }) });
    if (res.ok) { b.status = 'rejected'; redraw(); showToast('已拒绝 AI 框', 'success'); } else { showToast('更新失败', 'error'); }
  });

  // 新增：自动分类与保存分类
  if (classifyBtn) classifyBtn.addEventListener('click', async () => {
    if (!imageId) return;
    classifyBtn.disabled = true; const oldTxt = classifyBtn.textContent; classifyBtn.textContent = '分类中...';
    try {
      const model = clsModelSelect?.value || 'yolov8m-cls.pt';
      const res = await fetch(`/api/classify/${imageId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, imgsz: 224 }) });
      if (res.ok) {
        const data = await res.json();
        const info = data.classified?.category ? `${data.classified.category} (${Number(data.classified.category_confidence || 0).toFixed(2)})` : '无';
        state.image.category = data.classified?.category || null;
        state.image.category_confidence = data.classified?.category_confidence || 0;
        updateCategoryInfo();
        showToast(`自动分类：${info}`, 'success');
      } else {
        const txt = await res.text();
        console.error('classify_failed', txt);
        showToast('自动分类失败', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('分类请求异常', 'error');
    } finally {
      classifyBtn.disabled = false; classifyBtn.textContent = oldTxt;
    }
  });

  if (saveCategoryBtn) saveCategoryBtn.addEventListener('click', async () => {
    const val = (categoryInput?.value || '').trim();
    if (!val) return showToast('请输入类别', 'warning');
    const res = await fetch(`/api/image/${imageId}/category`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category: val, confidence: state.image?.category_confidence ?? 1.0 }) });
    if (res.ok) { showToast('分类已保存', 'success'); state.image.category = val; updateCategoryInfo(); } else { showToast('保存失败', 'error'); }
  });

  // 键盘快捷键（作用域内，可访问状态与方法）
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName : '';
    if (['INPUT','SELECT','TEXTAREA'].includes(tag)) return;
    const k = e.key.toLowerCase();
    if (k === 'p') { state.tool = 'pan'; e.preventDefault(); }
    else if (k === 'd') { state.tool = 'draw'; e.preventDefault(); }
    else if (k === 'g') { state.tool = 'polygon'; state.drawingPolygon = false; state.currentPolygon = []; redraw(); e.preventDefault(); }
    else if (k === 's') { saveAnnotations(); e.preventDefault(); }
    else if (k === 'a') { acceptBtn && acceptBtn.click(); e.preventDefault(); }
    else if (k === 'r') { rejectBtn && rejectBtn.click(); e.preventDefault(); }
    else if (k === 'c') { classifyBtn && classifyBtn.click(); e.preventDefault(); }
    if (e.key === 'Delete') { deleteSelected(); e.preventDefault(); }
  });

  if (imageId) {
    loadImageMeta().catch(err => { console.error(err); showToast('无法加载图片', 'error'); });
  } else {
    showToast('缺少图片ID', 'error');
  }
})();