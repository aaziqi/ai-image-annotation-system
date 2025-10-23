(() => {
  const fileInput = document.getElementById('fileInput');
  const uploadBtn = document.getElementById('uploadBtn');
  const imageList = document.getElementById('imageList');
  const statusEl = document.getElementById('uploadStatus');

  async function fetchImages() {
    try {
      const res = await fetch('/api/images');
      const data = await res.json();
      renderImages(data.images || []);
    } catch (err) {
      console.error('Fetch images error:', err);
    }
  }

  function renderImages(images) {
    imageList.innerHTML = '';
    images.forEach(img => {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <img src="${img.url}" alt="${img.filename}" />
        <div class="meta">
          <div class="name">${img.filename}</div>
          <div class="size">${img.width}x${img.height}</div>
        </div>
        <div class="actions">
          <a class="btn" href="/annotate?id=${img.id}">标注</a>
        </div>
      `;
      imageList.appendChild(card);
    });
  }

  async function uploadFiles() {
    const files = fileInput.files;
    if (!files || files.length === 0) {
      statusEl.textContent = '请选择文件后再上传';
      statusEl.className = 'status error';
      return;
    }
    const formData = new FormData();
    Array.from(files).forEach(f => formData.append('files[]', f));
    statusEl.textContent = '上传中...';
    statusEl.className = 'status';
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.error) {
        statusEl.textContent = `上传失败：${data.error}`;
        statusEl.className = 'status error';
      } else {
        statusEl.textContent = '上传成功';
        statusEl.className = 'status success';
        fetchImages();
        fileInput.value = '';
      }
    } catch (err) {
      console.error('Upload error:', err);
      statusEl.textContent = '上传失败，请重试';
      statusEl.className = 'status error';
    }
  }

  uploadBtn.addEventListener('click', uploadFiles);
  fetchImages();
})();