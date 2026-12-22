if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), { scope: './' })
      .catch((error) => console.error('Pill Tracker could not set up offline access.', error));
  });
}
