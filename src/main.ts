import { watchUpdates } from './updates';
import { packaged } from './android';
import { createApp } from 'vue';
import App from './App.vue';
import './design.css';
import './layout.css';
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

installRipple();

function installRipple() {
  const HOSTS =
    'button, [role="button"], .btn, .chip, .nav-item, .fab-circle, .tt-course, .today-class-item, .resume-card, .subject-card, .settings-row';
  document.addEventListener('pointerdown', (e) => {
    const target = e.target as Element | null;
    const el = target && target.closest ? (target.closest(HOSTS) as HTMLElement | null) : null;
    if (!el || (el as HTMLButtonElement).disabled) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const size = Math.max(rect.width, rect.height) * 1.6;
    const ink = document.createElement('span');
    ink.className = 'ripple';
    ink.style.width = ink.style.height = size + 'px';
    ink.style.left = e.clientX - rect.left - size / 2 + 'px';
    ink.style.top = e.clientY - rect.top - size / 2 + 'px';
    el.classList.add('ripple-host');
    el.appendChild(ink);
    const drop = () => ink.remove();
    ink.addEventListener('animationend', drop);
    window.setTimeout(drop, 700);
  });
}
