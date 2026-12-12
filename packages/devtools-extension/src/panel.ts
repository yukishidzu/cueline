import { renderDevtoolsPanel } from '@cueline/devtools';
import { createExtensionTransport } from './extension-transport';

const root = document.getElementById('app');
if (root) {
  const transport = createExtensionTransport();
  const controller = renderDevtoolsPanel(root, transport, {
    dockMode: 'full',
    initialTab: 'builder',
  });
  window.addEventListener('pagehide', () => {
    controller.destroy();
    transport.destroy();
  });
}
