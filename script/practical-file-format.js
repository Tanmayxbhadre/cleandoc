(() => {
  const printButton = document.getElementById('print-index');
  if (!printButton) return;
  printButton.hidden = false;
  printButton.addEventListener('click', () => window.print());
})();
