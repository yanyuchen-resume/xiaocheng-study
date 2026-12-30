import { watchUpdates } from './updates';
import { packaged } from './android';
import { createApp } from 'vue';
import App from './App.vue';
import './design.css';
import './layout.css';
import './system.css';
import './motion';
import { start } from './store';
start()
  .then(() => createApp(App).mount('#app'))
  .catch(() => {
    document.querySelector('#app')!.textContent =
      '无法读取本机档案，请检查存储权限和版本。未覆盖原数据。';
  });
if (!packaged && import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then(watchUpdates)
    .catch(() => alert('离线缓存未启用，请检查浏览器权限'));
