document.getElementById('open-dashboard')?.addEventListener('click', async () => {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const baseUrl = chrome.runtime.getURL('dashboard.html');
  const query =
    activeTab?.url && /^https?:\/\//i.test(activeTab.url)
      ? `?inspect=${encodeURIComponent(activeTab.url)}`
      : '';
  await chrome.tabs.create({ url: `${baseUrl}${query}` });
  window.close();
});
