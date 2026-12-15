// Imagens importadas viram o id do recurso (Metro).
declare module "*.png" {
  const recurso: number;
  export default recurso;
}
