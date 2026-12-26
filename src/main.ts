import { createApp } from 'vue'
import App from './App.vue'
import { session } from './lib/session'
import { startTheme } from './lib/theme'
import { publishEasings } from './motion/spring'
import './styles.css'

startTheme()
publishEasings()
createApp(App).mount('#app')
void session.start()
