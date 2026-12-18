declare module "pdfmake/build/pdfmake" {
  const maker: { addVirtualFileSystem(fonts: unknown): void; createPdf(report: unknown): {getBlob(): Promise<Blob>} };
  export default maker;
}
declare module "pdfmake/build/vfs_fonts" {
  const fonts: unknown;
  export default fonts;
}
