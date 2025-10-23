(() => {
  const params = new URLSearchParams(location.search);
  const imageId = parseInt(params.get('id') || '0', 10);
  const exportLink = document.getElementById('exportJson');

  function updateLinks() {
    if (!exportLink) return;
    exportLink.href = `/api/export/${imageId}?format=json`;
  }

  updateLinks();
})();