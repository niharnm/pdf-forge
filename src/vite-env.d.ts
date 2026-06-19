/// <reference types="vite/client" />

declare module '*?url' {
  const src: string
  export default src
}

declare module 'mammoth/mammoth.browser' {
  const mammoth: any
  export default mammoth
  export const convertToHtml: any
  export const extractRawText: any
}
