import { watch, type Ref } from 'vue'

export function useModalHeight(content: Ref<HTMLElement | null>) {
  // Fixed modal overlays do not contribute to the document height measured by iframe-resizer.
  watch(content, (element, _, onCleanup) => {
    const modal = element?.closest<HTMLElement>('.ant-modal')
    const app = document.getElementById('app')
    if (!modal || !app) return
    const previousMinHeight = app.style.minHeight
    const updateHeight = () => {
      const top = Number.parseFloat(getComputedStyle(modal).top) || 0
      app.style.minHeight = `${Math.ceil(top + modal.offsetHeight + 24)}px`
    }
    const observer = new ResizeObserver(updateHeight)
    observer.observe(modal)
    updateHeight()
    onCleanup(() => {
      observer.disconnect()
      app.style.minHeight = previousMinHeight
    })
  }, { flush: 'post' })
}
