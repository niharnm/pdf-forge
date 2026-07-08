function appUrl(tool) {
  const url = new URL(chrome.runtime.getURL('index.html'))
  if (tool) url.searchParams.set('tool', tool)
  url.searchParams.set('source', 'extension')
  return url.toString()
}

function openEditor(tool) {
  chrome.tabs.create({ url: appUrl(tool) })
  window.close()
}

document.getElementById('open-editor')?.addEventListener('click', () => openEditor())

document.querySelectorAll('[data-tool]').forEach((button) => {
  button.addEventListener('click', () => openEditor(button.getAttribute('data-tool') || undefined))
})
