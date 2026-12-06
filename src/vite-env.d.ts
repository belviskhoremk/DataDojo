/// <reference types="vite/client" />
declare module "virtual:dojo-content" {
  import type { RawContentLike } from "./content/parse";
  const content: RawContentLike;
  export default content;
}
declare module "*.py?raw" {
  const src: string;
  export default src;
}
declare module "*.R?raw" {
  const src: string;
  export default src;
}
