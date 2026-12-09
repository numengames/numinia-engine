// The package ships no types: only the part tools/enlaces.ts uses (qrcode-svg 1.1.0, MIT).
declare module "qrcode-svg" {
  export default class QRCode {
    constructor(options: { content: string; padding?: number; width?: number; height?: number; color?: string; background?: string; ecl?: "L" | "M" | "Q" | "H" });
    svg(): string;
  }
}
