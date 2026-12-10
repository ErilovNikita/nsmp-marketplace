/**
 * Удаляет лишние стили контейнера iframe в Naumen
 * Вызывать после полной загрузки iframe
 */
export default function removeIframePadding(): void {
  try {
    const parentDoc = parent.document

    const firstSelector = '[data-application-code="apptest"]'
    const firstApp = parentDoc.querySelector(firstSelector)
    if (firstApp) {
      let node: Element | null = firstApp
      while (node && node !== parentDoc.body) {
        if (node.id && node.id.startsWith('gwt-debug-tabLayoutPanelContentContainer')) {
          (node as HTMLElement).style.padding = '2px'
          break
        }
        node = node.parentElement
      }
    }

    const secondSelector = '[data-application-code="apptest"]'
    const secondApp = parentDoc.querySelector(secondSelector)
    if (secondApp) {
      let node: Element | null = secondApp
      while (node && node !== parentDoc.body) {
        if (node.id && node.id.startsWith('gwt-debug-EmbeddedApplicationContent.')) {
          const el = node as HTMLElement
          el.style.paddingBottom = '0px'
          el.style.marginBottom = '-2px'
          el.style.margin = "0"
          break
        }
        node = node.parentElement
      }
    }
  } catch (e) {
    console.error('Не удалось изменить стили родительского контейнера:', e)
  }
}