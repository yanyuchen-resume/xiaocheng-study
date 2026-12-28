import {createApp} from 'vue'
import App from './App.vue'
import './design.css'
import './layout.css'
import {start} from './store'
start().then(()=>createApp(App).mount('#app')).catch(()=>{document.querySelector('#app')!.textContent='无法读取本机档案，请检查存储权限和版本。未覆盖原数据。'})
