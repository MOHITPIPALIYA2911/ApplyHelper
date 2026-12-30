const input = document.getElementById('url');
const status = document.getElementById('status');

chrome.storage.local.get('origin').then(({ origin }) => {
  input.value = origin || 'https://applyhelper.onrender.com';
});

document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const url = new URL(input.value.trim());
    if (!/^https?:$/.test(url.protocol)) throw new Error();
    await chrome.storage.local.set({ origin: url.origin });
    input.value = url.origin;
    status.textContent = 'Saved. Refresh your ApplyKit tab.';
  } catch {
    status.textContent = 'Enter a full address, like https://example.com';
  }
});
