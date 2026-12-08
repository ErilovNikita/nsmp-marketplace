import Antd from 'ant-design-vue'
import { NsmpVueComponents } from '@minitwiks/nsmp-vue-components'
import '@minitwiks/nsmp-vue-components/style.css'
import '@iframe-resizer/child'
import {createApp} from 'vue'
import App from './App.vue'
import { createInitVariableFromEnv,initializeJsApi} from '@minitwiks/js-api'

import './styles/global.css'

const mock = {} 
const params = createInitVariableFromEnv(import.meta.env)

initializeJsApi(mock, params)
  .then(jsApi => {
    const app = createApp(App)

    app.use(Antd)
    app.use(NsmpVueComponents)

    app.provide('jsApi', jsApi)
    app.mount('#app')
  })
  .catch((error: unknown) => {
    console.error(error)
  })