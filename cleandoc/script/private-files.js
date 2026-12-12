(function () {
  'use strict';

  async function fetchFile(path) {
    if (!path) throw new Error('Missing file address');
    const url = new URL(path, window.location.origin);
    if (url.origin !== window.location.origin || url.username || url.password) {
      throw new Error('File addresses must be on this site');
    }
    url.searchParams.delete('token');
    const token = localStorage.getItem('cleanDocToken');
    if (!token) throw new Error('Please sign in again.');
    return fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'same-origin',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store'
    });
  }

  async function getBlob(path) {
    const response = await fetchFile(path);
    if (!response.ok) throw new Error(response.status === 401 ? 'Please sign in again.' : 'Unable to load this file.');
    return response.blob();
  }

  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name || 'CleanDoc-file';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function bindDownload(anchor, path, name, onError) {
    anchor.href = '#';
    if (name) anchor.setAttribute('download', name);
    let pending = false;
    anchor.addEventListener('click', async event => {
      event.preventDefault();
      if (pending) return;
      pending = true;
      anchor.setAttribute('aria-busy', 'true');
      try {
        saveBlob(await getBlob(path), anchor.getAttribute('download') || name);
      } catch (error) {
        onError(error.message);
      } finally {
        pending = false;
        anchor.removeAttribute('aria-busy');
      }
    });
  }

  window.CleanDocPrivateFiles = Object.freeze({ fetch: fetchFile, blob: getBlob, save: saveBlob, bindDownload });
})();
