chrome.devtools.panels.create(
  'Cueline',
  'icon.svg',
  'panel.html',
);

chrome.devtools.panels.elements.createSidebarPane('Cueline', (sidebar) => {
  sidebar.setPage('sidebar.html');
});
